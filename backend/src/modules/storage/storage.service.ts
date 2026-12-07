import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const STORAGE_ROOT = path.resolve(process.cwd(), 'private_storage');
const SIGNING_SECRET = process.env.DOCUMENT_SIGNING_SECRET || process.env.JWT_SECRET || 'novara-doc-signing-secret';

export function savePrivateDocument(params: {
  driverUserId: string;
  docId: string;
  fileName: string;
  contentBase64?: string;
}): { storageKey: string; sizeBytes: number } {
  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const relDir = path.join('drivers', params.driverUserId);
  const absDir = path.join(STORAGE_ROOT, relDir);
  fs.mkdirSync(absDir, { recursive: true });

  const storageKey = path.join(relDir, `${params.docId}-${safeName}`);
  const absPath = path.join(STORAGE_ROOT, storageKey);

  const buffer = params.contentBase64
    ? Buffer.from(params.contentBase64, 'base64')
    : Buffer.from(`Novara Verified Document Placeholder: ${safeName}`, 'utf8');

  fs.writeFileSync(absPath, buffer);
  return { storageKey, sizeBytes: buffer.length };
}

export function createSignedDownloadUrl(docId: string, ttlSeconds = 300): { url: string; expiresAt: number; signature: string } {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const signature = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${docId}:${expiresAt}`)
    .digest('hex');
  return {
    url: `/api/driver/documents/${docId}/download?exp=${expiresAt}&sig=${signature}`,
    expiresAt,
    signature
  };
}

export function verifySignedDownload(docId: string, expStr: string, sig: string): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(`${docId}:${exp}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(sig, 'hex'));
  } catch {
    return false;
  }
}

export function readPrivateDocument(storageKey: string): Buffer | null {
  const absPath = path.resolve(STORAGE_ROOT, storageKey);
  if (!absPath.startsWith(STORAGE_ROOT) || !fs.existsSync(absPath)) return null;
  return fs.readFileSync(absPath);
}
