import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Express, Request } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { Observable, catchError, throwError } from 'rxjs';

export function cleanupUploadedFileIfWithinUploadDir(filePath?: string): void {
  if (!filePath || filePath.includes('\0')) return;

  const uploadRoot = path.resolve(
    process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
  );
  const resolved = path.resolve(filePath);

  if (
    resolved === uploadRoot ||
    !resolved.startsWith(`${uploadRoot}${path.sep}`)
  ) {
    return;
  }

  try {
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Abaikan jika file sudah terhapus atau tidak dapat diakses
  }
}

/**
 * Menghapus file yang sudah disimpan Multer jika Pipe (ValidationPipe/ParseIntPipe)
 * atau handler melempar error, agar tidak meninggalkan orphan file di disk.
 */
@Injectable()
export class CleanupUploadedFileInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { file?: Express.Multer.File }>();

    return next.handle().pipe(
      catchError((err: unknown) => {
        cleanupUploadedFileIfWithinUploadDir(req?.file?.path);
        return throwError(() => err);
      }),
    );
  }
}
