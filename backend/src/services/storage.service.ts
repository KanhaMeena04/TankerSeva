import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

export interface StoredFileResult {
  fileKey: string;
  sizeBytes: number;
  mimeType: string;
}

export async function saveUploadedFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  folder = 'documents'
): Promise<StoredFileResult> {
  const safeExt = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
  const fileKey = `${folder}/${Date.now()}-${crypto.randomUUID()}${safeExt}`;

  const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
  const fullPath = path.join(baseDir, fileKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);

  return {
    fileKey,
    sizeBytes: buffer.length,
    mimeType,
  };
}

export function createSignedFileToken(fileKey: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + env.SIGNED_URL_EXPIRY_SECONDS;
  const payload = `${fileKey}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifySignedFileToken(token: string): string | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const lastColon = decoded.lastIndexOf(':');
    const secondLastColon = decoded.lastIndexOf(':', lastColon - 1);
    if (lastColon === -1 || secondLastColon === -1) return null;

    const fileKey = decoded.slice(0, secondLastColon);
    const expiresAt = Number(decoded.slice(secondLastColon + 1, lastColon));
    const sig = decoded.slice(lastColon + 1);

    if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
      return null;
    }

    const expectedSig = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(`${fileKey}:${expiresAt}`)
      .digest('hex');

    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }
    return fileKey;
  } catch {
    return null;
  }
}
