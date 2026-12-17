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
import { CreateGradeDto } from './dto/create-grade.dto';
import { QueryGradeDto } from './dto/query-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';

export type GradeActor = Pick<SafeUser, 'id' | 'role'>;

const gradeInclude = {
  grader: {
    select: { id: true, name: true, email: true, role: true },
  },
  submission: {
    include: {
      student: {
        select: { id: true, name: true, email: true },
      },
      assignment: {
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
      },
    },
  },
} satisfies Prisma.GradeInclude;

@Injectable()
export class GradesService {
  constructor(private readonly prisma: PrismaService) {}

  private assertCanGradeClass(actor: GradeActor, classLecturerId: number) {
    if (actor.role !== 'LECTURER' && actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Hanya LECTURER atau ADMIN yang berhak memberikan nilai',
      );
    }

    if (actor.role === 'LECTURER' && classLecturerId !== actor.id) {
      throw new ForbiddenException(
        'Dosen hanya dapat menilai tugas pada kelas yang diampu',
      );
    }
  }

  async create(createGradeDto: CreateGradeDto, actor: GradeActor) {
    const submission = await this.prisma.submission.findUnique({
      where: { id: createGradeDto.submissionId },
      include: {
        grade: true,
        assignment: {
          include: {
            class: true,
          },
        },
      },
    });

    if (!submission) {
      throw new NotFoundException(
        `Submission dengan ID ${createGradeDto.submissionId} tidak ditemukan`,
      );
    }

    if (submission.grade) {
      throw new ConflictException(
        `Submission dengan ID ${createGradeDto.submissionId} sudah memiliki nilai`,
      );
    }

    this.assertCanGradeClass(actor, submission.assignment.class.lecturerId);

    const normalizedFeedback =
      createGradeDto.feedback !== undefined
        ? createGradeDto.feedback.trim() || null
        : null;

    try {
      return await this.prisma.grade.create({
        data: {
          submissionId: createGradeDto.submissionId,
          score: createGradeDto.score,
          feedback: normalizedFeedback,
          gradedBy: actor.id,
        },
        include: gradeInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Submission dengan ID ${createGradeDto.submissionId} sudah memiliki nilai`,
        );
      }
      throw error;
    }
  }

  async findAll(query: QueryGradeDto, actor: GradeActor) {
    const submissionWhere: Prisma.SubmissionWhereInput = {};
    const assignmentWhere: Prisma.AssignmentWhereInput = {};

    if (query.assignmentId !== undefined) {
      submissionWhere.assignmentId = query.assignmentId;
    }

    if (query.classId !== undefined) {
      assignmentWhere.classId = query.classId;
    }

    if (actor.role === 'STUDENT') {
      submissionWhere.studentId = actor.id;
    } else if (query.studentId !== undefined) {
      submissionWhere.studentId = query.studentId;
    }

    if (actor.role === 'LECTURER') {
      assignmentWhere.class = { lecturerId: actor.id };
    }

    if (Object.keys(assignmentWhere).length > 0) {
      submissionWhere.assignment = assignmentWhere;
    }

    const where: Prisma.GradeWhereInput =
      Object.keys(submissionWhere).length > 0
        ? { submission: submissionWhere }
        : {};

    return this.prisma.grade.findMany({
      where,
      include: gradeInclude,
      orderBy: { gradedAt: 'desc' },
    });
  }

  async findStudents(actor: GradeActor) {
    return this.prisma.user.findMany({
      where: {
        role: 'STUDENT',
        isActive: true,
        ...(actor.role === 'LECTURER'
          ? {
              enrollments: {
                some: {
                  class: {
                    lecturerId: actor.id,
                  },
                },
              },
            }
          : {}),
      },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async findByAssignment(assignmentId: number, actor: GradeActor) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            description: true,
            lecturerId: true,
            lecturer: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        submissions: {
          include: {
            student: {
              select: { id: true, name: true, email: true },
            },
            grade: {
              include: {
                grader: {
                  select: { id: true, name: true, email: true, role: true },
                },
              },
            },
          },
          orderBy: { submittedAt: 'asc' },
        },
      },
    });

    if (!assignment) {
      throw new NotFoundException(
        `Tugas dengan ID ${assignmentId} tidak ditemukan`,
      );
    }

    this.assertCanGradeClass(actor, assignment.class.lecturerId);

    const totalSubmissions = assignment.submissions.length;
    const scores = assignment.submissions
      .filter((item) => item.grade !== null)
      .map((item) => item.grade!.score);
    const gradedCount = scores.length;
    const ungradedCount = totalSubmissions - gradedCount;

    const averageScore =
      gradedCount > 0
        ? Number(
            (scores.reduce((sum, score) => sum + score, 0) / gradedCount).toFixed(
              2,
            ),
          )
        : null;
    const highestScore = gradedCount > 0 ? Math.max(...scores) : null;
    const lowestScore = gradedCount > 0 ? Math.min(...scores) : null;

    const { submissions, ...assignmentDetail } = assignment;

    return {
      assignment: assignmentDetail,
      summary: {
        totalSubmissions,
        gradedCount,
        ungradedCount,
        averageScore,
        highestScore,
        lowestScore,
      },
      submissions,
    };
  }

  async findBySubmission(submissionId: number, actor: GradeActor) {
    const grade = await this.prisma.grade.findUnique({
      where: { submissionId },
      include: gradeInclude,
    });

    if (!grade) {
      throw new NotFoundException(
        `Nilai untuk submission ID ${submissionId} tidak ditemukan`,
      );
    }

    if (actor.role === 'STUDENT' && grade.submission.student.id !== actor.id) {
      throw new ForbiddenException(
        'Mahasiswa hanya dapat melihat nilai miliknya sendiri',
      );
    }

    if (
      actor.role === 'LECTURER' &&
      grade.submission.assignment.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Dosen hanya dapat melihat nilai pada kelas yang diampu',
      );
    }

    return grade;
  }

  async findByStudent(studentId: number, actor: GradeActor) {
    if (actor.role === 'STUDENT' && actor.id !== studentId) {
      throw new ForbiddenException(
        'Mahasiswa hanya dapat melihat nilai miliknya sendiri',
      );
    }

    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!student) {
      throw new NotFoundException(
        `Mahasiswa dengan ID ${studentId} tidak ditemukan`,
      );
    }

    if (student.role !== 'STUDENT') {
      throw new BadRequestException('User tersebut bukan mahasiswa');
    }

    const submissionFilter: Prisma.SubmissionWhereInput = {
      studentId,
      ...(actor.role === 'LECTURER'
        ? { assignment: { class: { lecturerId: actor.id } } }
        : {}),
    };

    const grades = await this.prisma.grade.findMany({
      where: {
        submission: submissionFilter,
      },
      include: gradeInclude,
      orderBy: { gradedAt: 'desc' },
    });

    const totalGraded = grades.length;
    const averageScore =
      totalGraded > 0
        ? Number(
            (
              grades.reduce((sum, grade) => sum + grade.score, 0) / totalGraded
            ).toFixed(2),
          )
        : null;

    return {
      student,
      summary: {
        totalGraded,
        averageScore,
      },
      grades,
    };
  }

  async findOne(id: number, actor: GradeActor) {
    const grade = await this.prisma.grade.findUnique({
      where: { id },
      include: gradeInclude,
    });

    if (!grade) {
      throw new NotFoundException(`Nilai dengan ID ${id} tidak ditemukan`);
    }

    if (actor.role === 'STUDENT' && grade.submission.student.id !== actor.id) {
      throw new ForbiddenException(
        'Mahasiswa hanya dapat melihat nilai miliknya sendiri',
      );
    }

    if (
      actor.role === 'LECTURER' &&
      grade.submission.assignment.class.lecturerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Dosen hanya dapat melihat nilai pada kelas yang diampu',
      );
    }

    return grade;
  }

  async update(id: number, updateGradeDto: UpdateGradeDto, actor: GradeActor) {
    const existing = await this.prisma.grade.findUnique({
      where: { id },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Nilai dengan ID ${id} tidak ditemukan`);
    }

    this.assertCanGradeClass(
      actor,
      existing.submission.assignment.class.lecturerId,
    );

    const data: Prisma.GradeUncheckedUpdateInput = {
      gradedAt: new Date(),
      gradedBy: actor.id,
    };

    if (updateGradeDto.score !== undefined) {
      data.score = updateGradeDto.score;
    }

    if (updateGradeDto.feedback !== undefined) {
      data.feedback = updateGradeDto.feedback.trim() || null;
    }

    return this.prisma.grade.update({
      where: { id },
      data,
      include: gradeInclude,
    });
  }

  async remove(id: number, actor: GradeActor) {
    const existing = await this.prisma.grade.findUnique({
      where: { id },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Nilai dengan ID ${id} tidak ditemukan`);
    }

    this.assertCanGradeClass(
      actor,
      existing.submission.assignment.class.lecturerId,
    );

    return this.prisma.grade.delete({
      where: { id },
    });
  }
}
