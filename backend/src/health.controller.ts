import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
import { SkipResponseWrap } from './common/decorators/skip-response-wrap.decorator';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('Health')
@SkipResponseWrap()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Untuk healthcheck Docker / monitoring. Ikut memeriksa koneksi database. */
  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      message: 'PAW LMS API is running',
      timestamp: new Date().toISOString(),
    };
  }
}
