import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';

export type EnrollmentActor = Pick<SafeUser, 'id' | 'role'>;

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. Tambah mahasiswa ke kelas (Hanya Dosen pengajar kelas tersebut atau Admin)
  async addParticipant(dto: CreateEnrollmentDto, currentUser: EnrollmentActor) {
    const classId = Number(dto.classId);
    if (!classId || (!dto.studentId && !dto.studentEmail)) {
      throw new BadRequestException('classId dan studentId (atau studentEmail) wajib diisi');
    }

    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
    });
    if (!targetClass) {
      throw new NotFoundException('Kelas tidak ditemukan');
    }

    // Validasi hak akses: Dosen hanya boleh mengelola kelas yang dia ajar
    if (currentUser.role !== 'ADMIN' && targetClass.lecturerId !== currentUser.id) {
      throw new ForbiddenException('Anda tidak memiliki akses mengelola peserta di kelas ini');
    }

    // Cari data mahasiswa berdasarkan ID atau Email
    const student = await this.prisma.user.findFirst({
      where: dto.studentId
        ? { id: Number(dto.studentId) }
        : { email: dto.studentEmail?.trim().toLowerCase() },
    });

    if (!student) {
      throw new NotFoundException('Mahasiswa tidak ditemukan');
    }
    if (student.role !== 'STUDENT') {
      throw new BadRequestException('User yang ditambahkan harus memiliki role STUDENT');
    }
    if (!student.isActive) {
      throw new BadRequestException('Akun mahasiswa sedang nonaktif');
    }

    // Cek apakah sudah terdaftar
    const existing = await this.prisma.enrollment.findUnique({
      where: {
        classId_studentId: {
          classId,
          studentId: student.id,
        },
      },
    });
    if (existing) {
      throw new ConflictException('Mahasiswa sudah terdaftar di kelas ini');
    }

    try {
      return await this.prisma.enrollment.create({
        data: {
          classId,
          studentId: student.id,
        },
        include: {
          student: { select: { id: true, name: true, email: true, role: true } },
          class: { select: { id: true, name: true } },
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Mahasiswa sudah terdaftar di kelas ini');
      }
      throw error;
    }
  }

  // 2. Hapus mahasiswa dari kelas (Hanya Dosen pengajar kelas tersebut atau Admin)
  async removeParticipant(classId: number, studentId: number, currentUser: EnrollmentActor) {
    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
    });
    if (!targetClass) {
      throw new NotFoundException('Kelas tidak ditemukan');
    }

    if (currentUser.role !== 'ADMIN' && targetClass.lecturerId !== currentUser.id) {
      throw new ForbiddenException('Anda tidak memiliki akses menghapus peserta di kelas ini');
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: {
        classId_studentId: { classId, studentId },
      },
    });
    if (!enrollment) {
      throw new NotFoundException('Mahasiswa tidak terdaftar di kelas ini');
    }

    await this.prisma.enrollment.delete({
      where: { id: enrollment.id },
    });

    return { message: 'Mahasiswa berhasil dihapus dari kelas' };
  }

  // 3. Lihat daftar peserta dalam satu kelas
  async getClassParticipants(classId: number, currentUser: EnrollmentActor) {
    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
      include: {
        lecturer: { select: { id: true, name: true, email: true } },
      },
    });
    if (!targetClass) {
      throw new NotFoundException('Kelas tidak ditemukan');
    }

    // Validasi akses:
    // - Dosen hanya bisa melihat peserta kelas yang dia ajar
    // - Mahasiswa hanya bisa melihat peserta di kelas yang dia ikuti
    if (currentUser.role === 'LECTURER' && targetClass.lecturerId !== currentUser.id) {
      throw new ForbiddenException('Anda bukan dosen pengajar kelas ini');
    }

    if (currentUser.role === 'STUDENT') {
      const isEnrolled = await this.prisma.enrollment.findUnique({
        where: {
          classId_studentId: { classId, studentId: currentUser.id },
        },
      });
      if (!isEnrolled) {
        throw new ForbiddenException('Anda tidak terdaftar di kelas ini');
      }
    }

    const participants = await this.prisma.enrollment.findMany({
      where: { classId },
      orderBy: { enrolledAt: 'asc' },
      include: {
        student: {
          select: { id: true, name: true, email: true, identityNumber: true },
        },
      },
    });

    return {
      class: targetClass,
      totalParticipants: participants.length,
      participants,
    };
  }

  // 4. Lihat daftar kelas yang diikuti mahasiswa yang sedang login
  async getMyClasses(currentUser: EnrollmentActor) {
    if (currentUser.role !== 'STUDENT') {
      throw new ForbiddenException('Endpoint ini khusus untuk mahasiswa');
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId: currentUser.id },
      orderBy: { enrolledAt: 'desc' },
      include: {
        class: {
          include: {
            lecturer: { select: { id: true, name: true, email: true } },
            _count: { select: { enrollments: true } },
          },
        },
      },
    });

    return enrollments;
  }

  // Helper: Ambil daftar semua user ber-role STUDENT aktif yang belum masuk kelas
  async getAvailableStudents(classId: number, currentUser: EnrollmentActor) {
    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
    });
    if (!targetClass) {
      throw new NotFoundException('Kelas tidak ditemukan');
    }

    if (currentUser.role !== 'ADMIN' && targetClass.lecturerId !== currentUser.id) {
      throw new ForbiddenException('Anda tidak memiliki akses mengelola peserta di kelas ini');
    }

    const enrolled = await this.prisma.enrollment.findMany({
      where: { classId },
      select: { studentId: true },
    });
    const enrolledIds = enrolled.map((e: { studentId: number }) => e.studentId);

    return this.prisma.user.findMany({
      where: {
        role: 'STUDENT',
        isActive: true,
        id: { notIn: enrolledIds },
      },
      select: { id: true, name: true, email: true, identityNumber: true },
      orderBy: { name: 'asc' },
    });
  }
}