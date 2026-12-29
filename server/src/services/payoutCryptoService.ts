import crypto from 'crypto';
import { config } from '../config';

export interface PayoutDestinationPlaintext {
  accountHolderName: string;
  bankName: string;
  accountNumberOrIban: string;
  routingOrSwift?: string;
}

export interface PayoutEncryptionContext {
  instructorId: string;
  profileId: string;
  encKeyVersion: number;
}

function deriveAes256Key(keyMaterial: string): Buffer {
  return crypto.createHash('sha256').update(keyMaterial, 'utf8').digest();
}

function buildAad(ctx: PayoutEncryptionContext): Buffer {
  return Buffer.from(
    `edusphere:payout:${ctx.instructorId}:${ctx.profileId}:v${ctx.encKeyVersion}`,
    'utf8'
  );
}

export function maskPayoutDestination(accountNumberOrIban: string): string {
  const cleaned = String(accountNumberOrIban || '').replace(/\s+/g, '');
  if (cleaned.length <= 4) {
    return `****${cleaned}`;
  }
  return `****${cleaned.slice(-4)}`;
}

export function encryptPayoutDestination(
  payload: PayoutDestinationPlaintext,
  ctx?: Partial<PayoutEncryptionContext>
): { encryptedDestination: string; encKeyVersion: number; destinationMasked: string } {
  const encKeyVersion = ctx?.encKeyVersion || config.payoutDataEncryptionKeyVersion || 1;
  const rawSecret = config.payoutDataEncryptionKeys[encKeyVersion];
  if (!rawSecret || rawSecret.length < 32) {
    throw new Error(`Payout encryption key version v${encKeyVersion} is not configured.`);
  }

  const key = deriveAes256Key(rawSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (ctx?.instructorId && ctx?.profileId) {
    cipher.setAAD(
      buildAad({
        instructorId: ctx.instructorId,
        profileId: ctx.profileId,
        encKeyVersion,
      })
    );
  }

  const plaintext = JSON.stringify({
    accountHolderName: payload.accountHolderName,
    bankName: payload.bankName,
    accountNumberOrIban: payload.accountNumberOrIban,
    ...(payload.routingOrSwift ? { routingOrSwift: payload.routingOrSwift } : {}),
  });

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Format: v<version>:<iv_b64>:<tag_b64>:<ciphertext_b64>
  const envelope = `v${encKeyVersion}:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;

  return {
    encryptedDestination: envelope,
    encKeyVersion,
    destinationMasked: maskPayoutDestination(payload.accountNumberOrIban),
  };
}

export function decryptPayoutDestination(
  encryptedEnvelope: string,
  ctx: { instructorId: string; profileId: string; encKeyVersion?: number }
): PayoutDestinationPlaintext {
  const parts = String(encryptedEnvelope || '').split(':');
  if (parts.length !== 4 || !parts[0].startsWith('v')) {
    throw new Error('Malformed encrypted payout destination payload.');
  }

  const versionFromPayload = Number(parts[0].slice(1));
  const encKeyVersion = ctx.encKeyVersion || versionFromPayload;
  if (!Number.isInteger(encKeyVersion) || encKeyVersion !== versionFromPayload) {
    throw new Error('Payout encryption key version mismatch.');
  }

  const rawSecret = config.payoutDataEncryptionKeys[encKeyVersion];
  if (!rawSecret) {
    throw new Error(`No key configured in keyring for payout encKeyVersion v${encKeyVersion}.`);
  }

  const iv = Buffer.from(parts[1], 'base64');
  const authTag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  const key = deriveAes256Key(rawSecret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  decipher.setAAD(
    buildAad({
      instructorId: ctx.instructorId,
      profileId: ctx.profileId,
      encKeyVersion,
    })
  );

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as PayoutDestinationPlaintext;
}
