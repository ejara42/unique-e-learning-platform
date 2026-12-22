import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { repo } from '../data/dbRepository';
import { AuthenticatedUser, getAuthTokenFromHeaders } from '../middleware/auth';

export interface RealtimeNotificationPayload {
  id: string;
  userId: string;
  tenantId?: string | null;
  type: string;
  title: string;
  message: string;
  actionUrl?: string;
  read: boolean;
  createdAt: string;
}

export interface ClassroomParticipantState {
  id: string;
  name: string;
  role: string;
  isHost: boolean;
  micOn: boolean;
  videoOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  handRaisedAt?: number;
  isSpeaking: boolean;
  avatarColor: string;
}

interface InternalClassroomParticipant extends ClassroomParticipantState {
  socketIds: Set<string>;
}

interface ClassroomRoomSettings {
  locked: boolean;
  allowScreenShare: boolean;
  allowChat: boolean;
}

class SocketRealtimeService {
  private io: SocketIOServer | null = null;
  private classroomRosters = new Map<string, Map<string, InternalClassroomParticipant>>();
  private classroomSettings = new Map<string, ClassroomRoomSettings>();

  private getOrInitSettings(sessionId: string): ClassroomRoomSettings {
    let settings = this.classroomSettings.get(sessionId);
    if (!settings) {
      settings = { locked: false, allowScreenShare: true, allowChat: true };
      this.classroomSettings.set(sessionId, settings);
    }
    return settings;
  }

  private getPublicRoster(sessionId: string): ClassroomParticipantState[] {
    const roster = this.classroomRosters.get(sessionId);
    if (!roster) return [];
    return Array.from(roster.values()).map(({ socketIds: _socketIds, ...participant }) => participant);
  }

  private broadcastRoster(sessionId: string): void {
    this.io?.to(`classroom:${sessionId}`).emit('classroom:roster', {
      sessionId,
      participants: this.getPublicRoster(sessionId),
    });
  }

  private removeSocketFromClassroom(socket: Socket, sessionId: string): void {
    const user = (socket.data as any).user as AuthenticatedUser | undefined;
    const roster = this.classroomRosters.get(sessionId);
    if (roster && user) {
      const existing = roster.get(user.id);
      if (existing) {
        existing.socketIds.delete(socket.id);
        if (existing.socketIds.size === 0) {
          roster.delete(user.id);
        }
      }
      if (roster.size === 0) {
        this.classroomRosters.delete(sessionId);
        this.classroomSettings.delete(sessionId);
      } else {
        this.broadcastRoster(sessionId);
      }
    }
    socket.leave(`classroom:${sessionId}`);
    const joinedRooms = ((socket.data as any).classroomIds as Set<string> | undefined);
    joinedRooms?.delete(sessionId);
  }

  private async canJoinLiveClassroom(sessionId: string, user: AuthenticatedUser): Promise<{
    allowed: boolean;
    isHost: boolean;
    reason?: string;
  }> {
    const session = await repo.getLiveSessionById(sessionId).catch(() => null);
    if (!session) {
      return { allowed: false, isHost: false, reason: 'Live session not found' };
    }

    const isSuperAdmin = user.activeRole === 'PLATFORM_ADMIN' && user.globalRole === 'PLATFORM_SUPERADMIN';
    const isSessionInstructor = user.activeRole === 'INSTRUCTOR' && session.instructorId === user.id;
    let isTenantAdmin = false;
    if (user.activeRole === 'INSTITUTION_ADMIN' && user.institutionId) {
      const course = await repo.getCourseById(session.courseId).catch(() => null);
      isTenantAdmin = course?.tenantId === user.institutionId;
    }
    const isHost = isSuperAdmin || isSessionInstructor || isTenantAdmin;
    if (isHost) {
      return { allowed: true, isHost: true };
    }

    const enrollments = await repo.getEnrollmentsByLearner(user.id).catch(() => []);
    const enrolled = enrollments.some(
      (e) => e.courseId === session.courseId && ['ENROLLED', 'ACTIVE', 'COMPLETED'].includes(e.status)
    );
    if (!enrolled) {
      return { allowed: false, isHost: false, reason: 'Active course enrollment required to join classroom' };
    }
    return { allowed: true, isHost: false };
  }

