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
import { Role } from '@prisma/client';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import type { Express, Response } from 'express';
import {
  CleanupUploadedFileInterceptor,
  CurrentUser,
  Roles,
  SkipResponseWrap,
} from '../common';
import type { SafeUser } from '../common';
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

@Controller('materials')
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Get()
  findAll(
    @CurrentUser() actor: SafeUser,
    @Query('classId') classId?: string,
  ) {
    if (classId !== undefined && classId !== '') {
      const parsedClassId = Number(classId);

      if (!Number.isInteger(parsedClassId) || parsedClassId < 1) {
        throw new BadRequestException(
          'classId harus berupa bilangan bulat positif',
        );
      }

      return this.materialsService.findAll(actor, parsedClassId);
    }

    return this.materialsService.findAll(actor);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.materialsService.findOne(id, actor);
  }

  @Get(':id/download')
  @SkipResponseWrap()
  async download(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
    @Res() res: Response,
    @Query('inline') inline?: string,
  ) {
    const material = await this.materialsService.findOne(id, actor);

    const localFilePath = this.materialsService.resolveLocalFilePath(
      material.fileUrl,
    );

    if (localFilePath) {
      const ext = path.extname(localFilePath);

      const safeTitle =
        material.title.replace(/[^a-zA-Z0-9-_ ]/g, '_').trim() || 'materi';

      const fileName = `${safeTitle}${ext}`;

      if (inline === '1' || inline === 'true') {
        res.type(ext);

        res.setHeader(
          'Content-Disposition',
          `inline; filename="${fileName}"`,
        );

        return res.sendFile(localFilePath);
      }

      return res.download(localFilePath, fileName);
    }

    if (this.materialsService.isValidExternalUrl(material.fileUrl)) {
      return res.redirect(material.fileUrl);
    }

    throw new BadRequestException('File materi tidak tersedia di server');
  }

  @Post()
  @Roles(Role.ADMIN, Role.LECTURER)
  @UseInterceptors(
    CleanupUploadedFileInterceptor,
    FileInterceptor('file', {
      storage: materialStorage,
      fileFilter: materialFileFilter,
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  create(
    @Body() dto: CreateMaterialDto,
    @CurrentUser() actor: SafeUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : dto.fileUrl ?? '';

    return this.materialsService.create(
      {
        classId: dto.classId,
        title: dto.title,
        fileUrl: resolvedFileUrl,
        isUploadedFile: Boolean(file),

        assignmentTitle: dto.assignmentTitle,
        assignmentDescription: dto.assignmentDescription,
        assignmentDeadline: dto.assignmentDeadline,
      },
      actor,
    );
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  @UseInterceptors(
    CleanupUploadedFileInterceptor,
    FileInterceptor('file', {
      storage: materialStorage,
      fileFilter: materialFileFilter,
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMaterialDto,
    @CurrentUser() actor: SafeUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const resolvedFileUrl = file
      ? `/uploads/materials/${file.filename}`
      : dto.fileUrl;

    return this.materialsService.update(
      id,
      {
        title: dto.title,
        classId: dto.classId,
        fileUrl: resolvedFileUrl,
        isUploadedFile: Boolean(file),

        assignmentTitle: dto.assignmentTitle,
        assignmentDescription: dto.assignmentDescription,
        assignmentDeadline: dto.assignmentDeadline,
      },
      actor,
    );
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.materialsService.remove(id, actor);
  }
}