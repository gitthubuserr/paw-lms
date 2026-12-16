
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
  // MEMBUAT KELAS
  // =====================================

  async create(
    createClassDto: CreateClassDto,
    actor: ClassActor,
  ) {
    const lecturerId =
      actor.role === 'LECTURER'
        ? actor.id
        : (createClassDto.lecturerId ?? actor.id);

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
  // MENGAMBIL SELURUH KELAS
  // =====================================

  async findAll() {
    return this.prisma.class.findMany({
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

  // Mengambil mahasiswa yang terdaftar dalam kelas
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

  // Mendaftarkan beberapa mahasiswa sekaligus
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

    // Menghilangkan ID duplikat
    const uniqueIds = [...new Set(studentIds)];

    // Validasi mahasiswa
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

    // Menyimpan pendaftaran
    await this.prisma.enrollment.createMany({
      data: uniqueIds.map((studentId) => ({
        classId,
        studentId,
      })),
      skipDuplicates: true,
    });

    return this.getEnrollments(classId);
  }

  // Mengeluarkan mahasiswa dari kelas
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
  // MENGUBAH KELAS
  // =====================================

  async update(
    id: number,
    updateClassDto: UpdateClassDto,
    actor: ClassActor,
  ) {
    const existing = await this.findClassOrThrow(id);

    if (
      actor.role === 'LECTURER' &&
      existing.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini atau admin yang berhak mengubah kelas',
      );
    }

    if (
      actor.role === 'LECTURER' &&
      updateClassDto.lecturerId !== undefined &&
      updateClassDto.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Dosen tidak dapat memindahkan kepemilikan kelas ke dosen lain',
      );
    }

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
  // MENGHAPUS KELAS
  // =====================================

  async remove(
    id: number,
    actor: ClassActor,
  ) {
    const existing = await this.findClassOrThrow(id);

    if (
      actor.role === 'LECTURER' &&
      existing.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini atau admin yang berhak menghapus kelas',
      );
    }

    return this.prisma.class.delete({
      where: { id },
    });
  }
}
