import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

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

  async create(data: {
    classId: number;
    title: string;
    fileUrl: string;
    lecturerId?: number;
  }) {
    if (!data.title?.trim()) {
      throw new BadRequestException('Judul materi wajib diisi');
    }
    if (!data.fileUrl?.trim()) {
      throw new BadRequestException('File atau URL materi wajib disertakan');
    }

    const targetClass = await this.prisma.class.findUnique({
      where: { id: data.classId },
    });

    if (!targetClass) {
      throw new NotFoundException(`Kelas dengan ID ${data.classId} tidak ditemukan`);
    }

    // Validasi dosen pengampu kelas jika lecturerId dikirim
    if (data.lecturerId && targetClass.lecturerId !== data.lecturerId) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini yang berhak mengunggah materi',
      );
    }

    return this.prisma.material.create({
      data: {
        classId: data.classId,
        title: data.title.trim(),
        fileUrl: data.fileUrl.trim(),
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
  }

  async update(
    id: number,
    data: {
      title?: string;
      classId?: number;
      fileUrl?: string;
      lecturerId?: number;
    },
  ) {
    const existing = await this.findOne(id);

    if (data.lecturerId && existing.class.lecturerId !== data.lecturerId) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini yang berhak mengubah materi',
      );
    }

    if (data.classId && data.classId !== existing.classId) {
      const targetClass = await this.prisma.class.findUnique({
        where: { id: data.classId },
      });
      if (!targetClass) {
        throw new NotFoundException(`Kelas dengan ID ${data.classId} tidak ditemukan`);
      }
    }

    // Hapus file lokal lama jika diganti file baru
    if (data.fileUrl && existing.fileUrl !== data.fileUrl) {
      this.removeLocalFileIfExists(existing.fileUrl);
    }

    return this.prisma.material.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.classId !== undefined ? { classId: data.classId } : {}),
        ...(data.fileUrl !== undefined ? { fileUrl: data.fileUrl.trim() } : {}),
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
  }

  async remove(id: number, lecturerId?: number) {
    const existing = await this.findOne(id);

    if (lecturerId && existing.class.lecturerId !== lecturerId) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini yang berhak menghapus materi',
      );
    }

    this.removeLocalFileIfExists(existing.fileUrl);

    await this.prisma.material.delete({ where: { id } });
    return { message: 'Materi berhasil dihapus' };
  }

  resolveLocalFilePath(fileUrl: string): string | null {
    if (!fileUrl.startsWith('/uploads/')) return null;
    const relativePath = fileUrl.replace(/^\/+/, '');
    const fullPath = path.join(process.cwd(), relativePath);
    return fs.existsSync(fullPath) ? fullPath : null;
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