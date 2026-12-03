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
import type { Response } from 'express';
import { MaterialsService } from './materials.service';

const uploadDir = path.join(process.cwd(), 'uploads', 'materials');

const materialStorage = diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    const ext = path.extname(file.originalname);
    const baseName = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9-_]/g, '_')
      .slice(0, 40);
    cb(null, `${uniqueSuffix}-${baseName}${ext}`);
  },
});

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

    if (
      material.fileUrl.startsWith('http://') ||
      material.fileUrl.startsWith('https://')
    ) {
      return res.redirect(material.fileUrl);
    }

    throw new BadRequestException('File materi tidak tersedia di server');
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: materialStorage,
      limits: { fileSize: 25 * 1024 * 1024 }, // Maksimal 25 MB
    }),
  )
  create(
    @Body() body: { classId?: string; title?: string; fileUrl?: string; lecturerId?: string },
    @UploadedFile() file?: any,
  ) {
    const classId = Number(body.classId);
    if (!classId || Number.isNaN(classId)) {
      throw new BadRequestException('classId wajib berupa angka yang valid');
    }

    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : body.fileUrl || '';

    const lecturerId = body.lecturerId ? Number(body.lecturerId) : undefined;

    return this.materialsService.create({
      classId,
      title: body.title || '',
      fileUrl: resolvedFileUrl,
      lecturerId: lecturerId && !Number.isNaN(lecturerId) ? lecturerId : undefined,
    });
  }

  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: materialStorage,
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { classId?: string; title?: string; fileUrl?: string; lecturerId?: string },
    @UploadedFile() file?: any,
  ) {
    const classId = body.classId ? Number(body.classId) : undefined;
    const lecturerId = body.lecturerId ? Number(body.lecturerId) : undefined;
    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : body.fileUrl;

    return this.materialsService.update(id, {
      title: body.title,
      classId: classId && !Number.isNaN(classId) ? classId : undefined,
      fileUrl: resolvedFileUrl,
      lecturerId: lecturerId && !Number.isNaN(lecturerId) ? lecturerId : undefined,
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