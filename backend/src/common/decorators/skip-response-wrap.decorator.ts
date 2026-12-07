import { SetMetadata } from '@nestjs/common';

export const SKIP_RESPONSE_WRAP_KEY = 'skipResponseWrap';

/**
 * Lewati pembungkusan ResponseInterceptor ({ success, data }) untuk endpoint
 * yang mengembalikan payload mentah (mis. health check atau modul lama).
 */
export const SkipResponseWrap = () => SetMetadata(SKIP_RESPONSE_WRAP_KEY, true);
