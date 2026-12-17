import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

export type AssignmentActor = Pick<SafeUser, 'id' | 'role'>;

const assignmentBaseInclude = {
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
  material: {
    select: {
      id: true,
      title: true,
    },
  },
  _count: {
    select: {
      submissions: true,
    },
  },
} satisfies Prisma.AssignmentInclude;

@Injectable()
export class AssignmentsService {
  constructor(private readonly prisma: PrismaService) {}

  private getUploadRoot(): string {
    return path.resolve(
      process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
    );
  }

  private removeLocalFileIfExists(fileUrl: string) {
    if (!fileUrl.startsWith('/uploads/')) return;
    const relativePath = fileUrl.replace(/^\/uploads\/+/, '');
    if (!relativePath) return;

    const uploadRoot = this.getUploadRoot();
    const resolved = path.resolve(uploadRoot, relativePath);
    if (!resolved.startsWith(`${uploadRoot}${path.sep}`)) return;

    if (fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Abaikan jika file sudah terhapus di disk
      }
    }
  }

  private async assertCanReadClass(classId: number, actor: AssignmentActor) {
    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, lecturerId: true },
    });

    if (!targetClass) {
      throw new NotFoundException(`Kelas dengan ID ${classId} tidak ditemukan`);
    }

    if (actor.role === 'ADMIN') {
      return targetClass;
    }

    if (actor.role === 'LECTURER') {
      if (targetClass.lecturerId !== actor.id) {
        throw new ForbiddenException('Anda bukan dosen pengajar kelas ini');
      }
      return targetClass;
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
      throw new ForbiddenException('Anda tidak terdaftar di kelas ini');
    }

    return targetClass;
  }

  private async assertCanManageClass(classId: number, actor: AssignmentActor) {
    if (actor.role !== 'ADMIN' && actor.role !== 'LECTURER') {
      throw new ForbiddenException(
        'Hanya dosen atau admin yang dapat mengelola tugas',
      );
    }

    const targetClass = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, lecturerId: true },
    });

    if (!targetClass) {
      throw new NotFoundException(`Kelas dengan ID ${classId} tidak ditemukan`);
    }

    if (actor.role === 'LECTURER' && targetClass.lecturerId !== actor.id) {
      throw new ForbiddenException(
        'Hanya dosen pengampu kelas ini atau admin yang berhak mengelola tugas',
      );
    }

    return targetClass;
  }

  async findAll(actor: AssignmentActor, classId?: number) {
    if (classId !== undefined) {
      await this.assertCanReadClass(classId, actor);
    }

    let where: Prisma.AssignmentWhereInput | undefined;

    if (classId !== undefined) {
      where = { classId };
    } else if (actor.role === 'LECTURER') {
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

    if (actor.role === 'STUDENT') {
      const assignments = await this.prisma.assignment.findMany({
        where,
        include: {
          ...assignmentBaseInclude,
          submissions: {
            where: { studentId: actor.id },
            take: 1,
            select: {
              id: true,
              fileUrl: true,
              submittedAt: true,
              grade: {
                select: {
                  id: true,
                  score: true,
                  feedback: true,
                  gradedAt: true,
                },
              },
            },
          },
        },
        orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
      });

      return assignments.map(({ submissions, ...assignment }) => ({
        ...assignment,
        mySubmission: submissions[0] ?? null,
      }));
    }

    const assignments = await this.prisma.assignment.findMany({
      where,
      include: assignmentBaseInclude,
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    });

    return assignments.map((assignment) => ({
      ...assignment,
      mySubmission: null,
    }));
  }

  async findOne(id: number, actor: AssignmentActor) {
    const existing = await this.prisma.assignment.findUnique({
      where: { id },
      select: { id: true, classId: true },
    });

    if (!existing) {
      throw new NotFoundException(`Tugas dengan ID ${id} tidak ditemukan`);
    }

    await this.assertCanReadClass(existing.classId, actor);

    const assignment = await this.prisma.assignment.findUniqueOrThrow({
      where: { id },
      include: {
        ...assignmentBaseInclude,
        submissions: {
          where: actor.role === 'STUDENT' ? { studentId: actor.id } : undefined,
          orderBy: { submittedAt: 'desc' },
          include: {
            student: {
              select: {
                id: true,
                name: true,
                email: true,
                identityNumber: true,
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
          },
        },
      },
    });

    return {
      ...assignment,
      mySubmission:
        actor.role === 'STUDENT' ? (assignment.submissions[0] ?? null) : null,
    };
  }

  async create(dto: CreateAssignmentDto, actor: AssignmentActor) {
    await this.assertCanManageClass(dto.classId, actor);

    const deadline = new Date(dto.deadline);
    if (Number.isNaN(deadline.getTime())) {
      throw new BadRequestException('Tanggal batas pengumpulan tidak valid');
    }

    if (dto.materialId !== undefined) {
      const material = await this.prisma.material.findUnique({
        where: { id: dto.materialId },
        select: { id: true, classId: true, assignment: { select: { id: true } } },
      });

      if (!material) {
        throw new NotFoundException(
          `Materi dengan ID ${dto.materialId} tidak ditemukan`,
        );
      }

      if (material.classId !== dto.classId) {
        throw new BadRequestException(
          'Materi yang dipilih tidak berada di kelas yang sama',
        );
      }

      if (material.assignment) {
        throw new ConflictException(
          'Materi tersebut sudah terhubung dengan tugas lain',
        );
      }
    }

    return this.prisma.assignment.create({
      data: {
        classId: dto.classId,
        materialId: dto.materialId ?? null,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        deadline,
      },
      include: assignmentBaseInclude,
    });
  }

  async update(id: number, dto: UpdateAssignmentDto, actor: AssignmentActor) {
    const existing = await this.prisma.assignment.findUnique({
      where: { id },
      select: { id: true, classId: true },
    });

    if (!existing) {
      throw new NotFoundException(`Tugas dengan ID ${id} tidak ditemukan`);
    }

    await this.assertCanManageClass(existing.classId, actor);

    let deadline: Date | undefined;
    if (dto.deadline !== undefined) {
      deadline = new Date(dto.deadline);
      if (Number.isNaN(deadline.getTime())) {
        throw new BadRequestException('Tanggal batas pengumpulan tidak valid');
      }
    }

    return this.prisma.assignment.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() || null }
          : {}),
        ...(deadline !== undefined ? { deadline } : {}),
      },
      include: assignmentBaseInclude,
    });
  }

  async remove(id: number, actor: AssignmentActor) {
    const existing = await this.prisma.assignment.findUnique({
      where: { id },
      select: {
        id: true,
        classId: true,
        submissions: {
          select: { fileUrl: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Tugas dengan ID ${id} tidak ditemukan`);
    }

    await this.assertCanManageClass(existing.classId, actor);

    const deleted = await this.prisma.assignment.delete({
      where: { id },
    });

    for (const sub of existing.submissions) {
      this.removeLocalFileIfExists(sub.fileUrl);
    }

    return deleted;
  }
}
