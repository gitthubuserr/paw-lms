import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import * as path from 'path';
import { AppModule } from './app.module';
import { ACCESS_COOKIE } from './common/constants';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Konfigurasi reverse proxy
  if (config.get('TRUST_PROXY') === 'true') {
    app.set('trust proxy', 1);
  }

  // Prefix seluruh endpoint API
  app.setGlobalPrefix('api');

  // Middleware keamanan
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  // Konfigurasi CORS (mendukung CORS_ORIGIN dari docker-compose.prod maupun FRONTEND_ORIGIN)
  const allowedOrigins = (
    config.get<string>('CORS_ORIGIN') ??
    config.get<string>('FRONTEND_ORIGIN') ??
    'http://localhost:3000'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  // Validasi request
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  // Sajikan file upload statis (menghormati UPLOAD_DIR dari docker-compose.prod)
  const uploadRoot = path.resolve(
    config.get<string>('UPLOAD_DIR') ?? path.join(process.cwd(), 'uploads'),
  );
  app.useStaticAssets(uploadRoot, {
    prefix: '/uploads/',
  });

  app.enableShutdownHooks();

  // Dokumentasi Swagger
  if (config.get('NODE_ENV') !== 'production') {
    const doc = new DocumentBuilder()
      .setTitle('PAW LMS API')
      .setDescription(
        'Kontrak API bersama tim. Login lewat POST /api/auth/login.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth(ACCESS_COOKIE)
      .build();

    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, doc),
    );
  }

  const port = Number(config.get('PORT') ?? 3001);

  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log(
    `API berjalan di http://localhost:${port}/api (docs: /api/docs)`,
  );
}

void bootstrap();
