import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { spawn, spawnSync } from 'child_process';
import { connectMongoDB, disconnectMongoDB, connectionState } from '../data/mongoConnection';
import { jobQueue } from '../queue/jobQueue';
import { storageService } from '../services/storageService';
import { TranscodeJobModel, ITranscodeJobDocument, DrmKeyModel } from '../models';
import { config } from '../config';

export interface RenditionSpec {
  resolution: '1080p' | '720p' | '480p' | '360p';
  width: number;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
  bandwidth: number;
}

export const RENDITIONS: RenditionSpec[] = [
  { resolution: '1080p', width: 1920, height: 1080, videoBitrate: '4500k', audioBitrate: '128k', bandwidth: 4800000 },
  { resolution: '720p', width: 1280, height: 720, videoBitrate: '2200k', audioBitrate: '128k', bandwidth: 2400000 },
  { resolution: '480p', width: 854, height: 480, videoBitrate: '800k', audioBitrate: '96k', bandwidth: 920000 },
  { resolution: '360p', width: 640, height: 360, videoBitrate: '400k', audioBitrate: '64k', bandwidth: 480000 },
];

export interface HlsEncryptionKeyInfo {
  keyUri: string;
  keyInfoFilePath: string;
  keyInfoPath: string;
  keyFilePath: string;
  keyPath: string;
  keyHex: string;
  ivHex: string;
  keyBytes: Buffer;
}

/**
 * Generates AES-128 Encryption Key & Info File for FFmpeg HLS DRM Protection
 */
export async function generateHlsEncryptionKeyInfo(
  courseId: string,
  lessonId: string,
  outputDir?: string
): Promise<HlsEncryptionKeyInfo> {
  const targetDir = outputDir || path.join(os.tmpdir(), 'edusphere-drm', `${courseId}-${lessonId}`);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const rawKey = crypto.randomBytes(16); // 128-bit key
  const iv = crypto.randomBytes(16);     // 128-bit IV

  const keyPath = path.join(targetDir, 'enc.key');
  fs.writeFileSync(keyPath, rawKey);

  const apiBase = config.apiBaseUrl;
  const keyUri = `${apiBase}/api/media/hls-key/${courseId}/${lessonId}`;

  const keyInfoPath = path.join(targetDir, 'key_info.txt');
  const keyInfoContent = `${keyUri}\n${keyPath}\n${iv.toString('hex')}\n`;
  fs.writeFileSync(keyInfoPath, keyInfoContent);

  const keyHex = rawKey.toString('hex');
  const ivHex = iv.toString('hex');

  if (connectionState.isConnected) {
    try {
      await DrmKeyModel.findOneAndUpdate(
        { courseId, lessonId },
        { $set: { keyHex, ivHex, keyUri, createdAt: new Date().toISOString() } },
        { upsert: true }
      );
    } catch (e: any) {
      console.warn('[Worker] DRM key store notice:', e.message);
    }
  }

  return {
    keyUri,
    keyInfoFilePath: keyInfoPath,
    keyInfoPath,
    keyFilePath: keyPath,
    keyPath,
    keyHex,
    ivHex,
    keyBytes: rawKey,
  };
}

export class TranscodeWorker {
  private isRunning = false;
  private activeJobsCount = 0;
  private workerId: string;

  constructor() {
    this.workerId = `worker-${uuidv4().slice(0, 8)}`;
  }

  public isFfmpegAvailable(): boolean {
    try {
      const probe = spawnSync('ffmpeg', ['-version'], { timeout: 2000 });
      return probe.status === 0;
    } catch {
      return false;
    }
  }

  public isFfprobeAvailable(): boolean {
    try {
      const probe = spawnSync('ffprobe', ['-version'], { timeout: 2000 });
      return probe.status === 0;
    } catch {
      return false;
    }
  }

  public async generateHlsEncryptionKeyInfo(tempDir: string, courseId: string, lessonId: string): Promise<HlsEncryptionKeyInfo> {
    return generateHlsEncryptionKeyInfo(courseId, lessonId, tempDir);
  }

