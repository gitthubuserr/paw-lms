import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';
import { SKIP_RESPONSE_WRAP_KEY } from '../decorators/skip-response-wrap.decorator';

/**
 * Bungkus respons sukses: { success: true, data, meta? }.
 * Service yang mengembalikan { items, meta } otomatis menjadi data=items + meta.
 * Endpoint dengan @SkipResponseWrap() dilewati agar tetap mengembalikan payload mentah.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_RESPONSE_WRAP_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) return next.handle();

    return next.handle().pipe(
      map((result) => {
        if (
          result &&
          typeof result === 'object' &&
          'items' in result &&
          'meta' in result
        ) {
          const { items, meta } = result as { items: unknown; meta: unknown };
          return { success: true, data: items, meta };
        }
        return { success: true, data: result ?? null };
      }),
    );
  }
}
