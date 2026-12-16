
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import type { SafeUser } from '../common/user';
import { PrismaService } from '../prisma/prisma.service';

import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';

export type ClassActor = Pick<SafeUser, 'id' | 'role'>;

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // =====================================
  // VALIDASI ADMIN
  // =====================================

  private ensureAdmin(actor: ClassActor) {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Hanya admin yang boleh mengelola mata kuliah',
      );
    }
  }

  // =====================================
  // VALIDASI KELAS
  // =====================================

  private async findClassOrThrow(id: number) {
    const kelas = await this.prisma.class.findUnique({
      where: { id },
      select: {
        id: true,
        lecturerId: true,
      },
    });

    if (!kelas) {
      throw new NotFoundException(
        `Kelas dengan ID ${id} tidak ditemukan`,
      );
    }

    return kelas;
  }

  // =====================================
  // VALIDASI DOSEN
  // =====================================

  private async validateLecturer(lecturerId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: lecturerId },
    });

    if (!user) {
      throw new NotFoundException(
        `User dengan ID ${lecturerId} tidak ditemukan`,
      );
    }

    if (!user.isActive) {
      throw new BadRequestException(
        'Akun dosen pengampu sedang nonaktif',
      );
    }

    if (
      user.role !== 'LECTURER' &&
      user.role !== 'ADMIN'
    ) {
      throw new BadRequestException(
        'Pengajar kelas harus memiliki role LECTURER atau ADMIN',
      );
    }
  }

  // =====================================
  // MEMBUAT KELAS - ADMIN SAJA
  // =====================================

  async create(
    createClassDto: CreateClassDto,
    actor: ClassActor,
  ) {
    this.ensureAdmin(actor);

    const lecturerId =
      createClassDto.lecturerId ?? actor.id;

    await this.validateLecturer(lecturerId);

    const normalizedDescription =
      createClassDto.description !== undefined
        ? createClassDto.description.trim() || null
        : null;

    return this.prisma.class.create({
      data: {
        name: createClassDto.name.trim(),
        description: normalizedDescription,
        lecturerId,
      },
      include: {
        lecturer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  // =====================================
  // MENGAMBIL DAFTAR KELAS
  // =====================================

  async findAll(actor: ClassActor) {
    return this.prisma.class.findMany({
      where:
        actor.role === 'LECTURER'
          ? {
              lecturerId: actor.id,
            }
          : undefined,

      include: {
        lecturer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        _count: {
          select: {
            enrollments: true,
            assignments: true,
            materials: true,
          },
        },
      },

      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // =====================================
  // MENGAMBIL DAFTAR DOSEN
  // =====================================

  async findLecturers() {
    return this.prisma.user.findMany({
      where: {
        role: {
          in: ['LECTURER', 'ADMIN'],
        },
        isActive: true,
      },

      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },

      orderBy: {
        name: 'asc',
      },
    });
  }

  // =====================================
  // MENGELOLA PENDAFTARAN MAHASISWA
  // =====================================

  async getEnrollments(classId: number) {
    await this.findClassOrThrow(classId);

    return this.prisma.enrollment.findMany({
      where: {
        classId,
      },

      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            identityNumber: true,
          },
        },
      },

      orderBy: {
        enrolledAt: 'desc',
      },
    });
  }

  async enrollStudents(
    classId: number,
    studentIds: number[],
  ) {
    await this.findClassOrThrow(classId);

    if (
      !Array.isArray(studentIds) ||
      studentIds.length === 0 ||
      !studentIds.every(
        (id) =>
          Number.isInteger(id) &&
          id > 0,
      )
    ) {
      throw new BadRequestException(
        'Pilih minimal satu mahasiswa yang valid',
      );
    }

    const uniqueIds = [...new Set(studentIds)];

    const students = await this.prisma.user.findMany({
      where: {
        id: {
          in: uniqueIds,
        },
        role: 'STUDENT',
        isActive: true,
      },

      select: {
        id: true,
      },
    });

    if (students.length !== uniqueIds.length) {
      throw new BadRequestException(
        'Terdapat mahasiswa yang tidak ditemukan, nonaktif, atau bukan mahasiswa',
      );
    }

    await this.prisma.enrollment.createMany({
      data: uniqueIds.map((studentId) => ({
        classId,
        studentId,
      })),
      skipDuplicates: true,
    });

    return this.getEnrollments(classId);
  }

  async removeStudent(
    classId: number,
    studentId: number,
  ) {
    await this.findClassOrThrow(classId);

    const enrollment =
      await this.prisma.enrollment.findUnique({
        where: {
          classId_studentId: {
            classId,
            studentId,
          },
        },
      });

    if (!enrollment) {
      throw new NotFoundException(
        'Mahasiswa tidak terdaftar dalam kelas ini',
      );
    }

    await this.prisma.enrollment.delete({
      where: {
        classId_studentId: {
          classId,
          studentId,
        },
      },
    });

    return {
      message:
        'Mahasiswa berhasil dikeluarkan dari kelas',
    };
  }

  // =====================================
  // DETAIL KELAS
  // =====================================

  async findOne(
    id: number,
    actor: ClassActor,
  ) {
    const kelas = await this.prisma.class.findUnique({
      where: { id },

      include: {
        lecturer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        enrollments: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },

        materials: true,
        assignments: true,
      },
    });

    if (!kelas) {
      throw new NotFoundException(
        `Kelas dengan ID ${id} tidak ditemukan`,
      );
    }

    if (
      actor.role === 'LECTURER' &&
      kelas.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Anda bukan dosen pengajar kelas ini',
      );
    }

    if (actor.role === 'STUDENT') {
      const enrolled =
        await this.prisma.enrollment.findUnique({
          where: {
            classId_studentId: {
              classId: id,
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

    return kelas;
  }

  // =====================================
  // MENGUBAH KELAS - ADMIN SAJA
  // =====================================

  async update(
    id: number,
    updateClassDto: UpdateClassDto,
    actor: ClassActor,
  ) {
    // Pemeriksaan role dilakukan sebelum perubahan database
    this.ensureAdmin(actor);

    await this.findClassOrThrow(id);

    if (updateClassDto.lecturerId !== undefined) {
      await this.validateLecturer(
        updateClassDto.lecturerId,
      );
    }

    return this.prisma.class.update({
      where: { id },

      data: {
        ...(updateClassDto.name !== undefined
          ? {
              name: updateClassDto.name.trim(),
            }
          : {}),

        ...(updateClassDto.description !== undefined
          ? {
              description:
                updateClassDto.description.trim() || null,
            }
          : {}),

        ...(updateClassDto.lecturerId !== undefined
          ? {
              lecturerId: updateClassDto.lecturerId,
            }
          : {}),
      },

      include: {
        lecturer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  // =====================================
  // MENGHAPUS KELAS - ADMIN SAJA
  // =====================================

  async remove(
    id: number,
    actor: ClassActor,
  ) {
    // Pemeriksaan role dilakukan sebelum penghapusan database
    this.ensureAdmin(actor);

    await this.findClassOrThrow(id);

    return this.prisma.class.delete({
      where: { id },
    });
  }
}
