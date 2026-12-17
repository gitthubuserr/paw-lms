import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';

export type SubmissionActor = Pick<SafeUser, 'id' | 'role'>;

const submissionInclude = {
  student: {
    select: {
      id: true,
      name: true,
      email: true,
      identityNumber: true,
    },
  },
  assignment: {
    select: {
      id: true,
      title: true,
      deadline: true,
      classId: true,
      class: {
        select: {
          id: true,
          name: true,
          lecturerId: true,
          lecturer: {
            select: { id: true, name: true, email: true },
          },
        },
      },
    },
  },
  grade: {
    select: {
      id: true,
      score: true,
      feedback: true,
      gradedAt: true,
      grader: {
        select: { id: true, name: true },
      },
    },
  },
} satisfies Prisma.SubmissionInclude;

@Injectable()
export class SubmissionsService {
  constructor(private readonly prisma: PrismaService) {}

  private getUploadRoot(): string {
    return path.resolve(
      process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
    );
  }

  isValidExternalUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private validateFileUrl(fileUrl: string, isUploadedFile: boolean): string {
    const trimmed = fileUrl.trim();
    if (!trimmed) {
      throw new BadRequestException(
        'File unggahan atau tautan URL tugas wajib disertakan',
      );
    }

    if (isUploadedFile) {
      if (
        !trimmed.startsWith('/uploads/submissions/') ||
        trimmed.includes('..') ||
        trimmed.includes('\\')
      ) {
        throw new BadRequestException('Path file unggahan tidak valid');
      }
      return trimmed;
    }

    if (!this.isValidExternalUrl(trimmed)) {
      throw new BadRequestException(
        'URL tugas harus berupa tautan http:// atau https:// yang valid',
      );
    }

    return trimmed;
  }

  resolveLocalFilePath(fileUrl: string): string | null {
    if (!fileUrl.startsWith('/uploads/')) return null;

    const relativePath = fileUrl.replace(/^\/uploads\/+/, '');
    if (!relativePath || relativePath.includes('\0')) return null;

    const uploadRoot = this.getUploadRoot();
    const resolved = path.resolve(uploadRoot, relativePath);

    if (
      resolved === uploadRoot ||
      !resolved.startsWith(`${uploadRoot}${path.sep}`)
    ) {
      return null;
    }

    try {
      return fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? resolved
        : null;
    } catch {
      return null;
    }
  }

  private removeLocalFileIfExists(fileUrl: string) {
    const localPath = this.resolveLocalFilePath(fileUrl);
    if (localPath) {
      try {
        fs.unlinkSync(localPath);
      } catch {
        // Abaikan jika file sudah tidak ada
      }
    }
  }

