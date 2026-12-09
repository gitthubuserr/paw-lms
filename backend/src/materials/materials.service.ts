import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';

export type MaterialActor = Pick<SafeUser, 'id' | 'role'>;

@Injectable()
export class MaterialsService {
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
      throw new BadRequestException('File atau URL materi wajib disertakan');
    }

    if (isUploadedFile) {
      if (
        !trimmed.startsWith('/uploads/materials/') ||
        trimmed.includes('..') ||
        trimmed.includes('\\')
      ) {
        throw new BadRequestException('Path file unggahan tidak valid');
      }
      return trimmed;
    }

    if (!this.isValidExternalUrl(trimmed)) {
      throw new BadRequestException(
        'URL materi harus diawali http:// atau https://',
      );
    }

    return trimmed;
  }

  async findAll(classId?: number) {
    return this.prisma.material.findMany({
      where: classId ? { classId } : undefined,
      include: {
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
      orderBy: { uploadedAt: 'desc' },
    });
  }

  async findOne(id: number) {
    const material = await this.prisma.material.findUnique({
      where: { id },
      include: {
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
    });

    if (!material) {
      throw new NotFoundException(`Materi dengan ID ${id} tidak ditemukan`);
    }

    return material;
  }

  async create(
    data: {
      classId: number;
      title: string;
      fileUrl: string;
      isUploadedFile?: boolean;
    },
    actor: MaterialActor,
  ) {
    const cleanupOnError = () => {
      if (data.isUploadedFile && data.fileUrl) {
        this.removeLocalFileIfExists(data.fileUrl);
      }
    };

    try {
      if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
        throw new ForbiddenException(
          'Hanya dosen pengampu atau admin yang berhak mengunggah materi',
        );
      }

      if (!data.title?.trim()) {
        throw new BadRequestException('Judul materi wajib diisi');
      }

      const validatedFileUrl = this.validateFileUrl(
        data.fileUrl,
        Boolean(data.isUploadedFile),
      );

      const targetClass = await this.prisma.class.findUnique({
        where: { id: data.classId },
      });

      if (!targetClass) {
        throw new NotFoundException(
          `Kelas dengan ID ${data.classId} tidak ditemukan`,
        );
      }

      // Dosen hanya boleh mengunggah materi ke kelas yang diampu
      if (actor.role === 'LECTURER' && targetClass.lecturerId !== actor.id) {
        throw new ForbiddenException(
          'Hanya dosen pengampu kelas ini yang berhak mengunggah materi',
        );
      }

      return await this.prisma.material.create({
        data: {
          classId: data.classId,
          title: data.title.trim(),
          fileUrl: validatedFileUrl,
        },
        include: {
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
      });
    } catch (error) {
      cleanupOnError();
      throw error;
    }
  }

  async update(
    id: number,
    data: {
      title?: string;
      classId?: number;
      fileUrl?: string;
      isUploadedFile?: boolean;
    },
    actor: MaterialActor,
  ) {
    const cleanupOnError = () => {
      if (data.isUploadedFile && data.fileUrl) {
        this.removeLocalFileIfExists(data.fileUrl);
      }
    };

    try {
      if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
        throw new ForbiddenException(
          'Hanya dosen pengampu atau admin yang berhak mengubah materi',
        );
      }

      const existing = await this.findOne(id);

      if (actor.role === 'LECTURER' && existing.class.lecturerId !== actor.id) {
        throw new ForbiddenException(
          'Hanya dosen pengampu kelas ini yang berhak mengubah materi',
        );
      }

      if (data.title !== undefined && !data.title.trim()) {
        throw new BadRequestException('Judul materi wajib diisi');
      }

      if (data.classId && data.classId !== existing.classId) {
        const targetClass = await this.prisma.class.findUnique({
          where: { id: data.classId },
        });
        if (!targetClass) {
          throw new NotFoundException(
            `Kelas dengan ID ${data.classId} tidak ditemukan`,
          );
        }
        if (actor.role === 'LECTURER' && targetClass.lecturerId !== actor.id) {
          throw new ForbiddenException(
            'Anda hanya dapat memindahkan materi ke kelas yang Anda ampu',
          );
        }
      }

      const validatedFileUrl =
        data.fileUrl !== undefined
          ? this.validateFileUrl(data.fileUrl, Boolean(data.isUploadedFile))
          : undefined;

      const updated = await this.prisma.material.update({
        where: { id },
        data: {
          ...(data.title !== undefined ? { title: data.title.trim() } : {}),
          ...(data.classId !== undefined ? { classId: data.classId } : {}),
          ...(validatedFileUrl !== undefined
            ? { fileUrl: validatedFileUrl }
            : {}),
        },
        include: {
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
      });

      // Hapus file lokal lama setelah update DB berhasil jika file diganti
      if (validatedFileUrl && existing.fileUrl !== validatedFileUrl) {
        this.removeLocalFileIfExists(existing.fileUrl);
      }

      return updated;
    } catch (error) {
      cleanupOnError();
      throw error;
    }
  }

  async remove(id: number, actor: MaterialActor) {
    if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
      throw new ForbiddenException(
        'Hanya dosen pengampu atau admin yang berhak menghapus materi',
      );
    }

    const existing = await this.findOne(id);

    if (actor.role === 'LECTURER' && existing.class.lecturerId !== actor.id) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini yang berhak menghapus materi',
      );
    }

    await this.prisma.material.delete({ where: { id } });
    this.removeLocalFileIfExists(existing.fileUrl);

    return { message: 'Materi berhasil dihapus' };
  }

  resolveLocalFilePath(fileUrl: string): string | null {
    if (!fileUrl.startsWith('/uploads/')) return null;

    const uploadRoot = this.getUploadRoot();
    const relativePath = fileUrl.slice('/uploads/'.length);
    if (!relativePath || relativePath.includes('\0')) return null;

    const fullPath = path.resolve(uploadRoot, relativePath);
    if (
      fullPath === uploadRoot ||
      !fullPath.startsWith(`${uploadRoot}${path.sep}`)
    ) {
      return null;
    }

    try {
      return fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()
        ? fullPath
        : null;
    } catch {
      return null;
    }
  }

  private removeLocalFileIfExists(fileUrl: string) {
    const fullPath = this.resolveLocalFilePath(fileUrl);
    if (fullPath) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Abaikan jika file sudah tidak ada di disk
      }
    }
  }
}
