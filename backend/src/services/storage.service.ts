import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { getIntegrationConfig } from '../modules/admin/settings.service.js';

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

  const integration = await getIntegrationConfig();
  if (integration.imagekitPrivateKey && integration.storageProvider !== 's3') {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), path.basename(fileKey));
    form.append('fileName', path.basename(fileKey));
    form.append('folder', `/${folder}`);
    form.append('useUniqueFileName', 'true');

    const authHeader = `Basic ${Buffer.from(`${integration.imagekitPrivateKey}:`).toString('base64')}`;
    try {
      const res = (await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: form,
      })) as unknown as { ok: boolean; json: () => Promise<unknown> };
      if (res.ok) {
        const json = (await res.json()) as { filePath?: string; url?: string };
        return {
          fileKey: json.url || json.filePath || fileKey,
          sizeBytes: buffer.length,
          mimeType,
        };
      }
    } catch {
      // Fall back to local storage if ImageKit network call fails
    }
  }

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

export async function saveDataUriOrUrl(value: string, folder = 'avatars'): Promise<string> {
  const trimmed = value.trim();
  const match = /^data:([^;]+);base64,(.+)$/s.exec(trimmed);
  if (!match) return trimmed;

  const mimeType = match[1] || 'image/jpeg';
  const base64Data = match[2] || '';
  const buffer = Buffer.from(base64Data, 'base64');
  const ext = mimeType.split('/')[1]?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
  const stored = await saveUploadedFile(buffer, `upload.${ext}`, mimeType, folder);
  if (/^https?:\/\//i.test(stored.fileKey)) {
    return stored.fileKey;
  }
  const token = createSignedFileToken(stored.fileKey);
  return `/api/${env.API_VERSION}/uploads/file/${token}`;
}