  async submit(
    data: {
      assignmentId: number;
      fileUrl: string;
      isUploadedFile?: boolean;
    },
    actor: SubmissionActor,
  ) {
    const cleanupOnError = () => {
      if (data.isUploadedFile && data.fileUrl) {
        this.removeLocalFileIfExists(data.fileUrl);
      }
    };

    try {
      if (actor.role !== 'STUDENT') {
        throw new ForbiddenException(
          'Hanya mahasiswa yang dapat mengumpulkan tugas',
        );
      }

      const validatedFileUrl = this.validateFileUrl(
        data.fileUrl,
        Boolean(data.isUploadedFile),
      );

      const assignment = await this.prisma.assignment.findUnique({
        where: { id: data.assignmentId },
        select: {
          id: true,
          classId: true,
          deadline: true,
        },
      });

      if (!assignment) {
        throw new NotFoundException(
          `Tugas dengan ID ${data.assignmentId} tidak ditemukan`,
        );
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: {
          classId_studentId: {
            classId: assignment.classId,
            studentId: actor.id,
          },
        },
      });

      if (!enrollment) {
        throw new ForbiddenException(
          'Anda tidak terdaftar di kelas untuk tugas ini',
        );
      }

      if (new Date() > assignment.deadline) {
        throw new BadRequestException(
          'Batas waktu pengumpulan tugas sudah lewat',
        );
      }

      const existing = await this.prisma.submission.findUnique({
        where: {
          assignmentId_studentId: {
            assignmentId: data.assignmentId,
            studentId: actor.id,
          },
        },
        include: {
          grade: { select: { id: true } },
        },
      });

      if (existing) {
        if (existing.grade) {
          throw new BadRequestException(
            'Tugas yang sudah dinilai tidak dapat diubah lagi',
          );
        }

        const updated = await this.prisma.submission.update({
          where: { id: existing.id },
          data: {
            fileUrl: validatedFileUrl,
            submittedAt: new Date(),
          },
          include: submissionInclude,
        });

        if (existing.fileUrl !== validatedFileUrl) {
          this.removeLocalFileIfExists(existing.fileUrl);
        }

        return updated;
      }

      return await this.prisma.submission.create({
        data: {
          assignmentId: data.assignmentId,
          studentId: actor.id,
          fileUrl: validatedFileUrl,
        },
        include: submissionInclude,
      });
    } catch (error) {
      cleanupOnError();
      throw error;
    }
  }

  async findMySubmissions(actor: SubmissionActor) {
    if (actor.role !== 'STUDENT') {
      throw new ForbiddenException('Endpoint ini khusus untuk mahasiswa');
    }

    return this.prisma.submission.findMany({
      where: { studentId: actor.id },
      include: submissionInclude,
      orderBy: { submittedAt: 'desc' },
    });
  }

  async findByAssignment(assignmentId: number, actor: SubmissionActor) {
    if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
      throw new ForbiddenException(
        'Hanya dosen pengampu atau admin yang dapat melihat seluruh pengumpulan',
      );
    }

    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      select: {
        id: true,
        class: { select: { id: true, lecturerId: true } },
      },
    });

    if (!assignment) {
      throw new NotFoundException(
        `Tugas dengan ID ${assignmentId} tidak ditemukan`,
      );
    }

    if (
      actor.role === 'LECTURER' &&
      assignment.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException('Anda bukan dosen pengajar kelas ini');
    }

    return this.prisma.submission.findMany({
      where: { assignmentId },
      include: submissionInclude,
      orderBy: { submittedAt: 'desc' },
    });
  }

  async findOne(id: number, actor: SubmissionActor) {
    const submission = await this.prisma.submission.findUnique({
      where: { id },
      include: submissionInclude,
    });

    if (!submission) {
      throw new NotFoundException(
        `Pengumpulan tugas dengan ID ${id} tidak ditemukan`,
      );
    }

    if (
      actor.role === 'LECTURER' &&
      submission.assignment.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException('Anda bukan dosen pengajar kelas ini');
    }

    if (actor.role === 'STUDENT' && submission.studentId !== actor.id) {
      throw new ForbiddenException(
        'Anda hanya dapat mengakses pengumpulan tugas milik Anda sendiri',
      );
    }

    return submission;
  }

  async remove(id: number, actor: SubmissionActor) {
    const submission = await this.prisma.submission.findUnique({
      where: { id },
      include: {
        grade: { select: { id: true } },
        assignment: { select: { deadline: true } },
      },
    });

    if (!submission) {
      throw new NotFoundException(
        `Pengumpulan tugas dengan ID ${id} tidak ditemukan`,
      );
    }

    if (actor.role === 'STUDENT') {
      if (submission.studentId !== actor.id) {
        throw new ForbiddenException(
          'Anda hanya dapat membatalkan pengumpulan tugas milik Anda sendiri',
        );
      }

      if (submission.grade) {
        throw new BadRequestException(
          'Pengumpulan yang sudah dinilai tidak dapat dibatalkan',
        );
      }

      if (new Date() > submission.assignment.deadline) {
        throw new BadRequestException(
          'Pengumpulan tidak dapat dibatalkan setelah batas waktu berakhir',
        );
      }
    } else if (actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Anda tidak berhak menghapus pengumpulan ini',
      );
    }

    const deleted = await this.prisma.submission.delete({
      where: { id },
    });

    this.removeLocalFileIfExists(submission.fileUrl);

    return deleted;
  }
}
