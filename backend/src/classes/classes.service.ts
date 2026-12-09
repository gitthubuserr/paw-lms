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

@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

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
      throw new BadRequestException('Akun dosen pengampu sedang nonaktif');
    }

    if (user.role !== 'LECTURER' && user.role !== 'ADMIN') {
      throw new BadRequestException(
        'Pengajar kelas harus memiliki role LECTURER atau ADMIN',
      );
    }
  }

  async create(createClassDto: CreateClassDto, actor: SafeUser) {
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
        lecturer: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async findAll() {
    return this.prisma.class.findMany({
      include: {
        lecturer: { select: { id: true, name: true, email: true } },
        _count: {
          select: {
            enrollments: true,
            assignments: true,
            materials: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findLecturers() {
    return this.prisma.user.findMany({
      where: { role: { in: ['LECTURER', 'ADMIN'] }, isActive: true },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: number) {
    const kelas = await this.prisma.class.findUnique({
      where: { id },
      include: {
        lecturer: { select: { id: true, name: true, email: true } },
        enrollments: {
          include: {
            student: { select: { id: true, name: true, email: true } },
          },
        },
        materials: true,
        assignments: true,
      },
    });

    if (!kelas) {
      throw new NotFoundException(`Kelas dengan ID ${id} tidak ditemukan`);
    }

    return kelas;
  }

  async update(id: number, updateClassDto: UpdateClassDto, actor: SafeUser) {
    const existing = await this.findOne(id);

    if (actor.role === 'LECTURER' && existing.lecturerId !== actor.id) {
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
      await this.validateLecturer(updateClassDto.lecturerId);
    }

    return this.prisma.class.update({
      where: { id },
      data: {
        ...(updateClassDto.name !== undefined
          ? { name: updateClassDto.name.trim() }
          : {}),
        ...(updateClassDto.description !== undefined
          ? { description: updateClassDto.description.trim() || null }
          : {}),
        ...(updateClassDto.lecturerId !== undefined
          ? { lecturerId: updateClassDto.lecturerId }
          : {}),
      },
      include: {
        lecturer: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async remove(id: number, actor: SafeUser) {
    const existing = await this.findOne(id);

    if (actor.role === 'LECTURER' && existing.lecturerId !== actor.id) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini atau admin yang berhak menghapus kelas',
      );
    }

    return this.prisma.class.delete({
      where: { id },
    });
  }
}