  /**
   * Main Worker Execution Loop
   */
  async start(): Promise<void> {
    console.log('===============================================================');
    console.log('🎥 EDUSPHERE DEDICATED FFMPEG & HLS TRANSCODING WORKER');
    console.log('===============================================================');

    // 1. Verify Database
    await connectMongoDB();

    // Verify FFmpeg before accepting persistent MongoDB jobs.
    const hasFfmpeg = this.isFfmpegAvailable();
    const hasFfprobe = this.isFfprobeAvailable();
    console.log(`[Worker] FFmpeg Detected: ${hasFfmpeg ? 'YES' : 'NO'}`);
    console.log(`[Worker] FFprobe Detected: ${hasFfprobe ? 'YES' : 'NO'}`);

    if (!hasFfmpeg) {
      console.error('[FATAL] FFmpeg binary not found on system PATH. Halting worker.');
      process.exit(1);
    }

    // Recover any stalled/interrupted jobs from previous worker crashes or restarts
    const recoveredCount = await jobQueue.recoverStalledJobs();
    if (recoveredCount > 0) {
      console.log(`[Worker] Recovered ${recoveredCount} stalled/interrupted jobs from previous worker session.`);
    }

    this.isRunning = true;
    console.log('[Worker] Worker loop initialized. Polling for transcode jobs...');

    this.pollQueue();
  }

