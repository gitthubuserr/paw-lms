import { BadRequestException, CallHandler, ExecutionContext } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { firstValueFrom, of, throwError } from 'rxjs';
import {
  CleanupUploadedFileInterceptor,
  cleanupUploadedFileIfWithinUploadDir,
} from './cleanup-uploaded-file.interceptor';

function createHttpContext(filePath?: string): ExecutionContext {
  const req = filePath ? { file: { path: filePath } } : {};
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('CleanupUploadedFileInterceptor', () => {
  let tempRoot: string;
  let uploadDir: string;
  let outsideDir: string;
  let previousUploadDir: string | undefined;

  beforeEach(() => {
    previousUploadDir = process.env.UPLOAD_DIR;
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'paw-lms-cleanup-test-'));
    uploadDir = path.join(tempRoot, 'uploads');
    outsideDir = path.join(tempRoot, 'outside');
    fs.mkdirSync(path.join(uploadDir, 'materials'), { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    process.env.UPLOAD_DIR = uploadDir;
  });

  afterEach(() => {
    if (previousUploadDir === undefined) {
      delete process.env.UPLOAD_DIR;
    } else {
      process.env.UPLOAD_DIR = previousUploadDir;
    }
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('tidak pernah menghapus file di luar UPLOAD_DIR termasuk path traversal (../)', () => {
    const outsideFile = path.join(outsideDir, 'secret.txt');
    fs.writeFileSync(outsideFile, 'do not delete');

    const traversalPath = path.join(uploadDir, 'materials', '..', '..', 'outside', 'secret.txt');
    cleanupUploadedFileIfWithinUploadDir(traversalPath);
    cleanupUploadedFileIfWithinUploadDir(outsideFile);

    expect(fs.existsSync(outsideFile)).toBe(true);
  });

  it('menghapus file sementara di dalam UPLOAD_DIR saat terjadi error di pipeline', async () => {
    const uploadedFile = path.join(uploadDir, 'materials', 'temp-upload.pdf');
    fs.writeFileSync(uploadedFile, 'temporary uploaded bytes');
    expect(fs.existsSync(uploadedFile)).toBe(true);

    const interceptor = new CleanupUploadedFileInterceptor();
    const ctx = createHttpContext(uploadedFile);
    const failingHandler: CallHandler = {
      handle: () => throwError(() => new BadRequestException('Validasi gagal')),
    };

    await expect(
      firstValueFrom(interceptor.intercept(ctx, failingHandler)),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(fs.existsSync(uploadedFile)).toBe(false);
  });

  it('tidak menghapus file yang valid jika pipeline berhasil', async () => {
    const uploadedFile = path.join(uploadDir, 'materials', 'valid-upload.pdf');
    fs.writeFileSync(uploadedFile, 'valid uploaded bytes');

    const interceptor = new CleanupUploadedFileInterceptor();
    const ctx = createHttpContext(uploadedFile);
    const okHandler: CallHandler = {
      handle: () => of({ ok: true }),
    };

    const result = await firstValueFrom(interceptor.intercept(ctx, okHandler));
    expect(result).toEqual({ ok: true });
    expect(fs.existsSync(uploadedFile)).toBe(true);
  });
});