  public initialize(httpServer: HttpServer, allowedOrigins: string[]): SocketIOServer {
    if (this.io) return this.io;

    this.io = new SocketIOServer(httpServer, {
      path: '/socket.io',
      cors: {
        origin: (origin, cb) => {
          if (!origin || !config.isProduction) return cb(null, true);
          if (allowedOrigins.includes(origin)) {
            return cb(null, true);
          }
          cb(new Error('Socket.IO origin rejected'));
        },
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    this.io.use(async (socket: Socket, next) => {
      try {
        const rawAuthToken =
          typeof socket.handshake.auth?.token === 'string'
            ? socket.handshake.auth.token.trim().replace(/^Bearer\s+/i, '')
            : '';
        const authToken = getAuthTokenFromHeaders(socket.handshake.headers) || rawAuthToken || null;

        if (!authToken) {
          next(new Error('Unauthorized: Session cookie or bearer token required'));
          return;
        }

        const decoded = jwt.verify(authToken, config.jwtSecret) as AuthenticatedUser;
        if (!decoded?.id) {
          next(new Error('Unauthorized: Invalid token claims'));
          return;
        }

        if (repo.isMongoActive()) {
          const tv = await repo.getUserTokenVersion(decoded.id).catch(() => null);
          if (tv === null || (decoded.tokenVersion ?? 0) !== tv) {
            next(new Error('Unauthorized: Session expired or revoked'));
            return;
          }
        }

        (socket.data as any).user = decoded;
        next();
      } catch {
        next(new Error('Unauthorized: Invalid Socket.IO JWT'));
      }
    });

    this.io.on('connection', (socket: Socket) => {
      const user = (socket.data as any).user as AuthenticatedUser | undefined;
      if (!user) {
        socket.disconnect(true);
        return;
      }

      socket.join(`user:${user.id}`);
      if (user.institutionId) {
        socket.join(`tenant:${user.institutionId}`);
        socket.join(`role:${user.institutionId}:${user.activeRole}`);
      } else {
        socket.join(`role:global:${user.activeRole}`);
      }

      const joinedClassrooms = new Set<string>();
      (socket.data as any).classroomIds = joinedClassrooms;

      socket.on('classroom:join', async (payload: {
        sessionId?: string;
        state?: Partial<Pick<ClassroomParticipantState, 'micOn' | 'videoOn' | 'screenSharing' | 'handRaised'>>;
      }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        if (!sessionId) return;

        const authResult = await this.canJoinLiveClassroom(sessionId, user);
        if (!authResult.allowed) {
          socket.emit('classroom:error', {
            sessionId,
            message: authResult.reason || 'Forbidden: Not authorized for this live classroom',
          });
          return;
        }

        const settings = this.getOrInitSettings(sessionId);
        if (settings.locked && !authResult.isHost) {
          socket.emit('classroom:error', {
            sessionId,
            message: 'This classroom is locked by the host.',
          });
          return;
        }

        let roster = this.classroomRosters.get(sessionId);
        if (!roster) {
          roster = new Map();
          this.classroomRosters.set(sessionId, roster);
        }

        const existing = roster.get(user.id);
        const initialState = payload?.state || {};
        if (existing) {
          existing.socketIds.add(socket.id);
          existing.micOn = typeof initialState.micOn === 'boolean' ? initialState.micOn : existing.micOn;
          existing.videoOn = typeof initialState.videoOn === 'boolean' ? initialState.videoOn : existing.videoOn;
          existing.screenSharing = typeof initialState.screenSharing === 'boolean' ? initialState.screenSharing : existing.screenSharing;
          existing.handRaised = typeof initialState.handRaised === 'boolean' ? initialState.handRaised : existing.handRaised;
        } else {
          roster.set(user.id, {
            id: user.id,
            name: user.fullName || 'Participant',
            role: authResult.isHost ? 'Faculty Lead (Host)' : user.activeRole.replace(/_/g, ' '),
            isHost: authResult.isHost,
            micOn: typeof initialState.micOn === 'boolean' ? initialState.micOn : true,
            videoOn: typeof initialState.videoOn === 'boolean' ? initialState.videoOn : false,
            screenSharing:
              typeof initialState.screenSharing === 'boolean'
                ? initialState.screenSharing && (authResult.isHost || settings.allowScreenShare)
                : false,
            handRaised: Boolean(initialState.handRaised),
            handRaisedAt: initialState.handRaised ? Date.now() : undefined,
            isSpeaking: false,
            avatarColor: authResult.isHost ? '#1D4ED8' : '#2563EB',
            socketIds: new Set([socket.id]),
          });
        }

        joinedClassrooms.add(sessionId);
        socket.join(`classroom:${sessionId}`);
        socket.emit('classroom:settings', { sessionId, ...settings });
        this.broadcastRoster(sessionId);
      });

      socket.on('classroom:leave', (payload: { sessionId?: string }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        if (sessionId) {
          this.removeSocketFromClassroom(socket, sessionId);
        }
      });

      socket.on('classroom:state-update', (payload: {
        sessionId?: string;
        micOn?: boolean;
        videoOn?: boolean;
        screenSharing?: boolean;
        handRaised?: boolean;
        isSpeaking?: boolean;
      }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        if (!sessionId || !joinedClassrooms.has(sessionId)) return;
        const participant = this.classroomRosters.get(sessionId)?.get(user.id);
        if (!participant) return;

        const settings = this.getOrInitSettings(sessionId);
        if (typeof payload.micOn === 'boolean') participant.micOn = payload.micOn;
        if (typeof payload.videoOn === 'boolean') participant.videoOn = payload.videoOn;
        if (typeof payload.screenSharing === 'boolean') {
          participant.screenSharing = payload.screenSharing && (participant.isHost || settings.allowScreenShare);
        }
        if (typeof payload.handRaised === 'boolean') {
          participant.handRaised = payload.handRaised;
          participant.handRaisedAt = payload.handRaised ? Date.now() : undefined;
        }
        if (typeof payload.isSpeaking === 'boolean') participant.isSpeaking = payload.isSpeaking;
        this.broadcastRoster(sessionId);
      });

      socket.on('classroom:chat', (payload: {
        id?: string;
        sessionId?: string;
        text?: string;
        isQuestion?: boolean;
        recipientId?: string;
        recipientName?: string;
      }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
        if (!sessionId || !text || !joinedClassrooms.has(sessionId)) return;
        if (text.length > 1000) return;

        const roster = this.classroomRosters.get(sessionId);
        const participant = roster?.get(user.id);
        if (!participant) return;

        const settings = this.getOrInitSettings(sessionId);
        if (!settings.allowChat && !participant.isHost) {
          socket.emit('classroom:error', { sessionId, message: 'Host has paused participant chat.' });
          return;
        }

        const recipientId = typeof payload?.recipientId === 'string' && payload.recipientId.trim() ? payload.recipientId.trim() : undefined;
        const outbound = {
          id: typeof payload?.id === 'string' && payload.id ? payload.id : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sessionId,
          senderId: user.id,
          sender: user.fullName || 'Participant',
          senderRole: participant.role,
          text,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isTeacher: participant.isHost,
          isPrivate: Boolean(recipientId),
          recipientId,
          recipient: payload?.recipientName || undefined,
          isQuestion: Boolean(payload?.isQuestion),
          upvotes: 0,
        };

        if (recipientId && roster) {
          const target = roster.get(recipientId);
          socket.emit('classroom:chat', outbound);
          if (target) {
            for (const targetSocketId of target.socketIds) {
              if (targetSocketId !== socket.id) {
                this.io?.to(targetSocketId).emit('classroom:chat', outbound);
              }
            }
          }
          return;
        }

        this.io?.to(`classroom:${sessionId}`).emit('classroom:chat', outbound);
      });

      socket.on('classroom:reaction', (payload: { id?: string; sessionId?: string; emoji?: string }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        const emoji = typeof payload?.emoji === 'string' ? payload.emoji.trim() : '';
        if (!sessionId || !emoji || emoji.length > 8 || !joinedClassrooms.has(sessionId)) return;
        this.io?.to(`classroom:${sessionId}`).emit('classroom:reaction', {
          id: payload?.id || `${Date.now()}`,
          sessionId,
          senderId: user.id,
          emoji,
        });
      });

      socket.on('classroom:moderate', (payload: {
        sessionId?: string;
        action?: 'MUTE_ALL' | 'LOWER_HAND' | 'REMOVE_PARTICIPANT' | 'LOCK_ROOM' | 'SCREENSHARE_POLICY' | 'CHAT_POLICY';
        targetUserId?: string;
        value?: boolean;
      }) => {
        const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
        if (!sessionId || !joinedClassrooms.has(sessionId)) return;

        const roster = this.classroomRosters.get(sessionId);
        const actor = roster?.get(user.id);
        if (!actor?.isHost) {
          socket.emit('classroom:error', { sessionId, message: 'Forbidden: Only session hosts may moderate classrooms.' });
          return;
        }

        const settings = this.getOrInitSettings(sessionId);
        if (payload.action === 'MUTE_ALL' && roster) {
          roster.forEach((p) => {
            if (!p.isHost) {
              p.micOn = false;
              p.isSpeaking = false;
            }
          });
          socket.to(`classroom:${sessionId}`).emit('classroom:force-mute', { sessionId });
          this.broadcastRoster(sessionId);
        } else if (payload.action === 'LOWER_HAND' && payload.targetUserId && roster) {
          const target = roster.get(payload.targetUserId);
          if (target) {
            target.handRaised = false;
            target.handRaisedAt = undefined;
            this.broadcastRoster(sessionId);
          }
        } else if (payload.action === 'REMOVE_PARTICIPANT' && payload.targetUserId && roster) {
          const target = roster.get(payload.targetUserId);
          if (target && !target.isHost) {
            const targetSockets = Array.from(target.socketIds);
            roster.delete(payload.targetUserId);
            for (const sid of targetSockets) {
              this.io?.to(sid).emit('classroom:kicked', { sessionId });
              const targetSock = this.io?.sockets.sockets.get(sid);
              targetSock?.leave(`classroom:${sessionId}`);
              ((targetSock?.data as any)?.classroomIds as Set<string> | undefined)?.delete(sessionId);
            }
            this.broadcastRoster(sessionId);
          }
        } else if (payload.action === 'LOCK_ROOM') {
          settings.locked = Boolean(payload.value);
          this.io?.to(`classroom:${sessionId}`).emit('classroom:settings', { sessionId, ...settings });
        } else if (payload.action === 'SCREENSHARE_POLICY') {
          settings.allowScreenShare = Boolean(payload.value);
          this.io?.to(`classroom:${sessionId}`).emit('classroom:settings', { sessionId, ...settings });
        } else if (payload.action === 'CHAT_POLICY') {
          settings.allowChat = Boolean(payload.value);
          this.io?.to(`classroom:${sessionId}`).emit('classroom:settings', { sessionId, ...settings });
        }
      });

      socket.on('disconnect', () => {
        for (const sessionId of Array.from(joinedClassrooms)) {
          this.removeSocketFromClassroom(socket, sessionId);
        }
      });

      socket.emit('socket:connected', {
        userId: user.id,
        tenantId: user.institutionId || null,
        role: user.activeRole,
        connectedAt: new Date().toISOString(),
      });
    });

    console.log('⚡ [Socket.IO] Real-time WebSocket notification server initialized.');
    return this.io;
  }

  public emitToUser(userId: string, eventName: string, payload: any): void {
    this.io?.to(`user:${userId}`).emit(eventName, payload);
  }

  public emitToTenant(tenantId: string, eventName: string, payload: any): void {
    this.io?.to(`tenant:${tenantId}`).emit(eventName, payload);
  }

  public emitToTenantRole(tenantId: string | null | undefined, role: string, eventName: string, payload: any): void {
    const room = tenantId ? `role:${tenantId}:${role}` : `role:global:${role}`;
    this.io?.to(room).emit(eventName, payload);
  }

  public getTelemetry() {
    return {
      initialized: Boolean(this.io),
      connectedClients: this.io ? this.io.engine.clientsCount : 0,
    };
  }
}

export const socketService = new SocketRealtimeService();
