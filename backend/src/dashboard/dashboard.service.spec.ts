import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardActor, DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;

  const lecturerActor: DashboardActor = { id: 2, role: 'LECTURER' };
  const studentActor: DashboardActor = { id: 4, role: 'STUDENT' };

  const prisma = {
    class: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    enrollment: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    material: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    submission: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    assignment: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    grade: {
      aggregate: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(DashboardService);
  });

  describe('getLecturerDashboard', () => {
    it('meng-scope semua query ke lecturerId dan menghitung totalStudents unik serta pendingGradingCount dengan akurat', async () => {
      const sampleClasses = [
        {
          id: 10,
          name: 'Pemrograman Aplikasi Web',
          description: 'Kelas PAW',
          updatedAt: new Date('2026-12-08T10:00:00Z'),
          _count: { enrollments: 2, materials: 3, assignments: 1 },
        },
      ];
      const samplePending = [
        {
          id: 101,
          submittedAt: new Date('2026-12-07T08:00:00Z'),
          student: { id: 4, name: 'Mhs 1', email: 'mhs1@lms.test' },
          assignment: {
            id: 20,
            title: 'Tugas 1',
            deadline: new Date('2026-12-12T23:59:00Z'),
            class: { id: 10, name: 'Pemrograman Aplikasi Web' },
          },
        },
      ];
      const sampleMaterials = [
        {
          id: 30,
          title: 'Slide Pertemuan 1',
          fileUrl: '/uploads/materials/slide1.pdf',
          uploadedAt: new Date('2026-12-09T09:00:00Z'),
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
        },
      ];

      prisma.class.count.mockResolvedValue(2);
      prisma.enrollment.findMany.mockResolvedValue([
        { studentId: 4 },
        { studentId: 5 },
        { studentId: 6 },
      ]);
      prisma.material.count.mockResolvedValue(7);
      prisma.submission.count
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(10);
      prisma.class.findMany.mockResolvedValue(sampleClasses);
      prisma.submission.findMany.mockResolvedValue(samplePending);
      prisma.material.findMany.mockResolvedValue(sampleMaterials);

      const result = await service.getLecturerDashboard(lecturerActor);

      expect(result).toEqual({
        stats: {
          totalClasses: 2,
          totalStudents: 3,
          totalMaterials: 7,
          pendingGradingCount: 4,
          totalSubmissionsCount: 10,
          gradedSubmissionsCount: 6,
        },
        classes: sampleClasses,
        pendingSubmissions: samplePending,
        recentMaterials: sampleMaterials,
      });

      expect(prisma.class.count).toHaveBeenCalledWith({
        where: { lecturerId: lecturerActor.id },
      });
      expect(prisma.enrollment.findMany).toHaveBeenCalledWith({
        where: { class: { lecturerId: lecturerActor.id } },
        distinct: ['studentId'],
        select: { studentId: true },
      });
      expect(prisma.material.count).toHaveBeenCalledWith({
        where: { class: { lecturerId: lecturerActor.id } },
      });
      expect(prisma.submission.count).toHaveBeenCalledWith({
        where: {
          grade: null,
          assignment: { class: { lecturerId: lecturerActor.id } },
        },
      });
      expect(prisma.submission.count).toHaveBeenCalledWith({
        where: {
          assignment: { class: { lecturerId: lecturerActor.id } },
        },
      });
      expect(prisma.class.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { lecturerId: lecturerActor.id },
          orderBy: { updatedAt: 'desc' },
          take: 6,
        }),
      );
      expect(prisma.submission.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            grade: null,
            assignment: { class: { lecturerId: lecturerActor.id } },
          },
          orderBy: { submittedAt: 'asc' },
          take: 5,
        }),
      );
      expect(prisma.material.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { class: { lecturerId: lecturerActor.id } },
          orderBy: { uploadedAt: 'desc' },
          take: 5,
        }),
      );
    });
  });

  describe('getStudentDashboard', () => {
    it('meng-scope query ke kelas yang diikuti dan studentId, membulatkan averageScore, serta memetakan status submitted pada upcomingAssignments', async () => {
      const submittedAt = new Date('2026-12-08T12:00:00Z');
      const deadline1 = new Date('2026-12-12T23:59:00Z');
      const deadline2 = new Date('2026-12-15T23:59:00Z');

      prisma.enrollment.count.mockResolvedValue(2);
      prisma.assignment.count.mockResolvedValue(1);
      prisma.grade.aggregate.mockResolvedValue({
        _count: { _all: 3 },
        _avg: { score: 86.6666667 },
      });
      prisma.enrollment.findMany.mockResolvedValue([
        {
          class: {
            id: 10,
            name: 'Pemrograman Aplikasi Web',
            description: 'Kelas PAW',
            lecturer: { id: 2, name: 'Dosen PAW' },
            _count: { materials: 4, assignments: 2 },
          },
        },
      ]);
      prisma.assignment.findMany.mockResolvedValue([
        {
          id: 21,
          title: 'Tugas 1',
          deadline: deadline1,
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
          submissions: [{ submittedAt, grade: { score: 90 } }],
        },
        {
          id: 22,
          title: 'Tugas 2',
          deadline: deadline2,
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
          submissions: [],
        },
      ]);
      const sampleGrades = [
        {
          id: 50,
          score: 90,
          feedback: 'Sangat baik',
          gradedAt: new Date('2026-12-09T08:00:00Z'),
          grader: { id: 2, name: 'Dosen PAW' },
          submission: {
            assignment: {
              id: 21,
              title: 'Tugas 1',
              class: { id: 10, name: 'Pemrograman Aplikasi Web' },
            },
          },
        },
      ];
      const sampleMaterials = [
        {
          id: 30,
          title: 'Modul 1',
          fileUrl: '/uploads/materials/modul1.pdf',
          uploadedAt: new Date('2026-12-09T09:00:00Z'),
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
        },
      ];
      prisma.grade.findMany.mockResolvedValue(sampleGrades);
      prisma.material.findMany.mockResolvedValue(sampleMaterials);

      const result = await service.getStudentDashboard(studentActor);

      expect(result.stats).toEqual({
        enrolledClassesCount: 2,
        pendingAssignmentsCount: 1,
        gradedCount: 3,
        averageScore: 86.67,
      });
      expect(result.classes).toHaveLength(1);
      expect(result.classes[0].id).toBe(10);
      expect(result.upcomingAssignments).toEqual([
        {
          id: 21,
          title: 'Tugas 1',
          deadline: deadline1,
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
          submitted: true,
          submittedAt,
          score: 90,
        },
        {
          id: 22,
          title: 'Tugas 2',
          deadline: deadline2,
          class: { id: 10, name: 'Pemrograman Aplikasi Web' },
          submitted: false,
          submittedAt: null,
          score: null,
        },
      ]);
      expect(result.recentGrades).toEqual(sampleGrades);
      expect(result.recentMaterials).toEqual(sampleMaterials);

      const enrolledFilter = { enrollments: { some: { studentId: studentActor.id } } };
      expect(prisma.enrollment.count).toHaveBeenCalledWith({
        where: { studentId: studentActor.id },
      });
      expect(prisma.assignment.count).toHaveBeenCalledWith({
        where: {
          deadline: { gte: expect.any(Date) },
          class: enrolledFilter,
          submissions: { none: { studentId: studentActor.id } },
        },
      });
      expect(prisma.grade.aggregate).toHaveBeenCalledWith({
        where: { submission: { studentId: studentActor.id } },
        _count: { _all: true },
        _avg: { score: true },
      });
      expect(prisma.material.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { class: enrolledFilter },
          orderBy: { uploadedAt: 'desc' },
          take: 5,
        }),
      );
    });

    it('mengembalikan averageScore null jika mahasiswa belum memiliki nilai', async () => {
      prisma.enrollment.count.mockResolvedValue(0);
      prisma.assignment.count.mockResolvedValue(0);
      prisma.grade.aggregate.mockResolvedValue({
        _count: { _all: 0 },
        _avg: { score: null },
      });
      prisma.enrollment.findMany.mockResolvedValue([]);
      prisma.assignment.findMany.mockResolvedValue([]);
      prisma.grade.findMany.mockResolvedValue([]);
      prisma.material.findMany.mockResolvedValue([]);

      const result = await service.getStudentDashboard(studentActor);

      expect(result.stats).toEqual({
        enrolledClassesCount: 0,
        pendingAssignmentsCount: 0,
        gradedCount: 0,
        averageScore: null,
      });
      expect(result.classes).toEqual([]);
      expect(result.upcomingAssignments).toEqual([]);
      expect(result.recentGrades).toEqual([]);
      expect(result.recentMaterials).toEqual([]);
    });
  });
});
