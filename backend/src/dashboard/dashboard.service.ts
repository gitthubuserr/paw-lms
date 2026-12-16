import { Injectable } from '@nestjs/common';
import type { SafeUser } from '../common';
import { PrismaService } from '../prisma/prisma.service';

export type DashboardActor = Pick<SafeUser, 'id' | 'role'>;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getLecturerDashboard(actor: DashboardActor) {
    const [
      totalClasses,
      uniqueStudents,
      totalMaterials,
      pendingGradingCount,
      totalSubmissionsCount,
      classes,
      pendingSubmissions,
      recentMaterials,
    ] = await Promise.all([
      this.prisma.class.count({
        where: { lecturerId: actor.id },
      }),
      this.prisma.enrollment.findMany({
        where: { class: { lecturerId: actor.id } },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
      this.prisma.material.count({
        where: { class: { lecturerId: actor.id } },
      }),
      this.prisma.submission.count({
        where: {
          grade: null,
          assignment: { class: { lecturerId: actor.id } },
        },
      }),
      this.prisma.submission.count({
        where: {
          assignment: { class: { lecturerId: actor.id } },
        },
      }),
      this.prisma.class.findMany({
        where: { lecturerId: actor.id },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          name: true,
          description: true,
          updatedAt: true,
          _count: {
            select: {
              enrollments: true,
              materials: true,
              assignments: true,
            },
          },
        },
      }),
      this.prisma.submission.findMany({
        where: {
          grade: null,
          assignment: { class: { lecturerId: actor.id } },
        },
        orderBy: { submittedAt: 'asc' },
        take: 5,
        select: {
          id: true,
          submittedAt: true,
          student: {
            select: { id: true, name: true, email: true },
          },
          assignment: {
            select: {
              id: true,
              title: true,
              deadline: true,
              class: {
                select: { id: true, name: true },
              },
            },
          },
        },
      }),
      this.prisma.material.findMany({
        where: { class: { lecturerId: actor.id } },
        orderBy: { uploadedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          title: true,
          fileUrl: true,
          uploadedAt: true,
          class: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    const gradedSubmissionsCount = Math.max(
      0,
      totalSubmissionsCount - pendingGradingCount,
    );

    return {
      stats: {
        totalClasses,
        totalStudents: uniqueStudents.length,
        totalMaterials,
        pendingGradingCount,
        totalSubmissionsCount,
        gradedSubmissionsCount,
      },
      classes,
      pendingSubmissions,
      recentMaterials,
    };
  }

  async getStudentDashboard(actor: DashboardActor) {
    const now = new Date();
    const enrolledClassFilter = {
      enrollments: { some: { studentId: actor.id } },
    };

    const [
      enrolledClassesCount,
      pendingAssignmentsCount,
      gradeAggregate,
      enrollments,
      upcomingAssignmentsRaw,
      recentGrades,
      recentMaterials,
    ] = await Promise.all([
      this.prisma.enrollment.count({
        where: { studentId: actor.id },
      }),
      this.prisma.assignment.count({
        where: {
          deadline: { gte: now },
          class: enrolledClassFilter,
          submissions: { none: { studentId: actor.id } },
        },
      }),
      this.prisma.grade.aggregate({
        where: { submission: { studentId: actor.id } },
        _count: { _all: true },
        _avg: { score: true },
      }),
      this.prisma.enrollment.findMany({
        where: { studentId: actor.id },
        orderBy: { enrolledAt: 'desc' },
        take: 6,
        select: {
          class: {
            select: {
              id: true,
              name: true,
              description: true,
              lecturer: {
                select: { id: true, name: true },
              },
              _count: {
                select: {
                  materials: true,
                  assignments: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.assignment.findMany({
        where: {
          deadline: { gte: now },
          class: enrolledClassFilter,
        },
        orderBy: { deadline: 'asc' },
        take: 5,
        select: {
          id: true,
          title: true,
          deadline: true,
          class: {
            select: { id: true, name: true },
          },
          submissions: {
            where: { studentId: actor.id },
            take: 1,
            select: {
              submittedAt: true,
              grade: {
                select: { score: true },
              },
            },
          },
        },
      }),
      this.prisma.grade.findMany({
        where: { submission: { studentId: actor.id } },
        orderBy: { gradedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          score: true,
          feedback: true,
          gradedAt: true,
          grader: {
            select: { id: true, name: true },
          },
          submission: {
            select: {
              assignment: {
                select: {
                  id: true,
                  title: true,
                  class: {
                    select: { id: true, name: true },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.material.findMany({
        where: {
          class: enrolledClassFilter,
        },
        orderBy: { uploadedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          title: true,
          fileUrl: true,
          uploadedAt: true,
          class: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    const averageScore =
      gradeAggregate._avg.score !== null
        ? Number(gradeAggregate._avg.score.toFixed(2))
        : null;

    const classes = enrollments.map((item) => item.class);

    const upcomingAssignments = upcomingAssignmentsRaw.map((assignment) => {
      const submission = assignment.submissions[0];
      return {
        id: assignment.id,
        title: assignment.title,
        deadline: assignment.deadline,
        class: assignment.class,
        submitted: Boolean(submission),
        submittedAt: submission ? submission.submittedAt : null,
        score: submission?.grade ? submission.grade.score : null,
      };
    });

    return {
      stats: {
        enrolledClassesCount,
        pendingAssignmentsCount,
        gradedCount: gradeAggregate._count._all,
        averageScore,
      },
      classes,
      upcomingAssignments,
      recentGrades,
      recentMaterials,
    };
  }
}
