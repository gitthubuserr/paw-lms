import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ACCESS_COOKIE,
  CleanupUploadedFileInterceptor,
  CurrentUser,
  Roles,
} from '../common';
import type { SafeUser } from '../common';
import { CreateSubmissionDto } from './dto/create-submission.dto';
import { SubmissionsService } from './submissions.service';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.zip',
  '.rar',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

function getSubmissionsUploadDir(): string {
  const uploadRoot = path.resolve(
    process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
  );
  return path.join(uploadRoot, 'submissions');
}

const submissionStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const uploadDir = getSubmissionsUploadDir();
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
    cb(null, `${uniqueSuffix}-${baseName || 'submission'}${ext}`);
  },
});

const submissionFileFilter = (
  _req: unknown,
  file: Express.Multer.File,
  cb: (error: Error | null, acceptFile: boolean) => void,
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    cb(
      new BadRequestException(
        `Tipe file "${ext || 'tanpa ekstensi'}" tidak diizinkan. Format didukung: PDF, Office, TXT, ZIP/RAR, dan gambar.`,
      ),
      false,
    );
    return;
  }
  cb(null, true);
};

@ApiTags('Submissions')
@ApiBearerAuth()
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Post()
  @Roles(Role.STUDENT)
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Kumpulkan atau perbarui jawaban tugas (unggah file lokal atau URL eksternal)',
  })
  @UseInterceptors(
    CleanupUploadedFileInterceptor,
    FileInterceptor('file', {
      storage: submissionStorage,
      fileFilter: submissionFileFilter,
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  submit(
    @Body() dto: CreateSubmissionDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() actor: SafeUser,
  ) {
    const resolvedFileUrl = file
      ? `/uploads/submissions/${file.filename}`
      : dto.fileUrl;

    if (!resolvedFileUrl || !resolvedFileUrl.trim()) {
      throw new BadRequestException(
        'Silakan unggah file tugas atau masukkan URL tautan tugas',
      );
    }

    return this.submissionsService.submit(
      {
        assignmentId: dto.assignmentId,
        fileUrl: resolvedFileUrl,
        isUploadedFile: Boolean(file),
      },
      actor,
    );
  }

  @Get('my')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Daftar pengumpulan tugas milik mahasiswa yang sedang login' })
  findMy(@CurrentUser() actor: SafeUser) {
    return this.submissionsService.findMySubmissions(actor);
  }

  @Get('assignment/:assignmentId')
  @Roles(Role.ADMIN, Role.LECTURER)
  @ApiOperation({ summary: 'Daftar pengumpulan mahasiswa untuk satu tugas' })
  findByAssignment(
    @Param('assignmentId', ParseIntPipe) assignmentId: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.submissionsService.findByAssignment(assignmentId, actor);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Unduh atau pratinjau berkas pengumpulan secara terautentikasi' })
  async download(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
    @Res() res: Response,
    @Query('inline') inline?: string,
  ) {
    const submission = await this.submissionsService.findOne(id, actor);
    const localFilePath = this.submissionsService.resolveLocalFilePath(
      submission.fileUrl,
    );

    if (localFilePath) {
      const ext = path.extname(localFilePath);
      const safeStudent =
        submission.student.name.replace(/[^a-zA-Z0-9-_ ]/g, '_').trim() ||
        'mahasiswa';
      const safeTitle =
        submission.assignment.title.replace(/[^a-zA-Z0-9-_ ]/g, '_').trim() ||
        'tugas';
      const fileName = `${safeTitle}-${safeStudent}${ext}`;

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

    if (this.submissionsService.isValidExternalUrl(submission.fileUrl)) {
      return res.redirect(302, submission.fileUrl);
    }

    throw new NotFoundException(
      'File pengumpulan tugas tidak ditemukan di server',
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail satu pengumpulan tugas' })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.submissionsService.findOne(id, actor);
  }

  @Delete(':id')
  @Roles(Role.STUDENT, Role.ADMIN)
  @ApiOperation({ summary: 'Batalkan pengumpulan tugas (sebelum deadline & belum dinilai)' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.submissionsService.remove(id, actor);
  }
}
