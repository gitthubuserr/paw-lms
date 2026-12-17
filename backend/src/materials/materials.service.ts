import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';

export type MaterialActor = Pick<SafeUser, 'id' | 'role'>;

const materialInclude = {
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
  assignment: true,
} satisfies Prisma.MaterialInclude;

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

  private validateFileUrl(
    fileUrl: string,
    isUploadedFile: boolean,
  ): string {
    const trimmed = fileUrl.trim();

    if (!trimmed) {
      throw new BadRequestException(
        'File atau URL materi wajib disertakan',
      );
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

  private async findMaterialOrThrow(id: number) {
    const material = await this.prisma.material.findUnique({
      where: { id },
      include: materialInclude,
    });

    if (!material) {
      throw new NotFoundException(
        `Materi dengan ID ${id} tidak ditemukan`,
      );
    }

    return material;
  }

  private async assertCanReadClass(
    classId: number,
    actor: MaterialActor,
  ) {
    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, lecturerId: true },
    });

    if (!targetClass) {
      throw new NotFoundException(
        `Kelas dengan ID ${classId} tidak ditemukan`,
      );
    }

    if (actor.role === 'ADMIN') {
      return;
    }

    if (actor.role === 'LECTURER') {
      if (targetClass.lecturerId !== actor.id) {
        throw new ForbiddenException(
          'Anda bukan dosen pengajar kelas ini',
        );
      }

      return;
    }

    const enrolled = await this.prisma.enrollment.findUnique({
      where: {
        classId_studentId: {
          classId,
          studentId: actor.id,
        },
      },
    });

    if (!enrolled) {
      throw new ForbiddenException(
        'Anda tidak terdaftar di kelas ini',
      );
    }
  }

  async findAll(actor: MaterialActor, classId?: number) {
    if (classId !== undefined) {
      await this.assertCanReadClass(classId, actor);

      return this.prisma.material.findMany({
        where: { classId },
        include: materialInclude,
        orderBy: { uploadedAt: 'desc' },
      });
    }

    let where: Prisma.MaterialWhereInput | undefined;

    if (actor.role === 'LECTURER') {
      where = { class: { lecturerId: actor.id } };
    } else if (actor.role === 'STUDENT') {
      where = {
        class: {
          enrollments: {
            some: { studentId: actor.id },
          },
        },
      };
    }

    return this.prisma.material.findMany({
      where,
      include: materialInclude,
      orderBy: { uploadedAt: 'desc' },
    });
  }

  async findOne(id: number, actor: MaterialActor) {
    const material = await this.findMaterialOrThrow(id);

    if (
      actor.role === 'LECTURER' &&
      material.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Anda bukan dosen pengajar kelas ini',
      );
    }

    if (actor.role === 'STUDENT') {
      const enrolled = await this.prisma.enrollment.findUnique({
        where: {
          classId_studentId: {
            classId: material.classId,
            studentId: actor.id,
          },
        },
      });

      if (!enrolled) {
        throw new ForbiddenException(
          'Anda tidak terdaftar di kelas ini',
        );
      }
    }

    return material;
  }

  // ============================================================
  // CREATE MATERIAL + OPTIONAL ASSIGNMENT
  // ============================================================

  async create(
    data: {
      classId: number;
      title: string;
      fileUrl: string;
      isUploadedFile?: boolean;

      assignmentTitle?: string;
      assignmentDescription?: string;
      assignmentDeadline?: string;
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

      if (
        actor.role === 'LECTURER' &&
        targetClass.lecturerId !== actor.id
      ) {
        throw new ForbiddenException(
          'Hanya dosen pengampu kelas ini yang berhak mengunggah materi',
        );
      }

      // Periksa apakah dosen mengirimkan data tugas.
      const hasAssignmentData =
        data.assignmentTitle !== undefined ||
        data.assignmentDescription !== undefined ||
        data.assignmentDeadline !== undefined;

      let assignmentInput: {
        title: string;
        description: string | null;
        deadline: Date;
      } | null = null;

      if (hasAssignmentData) {
        const assignmentTitle = data.assignmentTitle?.trim();

        if (!assignmentTitle) {
          throw new BadRequestException(
            'Judul tugas wajib diisi',
          );
        }

        if (!data.assignmentDeadline) {
          throw new BadRequestException(
            'Batas pengumpulan tugas wajib diisi',
          );
        }

        const deadline = new Date(data.assignmentDeadline);

        if (Number.isNaN(deadline.getTime())) {
          throw new BadRequestException(
            'Tanggal batas pengumpulan tidak valid',
          );
        }

        assignmentInput = {
          title: assignmentTitle,
          description:
            data.assignmentDescription?.trim() || null,
          deadline,
        };
      }

      // Materi dan tugas disimpan dalam satu transaksi.
      return await this.prisma.$transaction(async (tx) => {
        const material = await tx.material.create({
          data: {
            classId: data.classId,
            title: data.title.trim(),
            fileUrl: validatedFileUrl,
          },
        });

        if (assignmentInput) {
          await tx.assignment.create({
            data: {
              classId: data.classId,
              materialId: material.id,
              ...assignmentInput,
            },
          });
        }

        return tx.material.findUniqueOrThrow({
          where: { id: material.id },
          include: materialInclude,
        });
      });
    } catch (error) {
      cleanupOnError();
      throw error;
    }
  }

  // ============================================================
  // UPDATE MATERIAL + OPTIONAL ASSIGNMENT
  // ============================================================

  async update(
    id: number,
    data: {
      title?: string;
      classId?: number;
      fileUrl?: string;
      isUploadedFile?: boolean;

      assignmentTitle?: string;
      assignmentDescription?: string;
      assignmentDeadline?: string;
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

      const existing = await this.findMaterialOrThrow(id);

      if (
        actor.role === 'LECTURER' &&
        existing.class.lecturerId !== actor.id
      ) {
        throw new ForbiddenException(
          'Hanya dosen pengampu kelas ini yang berhak mengubah materi',
        );
      }

      if (data.title !== undefined && !data.title.trim()) {
        throw new BadRequestException(
          'Judul materi wajib diisi',
        );
      }

      // Kelas tujuan materi.
      const targetClassId = data.classId ?? existing.classId;

      // Periksa kelas tujuan apabila materi dipindahkan.
      if (targetClassId !== existing.classId) {
        const targetClass = await this.prisma.class.findUnique({
          where: { id: targetClassId },
        });

        if (!targetClass) {
          throw new NotFoundException(
            `Kelas dengan ID ${targetClassId} tidak ditemukan`,
          );
        }

        if (
          actor.role === 'LECTURER' &&
          targetClass.lecturerId !== actor.id
        ) {
          throw new ForbiddenException(
            'Anda hanya dapat memindahkan materi ke kelas yang Anda ampu',
          );
        }
      }

      // Validasi file baru jika ada.
      const validatedFileUrl =
        data.fileUrl !== undefined
          ? this.validateFileUrl(
              data.fileUrl,
              Boolean(data.isUploadedFile),
            )
          : undefined;

      // Periksa apakah data tugas dikirim.
      const hasAssignmentData =
        data.assignmentTitle !== undefined ||
        data.assignmentDescription !== undefined ||
        data.assignmentDeadline !== undefined;

      const normalizedAssignmentTitle =
        data.assignmentTitle?.trim();

      if (
        data.assignmentTitle !== undefined &&
        !normalizedAssignmentTitle
      ) {
        throw new BadRequestException(
          'Judul tugas wajib diisi',
        );
      }

      let parsedDeadline: Date | undefined;

      if (data.assignmentDeadline !== undefined) {
        parsedDeadline = new Date(data.assignmentDeadline);

        if (Number.isNaN(parsedDeadline.getTime())) {
          throw new BadRequestException(
            'Tanggal batas pengumpulan tidak valid',
          );
        }
      }

      // Tugas baru harus memiliki judul dan deadline.
      if (
        !existing.assignment &&
        hasAssignmentData &&
        (!normalizedAssignmentTitle || !parsedDeadline)
      ) {
        throw new BadRequestException(
          'Judul dan batas pengumpulan wajib diisi untuk membuat tugas',
        );
      }

      // Simpan seluruh perubahan dalam satu transaksi.
      const updated = await this.prisma.$transaction(async (tx) => {
        // Jika materi dipindahkan dan sudah memiliki tugas,
        // periksa apakah tugas tersebut sudah memiliki submission.
        if (
          targetClassId !== existing.classId &&
          existing.assignment
        ) {
          const assignmentState = await tx.assignment.findUnique({
            where: { id: existing.assignment.id },
            select: {
              _count: {
                select: {
                  submissions: true,
                },
              },
            },
          });

          if (
            assignmentState &&
            assignmentState._count.submissions > 0
          ) {
            throw new BadRequestException(
              'Materi tidak dapat dipindahkan kelas karena tugasnya sudah memiliki pengumpulan mahasiswa',
            );
          }
        }

        // Update materi.
        await tx.material.update({
          where: { id },
          data: {
            ...(data.title !== undefined
              ? { title: data.title.trim() }
              : {}),
            ...(data.classId !== undefined
              ? { classId: data.classId }
              : {}),
            ...(validatedFileUrl !== undefined
              ? { fileUrl: validatedFileUrl }
              : {}),
          },
        });

        if (existing.assignment) {
          // Materi sudah memiliki tugas: perbarui tugas yang sama.
          const assignmentUpdateData: Prisma.AssignmentUncheckedUpdateInput =
            {};

          if (data.assignmentTitle !== undefined) {
            assignmentUpdateData.title =
              normalizedAssignmentTitle!;
          }

          if (data.assignmentDescription !== undefined) {
            assignmentUpdateData.description =
              data.assignmentDescription.trim() || null;
          }

          if (parsedDeadline !== undefined) {
            assignmentUpdateData.deadline = parsedDeadline;
          }

          // Ikuti perubahan kelas materi apabila diperbolehkan.
          if (targetClassId !== existing.classId) {
            assignmentUpdateData.classId = targetClassId;
          }

          if (Object.keys(assignmentUpdateData).length > 0) {
            await tx.assignment.update({
              where: { id: existing.assignment.id },
              data: assignmentUpdateData,
            });
          }
        } else if (hasAssignmentData) {
          // Materi belum memiliki tugas: buat tugas baru.
          await tx.assignment.create({
            data: {
              classId: targetClassId,
              materialId: id,
              title: normalizedAssignmentTitle!,
              description:
                data.assignmentDescription?.trim() || null,
              deadline: parsedDeadline!,
            },
          });
        }

        return tx.material.findUniqueOrThrow({
          where: { id },
          include: materialInclude,
        });
      });

      // Hapus file lama setelah transaksi database berhasil.
      if (
        validatedFileUrl &&
        existing.fileUrl !== validatedFileUrl
      ) {
        this.removeLocalFileIfExists(existing.fileUrl);
      }

      return updated;
    } catch (error) {
      cleanupOnError();
      throw error;
    }
  }

  // ============================================================
  // DELETE MATERIAL
  // ============================================================

  async remove(id: number, actor: MaterialActor) {
    if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
      throw new ForbiddenException(
        'Hanya dosen pengampu atau admin yang berhak menghapus materi',
      );
    }

    const existing = await this.findMaterialOrThrow(id);

    if (
      actor.role === 'LECTURER' &&
      existing.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini yang berhak menghapus materi',
      );
    }

    await this.prisma.material.delete({
      where: { id },
    });

    this.removeLocalFileIfExists(existing.fileUrl);

    return { message: 'Materi berhasil dihapus' };
  }

  // ============================================================
  // FILE UTILITIES
  // ============================================================

  resolveLocalFilePath(fileUrl: string): string | null {
    if (!fileUrl.startsWith('/uploads/')) return null;

    const uploadRoot = this.getUploadRoot();

    const relativePath = fileUrl.slice('/uploads/'.length);

    if (!relativePath || relativePath.includes('\0')) {
      return null;
    }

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
        // Abaikan jika file sudah tidak ada di disk.
      }
    }
  }
}