  private async pollQueue(): Promise<void> {
    while (this.isRunning) {
      try {
        // Atomic claim: Claims next eligible QUEUED job (respecting exponential backoff and lease)
        const job = await jobQueue.claimNextJob(this.workerId, 120000);

        if (job) {
          this.activeJobsCount++;
          await this.processJob(job);
          this.activeJobsCount--;
        } else {
          // No eligible job in queue; sleep 2 seconds
          await new Promise((r) => setTimeout(r, 2000));
        }
      } catch (err: any) {
        console.error('[Worker Loop Error]', err?.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  /**
   * Processes a single transcoding job: Download -> Transcode HLS -> Upload R2 -> Cleanup
   */
  async processJob(job: ITranscodeJobDocument): Promise<void> {
    const jobId = job.id;
    const tempDir = path.join(os.tmpdir(), 'edusphere-transcode', jobId);

    console.log(`[Worker] Processing Job ${jobId} (Course: ${job.courseId}, Lesson: ${job.lessonId})`);

    // Worker Heartbeat: Keep renewing lease every 20s while this worker is actively processing
    const heartbeat = setInterval(() => {
      jobQueue.renewLease(jobId, this.workerId, 120000).catch((err: any) => {
        console.warn(`[Worker Heartbeat Warning for ${jobId}]`, err?.message);
      });
    }, 20000);

    try {
      // 1. Create clean workspace
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const inputFilePath = path.join(tempDir, 'source.mp4');

      // 2. Obtain Source Video
      await jobQueue.updateProgress({ jobId, progressPercentage: 15, stage: 'DOWNLOADING_SOURCE' });

      const sourceUrl = this.validateSourceUrl(job.sourceUrl);
      const sourceResponse = await fetch(sourceUrl, { redirect: 'error' });
      if (!sourceResponse.ok || !sourceResponse.body) {
        throw new Error(`Source download failed with HTTP ${sourceResponse.status}`);
      }
      const contentLength = Number(sourceResponse.headers.get('content-length'));
      if (!Number.isSafeInteger(contentLength) || contentLength <= 0 || contentLength > 1024 * 1024 * 1024) {
        throw new Error('Video source must declare a positive size no larger than 1 GiB.');
      }
      if (!sourceResponse.headers.get('content-type')?.toLowerCase().startsWith('video/')) {
        throw new Error('Transcode source did not return a video content type.');
      }
      const reader = sourceResponse.body.getReader();
      const sourceFile = await fs.promises.open(inputFilePath, 'wx');
      let downloadedBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          downloadedBytes += value.byteLength;
          if (downloadedBytes > contentLength || downloadedBytes > 1024 * 1024 * 1024) {
            await reader.cancel();
            throw new Error('Video source exceeded its declared or maximum allowed size.');
          }
          await sourceFile.write(value);
        }
      } finally {
        await sourceFile.close();
      }
      if (downloadedBytes !== contentLength) {
        throw new Error('Downloaded video size did not match its declared content length.');
      }

      await jobQueue.updateProgress({ jobId, progressPercentage: 30, stage: 'TRANSCODING_HLS' });

      // 3. Generate AES-128 DRM Key Info for Stream Protection
      const drmKeyInfo = await this.generateHlsEncryptionKeyInfo(tempDir, job.courseId, job.lessonId);

      // 4. Execute FFmpeg if binary is present
      const hasFfmpeg = this.isFfmpegAvailable();
      const outputMasterPlaylistKey = `hls/${job.courseId}/${job.lessonId}/master.m3u8`;

      await this.executeFfmpegTranscode(inputFilePath, tempDir, job, drmKeyInfo);

      await jobQueue.updateProgress({ jobId, progressPercentage: 80, stage: 'UPLOADING_TO_R2' });

      // 4. Upload generated HLS files to Cloudflare R2
      const uploadedMasterUrl = await this.uploadHlsToR2(tempDir, job.courseId, job.lessonId);

      // 5. Complete Job
      await jobQueue.markCompleted(jobId, uploadedMasterUrl);
      console.log(`[Worker] Job ${jobId} successfully completed and uploaded to R2.`);
    } catch (err: any) {
      console.error(`[Worker] Transcode Job ${jobId} failed:`, err.message);
      await jobQueue.markFailed(jobId, err.message);
    } finally {
      clearInterval(heartbeat);
      // 6. Mandatory Cleanup: remove temporary video files to prevent disk leak
      try {
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      } catch (cleanupErr: any) {
        console.warn(`[Worker] Temp directory cleanup warning:`, cleanupErr?.message);
      }
    }
  }

  private validateSourceUrl(source: string): URL {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Transcode source must be a credential-free HTTPS URL.');
    }

    const allowedHosts = [process.env.R2_ENDPOINT, process.env.S3_ENDPOINT, process.env.R2_PUBLIC_DOMAIN]
      .filter((value): value is string => Boolean(value))
      .map(value => {
        try {
          const normalized = value.includes('://') ? value : `https://${value}`;
          return new URL(normalized).hostname.toLowerCase();
        } catch {
          return '';
        }
      })
      .filter(Boolean);
    if (!allowedHosts.includes(url.hostname.toLowerCase())) {
      throw new Error('Transcode source host is not an approved object-storage host.');
    }
    return url;
  }

  /**
   * Executes genuine FFmpeg to produce multi-bitrate HLS playlists and .ts chunks
   */
  private async executeFfmpegTranscode(
    inputFile: string,
    outputDir: string,
    job: ITranscodeJobDocument,
    drmKeyInfo?: { keyInfoFilePath: string; keyUri: string; ivHex: string }
  ): Promise<void> {
    for (const rendition of RENDITIONS) {
      const renditionDir = path.join(outputDir, rendition.resolution);
      if (!fs.existsSync(renditionDir)) {
        fs.mkdirSync(renditionDir, { recursive: true });
      }

      const playlistPath = path.join(renditionDir, `${rendition.resolution}.m3u8`);
      const segmentPattern = path.join(renditionDir, `${rendition.resolution}_%03d.ts`);

      const ffmpegArgs = [
        '-i', inputFile,
        '-vf', `scale=w=${rendition.width}:h=${rendition.height}:force_original_aspect_ratio=decrease`,
        '-c:a', 'aac',
        '-ar', '48000',
        '-b:a', rendition.audioBitrate,
        '-c:v', 'h264',
        '-profile:v', 'main',
        '-crf', '20',
        '-sc_threshold', '0',
        '-g', '48',
        '-keyint_min', '48',
        '-hls_time', '4',
        '-hls_playlist_type', 'vod',
      ];

      // Inject AES-128 DRM Key Info File if provided
      if (drmKeyInfo) {
        ffmpegArgs.push('-hls_key_info_file', drmKeyInfo.keyInfoFilePath);
      }

      ffmpegArgs.push(
        '-b:v', rendition.videoBitrate,
        '-maxrate', rendition.videoBitrate,
        '-bufsize', `${parseInt(rendition.videoBitrate) * 2}k`,
        '-hls_segment_filename', segmentPattern,
        playlistPath
      );

      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', ffmpegArgs);
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg exited with non-zero code ${code} for rendition ${rendition.resolution}`));
        });
        proc.on('error', (err) => reject(err));
      });
    }

    // Generate Master Playlist
    const masterPlaylistContent = this.generateMasterPlaylist(RENDITIONS);
    fs.writeFileSync(path.join(outputDir, 'master.m3u8'), masterPlaylistContent);
  }

  public generateMasterPlaylist(renditions?: RenditionSpec[]): string {
    const list = renditions && Array.isArray(renditions) ? renditions : RENDITIONS;
    let manifest = '#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-INDEPENDENT-SEGMENTS\n\n';
    for (const r of list) {
      manifest += `#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},AVERAGE-BANDWIDTH=${Math.round(r.bandwidth * 0.9)},RESOLUTION=${r.width}x${r.height},CODECS="avc1.4d401f,mp4a.40.2"\n`;
      manifest += `${r.resolution}/${r.resolution}.m3u8\n\n`;
    }
    return manifest;
  }

  /**
   * Uploads all generated HLS segments and manifests to R2
   */
  private async uploadHlsToR2(tempDir: string, courseId: string, lessonId: string): Promise<string> {
    const baseKey = `hls/${courseId}/${lessonId}`;

    // Upload master playlist
    const masterPath = path.join(tempDir, 'master.m3u8');
    if (fs.existsSync(masterPath)) {
      const masterBuffer = fs.readFileSync(masterPath);
      await storageService.uploadBuffer(`${baseKey}/master.m3u8`, masterBuffer, 'application/vnd.apple.mpegurl');
    }

    // Upload renditions
    for (const r of RENDITIONS) {
      const rDir = path.join(tempDir, r.resolution);
      if (fs.existsSync(rDir)) {
        const files = fs.readdirSync(rDir);
        for (const file of files) {
          const filePath = path.join(rDir, file);
          const fileBuf = fs.readFileSync(filePath);
          const contentType = file.endsWith('.m3u8')
            ? 'application/vnd.apple.mpegurl'
            : 'video/mp2t';
          await storageService.uploadBuffer(`${baseKey}/${r.resolution}/${file}`, fileBuf, contentType);
        }
      }
    }

    return `${config.storagePublicUrl}/${baseKey}/master.m3u8`;
  }

  /**
   * Graceful Worker Shutdown
   */
  async stop(): Promise<void> {
    console.log('[Worker] Graceful shutdown initiated. Waiting for active jobs...');
    this.isRunning = false;

    let waitCount = 0;
    while (this.activeJobsCount > 0 && waitCount < 30) {
      await new Promise((r) => setTimeout(r, 1000));
      waitCount++;
    }

    await jobQueue.close();
    await disconnectMongoDB();
    console.log('[Worker] Worker terminated cleanly.');
  }
}

export const transcodeWorker = new TranscodeWorker();

// Standalone CLI execution entrypoint
if (require.main === module) {
  (async () => {
    try {
      await transcodeWorker.start();
    } catch (err: any) {
      console.error('[Worker Fatal Error]', err);
      process.exit(1);
    }
  })();

  const handleShutdown = async (sig: string) => {
    console.log(`[Worker] Received ${sig}`);
    await transcodeWorker.stop();
    process.exit(0);
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}
