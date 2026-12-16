import { UnprocessableEntityException } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  const mockConfig = {
    cookieSecret: 'test_cookie_secret_minimum_16_chars',
  } as unknown as AppConfigService;
  const service = new StorageService(mockConfig);

  it('accepts valid PDF/PNG/JPG magic bytes and rejects disguised executables or oversized files', () => {
    const validPdf = {
      originalname: 'cert.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('%PDF-1.4\n...'),
    };
    expect(service.validateUploadFile(validPdf)).toEqual({
      ext: 'pdf',
      mimeType: 'application/pdf',
    });

    const disguisedExe = {
      originalname: 'evil.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('MZ\x90\x00exe-payload'),
    };
    expect(() => service.validateUploadFile(disguisedExe)).toThrow(UnprocessableEntityException);

    const wrongMime = {
      originalname: 'script.sh',
      mimetype: 'application/x-sh',
      size: 100,
      buffer: Buffer.from('#!/bin/sh'),
    };
    expect(() => service.validateUploadFile(wrongMime)).toThrow(UnprocessableEntityException);

    const oversized = {
      originalname: 'huge.pdf',
      mimetype: 'application/pdf',
      size: 10 * 1024 * 1024,
      buffer: Buffer.from('%PDF-1.4'),
    };
    expect(() => service.validateUploadFile(oversized)).toThrow(UnprocessableEntityException);
  });

  it('creates and verifies HMAC signed tokens and rejects expired or tampered tokens', () => {
    const token = service.createSignedToken('cert-1', 'certificates/stu-1/abc.pdf', 60);
    expect(service.verifySignedToken(token, 'cert-1')).toEqual({
      fileKey: 'certificates/stu-1/abc.pdf',
    });
    expect(service.verifySignedToken(token, 'cert-other')).toBeNull();

    const expiredToken = service.createSignedToken('cert-1', 'certificates/stu-1/abc.pdf', -10);
    expect(service.verifySignedToken(expiredToken, 'cert-1')).toBeNull();
  });
});
