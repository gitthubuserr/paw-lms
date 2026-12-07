import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import type { Express, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { SkipResponseWrap } from '../common/decorators/skip-response-wrap.decorator';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { MaterialsService } from './materials.service';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.md',
  '.csv',
  '.zip',
  '.rar',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.mp4',
  '.mp3',
]);

function getMaterialsUploadDir(): string {
  const uploadRoot = path.resolve(
    process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
  );
  return path.join(uploadRoot, 'materials');
}

const materialStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const uploadDir = getMaterialsUploadDir();
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    const ext = path.extname(file.originalname).toLowerCase();
    const baseName = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9-_]/g, '_')
      .slice(0, 40);
    cb(null, `${uniqueSuffix}-${baseName || 'file'}${ext}`);
  },
});

const materialFileFilter = (
  _req: unknown,
  file: Express.Multer.File,
  cb: (error: Error | null, acceptFile: boolean) => void,
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    cb(
      new BadRequestException(
        'Tipe file tidak diizinkan. Gunakan PDF, dokumen Office, teks, arsip ZIP/RAR, gambar (PNG/JPG/WEBP), atau media MP3/MP4.',
      ),
      false,
    );
    return;
  }
  cb(null, true);
};

// TODO: hapus @Public() & @SkipResponseWrap() setelah frontend modul materials terintegrasi AuthProvider & services/api
@Public()
@SkipResponseWrap()
@Controller('materials')
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Get()
  findAll(@Query('classId') classId?: string) {
    const parsedClassId = classId ? Number(classId) : undefined;
    return this.materialsService.findAll(
      parsedClassId && !Number.isNaN(parsedClassId) ? parsedClassId : undefined,
    );
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.materialsService.findOne(id);
  }

  @Get(':id/download')
  async download(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const material = await this.materialsService.findOne(id);
    const localFilePath = this.materialsService.resolveLocalFilePath(
      material.fileUrl,
    );

    if (localFilePath) {
      const ext = path.extname(localFilePath);
      const safeTitle = material.title.replace(/[^a-zA-Z0-9-_ ]/g, '_');
      return res.download(localFilePath, `${safeTitle}${ext}`);
    }

    if (this.materialsService.isValidExternalUrl(material.fileUrl)) {
      return res.redirect(material.fileUrl);
    }

    throw new BadRequestException('File materi tidak tersedia di server');
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: materialStorage,
      fileFilter: materialFileFilter,
      limits: { fileSize: 25 * 1024 * 1024 }, // Maksimal 25 MB
    }),
  )
  create(
    @Body() dto: CreateMaterialDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : dto.fileUrl ?? '';

    return this.materialsService.create({
      classId: dto.classId,
      title: dto.title,
      fileUrl: resolvedFileUrl,
      isUploadedFile: Boolean(file),
      lecturerId: dto.lecturerId,
    });
  }

  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: materialStorage,
      fileFilter: materialFileFilter,
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMaterialDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : dto.fileUrl;

    return this.materialsService.update(id, {
      title: dto.title,
      classId: dto.classId,
      fileUrl: resolvedFileUrl,
      isUploadedFile: Boolean(file),
      lecturerId: dto.lecturerId,
    });
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Query('lecturerId') lecturerId?: string,
  ) {
    const parsedLecturerId = lecturerId ? Number(lecturerId) : undefined;
    return this.materialsService.remove(
      id,
      parsedLecturerId && !Number.isNaN(parsedLecturerId)
        ? parsedLecturerId
        : undefined,
    );
  }
}
