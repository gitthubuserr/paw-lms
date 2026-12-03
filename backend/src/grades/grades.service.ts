import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGradeDto } from './dto/create-grade.dto';
import { QueryGradeDto } from './dto/query-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';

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

  private async validateGrader(gradedBy: number, classLecturerId: number) {
    const grader = await this.prisma.user.findUnique({
      where: { id: gradedBy },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!grader) {
      throw new NotFoundException(
        `User penilai dengan ID ${gradedBy} tidak ditemukan`,
      );
    }

    if (grader.role !== 'LECTURER' && grader.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Hanya LECTURER atau ADMIN yang berhak memberikan nilai',
      );
    }

    if (grader.role === 'LECTURER' && classLecturerId !== gradedBy) {
      throw new ForbiddenException(
        'Dosen hanya dapat menilai tugas pada kelas yang diampu',
      );
    }

    return grader;
  }

  async create(createGradeDto: CreateGradeDto) {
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

    await this.validateGrader(
      createGradeDto.gradedBy,
      submission.assignment.class.lecturerId,
    );

    const normalizedFeedback =
      createGradeDto.feedback !== undefined
        ? createGradeDto.feedback.trim() || null
        : null;

    return this.prisma.grade.create({
      data: {
        submissionId: createGradeDto.submissionId,
        score: createGradeDto.score,
        feedback: normalizedFeedback,
        gradedBy: createGradeDto.gradedBy,
      },
      include: gradeInclude,
    });
  }

  async findAll(query: QueryGradeDto) {
    const submissionWhere: Prisma.SubmissionWhereInput = {};

    if (query.assignmentId !== undefined) {
      submissionWhere.assignmentId = query.assignmentId;
    }

    if (query.studentId !== undefined) {
      submissionWhere.studentId = query.studentId;
    }

    if (query.classId !== undefined) {
      submissionWhere.assignment = { classId: query.classId };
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

  async findStudents() {
    return this.prisma.user.findMany({
      where: { role: 'STUDENT' },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async findByAssignment(assignmentId: number) {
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

  async findBySubmission(submissionId: number) {
    const grade = await this.prisma.grade.findUnique({
      where: { submissionId },
      include: gradeInclude,
    });

    if (!grade) {
      throw new NotFoundException(
        `Nilai untuk submission ID ${submissionId} tidak ditemukan`,
      );
    }

    return grade;
  }

  async findByStudent(studentId: number) {
    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!student) {
      throw new NotFoundException(
        `Mahasiswa dengan ID ${studentId} tidak ditemukan`,
      );
    }

    const grades = await this.prisma.grade.findMany({
      where: {
        submission: {
          studentId,
        },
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

  async findOne(id: number) {
    const grade = await this.prisma.grade.findUnique({
      where: { id },
      include: gradeInclude,
    });

    if (!grade) {
      throw new NotFoundException(`Nilai dengan ID ${id} tidak ditemukan`);
    }

    return grade;
  }

  async update(id: number, updateGradeDto: UpdateGradeDto) {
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

    const graderId = updateGradeDto.gradedBy ?? existing.gradedBy;
    await this.validateGrader(
      graderId,
      existing.submission.assignment.class.lecturerId,
    );

    const data: Prisma.GradeUncheckedUpdateInput = {
      gradedAt: new Date(),
    };

    if (updateGradeDto.score !== undefined) {
      data.score = updateGradeDto.score;
    }

    if (updateGradeDto.feedback !== undefined) {
      data.feedback = updateGradeDto.feedback.trim() || null;
    }

    if (updateGradeDto.gradedBy !== undefined) {
      data.gradedBy = updateGradeDto.gradedBy;
    }

    return this.prisma.grade.update({
      where: { id },
      data,
      include: gradeInclude,
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.grade.delete({
      where: { id },
    });
  }
}
