import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AppConfigService } from '../config/app-config.service';
import { PLATFORM_CONFIG } from '../config/platform.config';

export interface StoredFileMeta {
  fileKey: string;
  mimeType: string;
  sizeBytes: number;
}

@Injectable()
export class StorageService {
  private readonly baseDir = path.resolve(process.cwd(), '.private-storage');

  constructor(private readonly config: AppConfigService) {}

  validatePlacementResume(file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }): void {
    if (!file || !file.buffer || file.size <= 0) {
      throw new UnprocessableEntityException('Resume PDF is required');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new UnprocessableEntityException('Resume exceeds the maximum allowed size of 5 MB');
    }
    if (file.mimetype !== 'application/pdf') {
      throw new UnprocessableEntityException('Only PDF resumes are allowed');
    }
    if (file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new UnprocessableEntityException('Resume file signature is not a valid PDF');
    }
  }

  async savePlacementResume(
    studentId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<StoredFileMeta> {
    this.validatePlacementResume(file);
    const fileKey = `placement-resumes/${studentId}/${crypto.randomUUID()}.pdf`;
    const fullPath = this.resolveSafePath(fileKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);
    return { fileKey, mimeType: 'application/pdf', sizeBytes: file.size };
  }

  validateUploadFile(file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }): { ext: string; mimeType: string } {
    if (!file || !file.buffer || file.size <= 0) {
      throw new UnprocessableEntityException('Certificate file is required');
    }

    if (file.size > PLATFORM_CONFIG.storage.maxFileSizeBytes) {
      throw new UnprocessableEntityException(
        `File exceeds maximum allowed size of ${Math.round(
          PLATFORM_CONFIG.storage.maxFileSizeBytes / (1024 * 1024),
        )} MB`,
      );
    }

    if (!PLATFORM_CONFIG.storage.allowedMimeTypes.includes(file.mimetype)) {
      throw new UnprocessableEntityException('Allowed file types are PDF, PNG, and JPG');
    }

    // Verify magic bytes to block disguised executables or mismatched extensions
    const head = file.buffer.subarray(0, 8);
    const isPdf = head.subarray(0, 4).toString('ascii') === '%PDF';
    const isPng =
      head.length >= 4 &&
      head[0] === 0x89 &&
      head[1] === 0x50 &&
      head[2] === 0x4e &&
      head[3] === 0x47;
    const isJpg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;

    if (file.mimetype === 'application/pdf' && isPdf) {
      return { ext: 'pdf', mimeType: 'application/pdf' };
    }
    if (file.mimetype === 'image/png' && isPng) {
      return { ext: 'png', mimeType: 'image/png' };
    }
    if (file.mimetype === 'image/jpeg' && isJpg) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }

    throw new UnprocessableEntityException(
      'File signature does not match declared PDF/PNG/JPG format',
    );
  }

  async savePrivateFile(
    studentId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<StoredFileMeta> {
    const { ext, mimeType } = this.validateUploadFile(file);
    const randomId = crypto.randomUUID();
    const fileKey = `certificates/${studentId}/${randomId}.${ext}`;
    const fullPath = this.resolveSafePath(fileKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    return {
      fileKey,
      mimeType,
      sizeBytes: file.size,
    };
  }

  async readPrivateFile(fileKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(fileKey);
    return fs.readFile(fullPath);
  }

  async deletePrivateFile(fileKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(fileKey);
    await fs.rm(fullPath, { force: true });
  }

  createSignedToken(
    certificateId: string,
    fileKey: string,
    ttlSeconds: number = PLATFORM_CONFIG.storage.signedUrlTtlSeconds,
  ): string {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = Buffer.from(JSON.stringify({ certificateId, fileKey, exp })).toString(
      'base64url',
    );
    const sig = crypto
      .createHmac('sha256', this.config.cookieSecret)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  }

  verifySignedToken(token: string, certificateId: string): { fileKey: string } | null {
    if (!token || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', this.config.cookieSecret)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        certificateId: string;
        fileKey: string;
        exp: number;
      };
      if (parsed.certificateId !== certificateId) return null;
      if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
      return { fileKey: parsed.fileKey };
    } catch {
      return null;
    }
  }

  private resolveSafePath(fileKey: string): string {
    const normalized = path.normalize(fileKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const resolved = path.resolve(this.baseDir, normalized);
    if (!resolved.startsWith(this.baseDir)) {
      throw new UnprocessableEntityException('Invalid file storage key');
    }
    return resolved;
  }
}
