import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { AssignmentActor, AssignmentsService } from './assignments.service';

describe('AssignmentsService', () => {
  let service: AssignmentsService;

  const adminActor: AssignmentActor = { id: 1, role: 'ADMIN' };
  const lecturerActor: AssignmentActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: AssignmentActor = { id: 3, role: 'LECTURER' };
  const studentActor: AssignmentActor = { id: 4, role: 'STUDENT' };

  const sampleAssignment = {
    id: 20,
    classId: 10,
    materialId: null,
    title: 'Tugas 1: REST API',
    description: 'Kerjakan API',
    deadline: new Date('2026-12-30T23:59:00.000Z'),
    createdAt: new Date('2026-12-10T10:00:00.000Z'),
    updatedAt: new Date('2026-12-10T10:00:00.000Z'),
    class: {
      id: 10,
      name: 'Pemrograman Aplikasi Web',
      lecturerId: 2,
      lecturer: { id: 2, name: 'Dosen PAW', email: 'dosen@lms.test' },
    },
    material: null,
    _count: { submissions: 1 },
  };

  const prisma = {
    class: { findUnique: jest.fn() },
    enrollment: { findUnique: jest.fn() },
    material: { findUnique: jest.fn() },
    assignment: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AssignmentsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(AssignmentsService);
  });

  describe('findAll', () => {
    it('membatasi LECTURER ke tugas di kelas yang diampu', async () => {
      prisma.assignment.findMany.mockResolvedValue([sampleAssignment]);

      const result = await service.findAll(lecturerActor);

      expect(result).toHaveLength(1);
      expect(prisma.assignment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { class: { lecturerId: lecturerActor.id } },
        }),
      );
    });

    it('membatasi STUDENT ke kelas yang diikuti dan memetakan mySubmission', async () => {
      const mySub = {
        id: 100,
        fileUrl: '/uploads/submissions/jawaban.pdf',
        submittedAt: new Date('2026-12-15T10:00:00.000Z'),
        grade: { id: 1, score: 90, feedback: 'Bagus', gradedAt: new Date() },
      };
      prisma.assignment.findMany.mockResolvedValue([
        { ...sampleAssignment, submissions: [mySub] },
      ]);

      const result = await service.findAll(studentActor);

      expect(result[0].mySubmission).toEqual(mySub);
      expect(prisma.assignment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            class: { enrollments: { some: { studentId: studentActor.id } } },
          },
        }),
      );
    });

    it('menolak STUDENT yang belum terdaftar saat memfilter classId', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(service.findAll(studentActor, 10)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('findOne', () => {
    it('melempar 404 jika tugas tidak ditemukan', async () => {
      prisma.assignment.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999, adminActor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('menolak LECTURER lain mengakses detail tugas bukan kelasnya', async () => {
      prisma.assignment.findUnique.mockResolvedValue({ id: 20, classId: 10 });
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });

      await expect(service.findOne(20, otherLecturerActor)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('hanya mengembalikan submission milik STUDENT yang login', async () => {
      prisma.assignment.findUnique.mockResolvedValue({ id: 20, classId: 10 });
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 50,
        classId: 10,
        studentId: 4,
      });
      prisma.assignment.findUniqueOrThrow.mockResolvedValue({
        ...sampleAssignment,
        submissions: [],
      });

      const result = await service.findOne(20, studentActor);

      expect(result.mySubmission).toBeNull();
      expect(prisma.assignment.findUniqueOrThrow).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            submissions: expect.objectContaining({
              where: { studentId: studentActor.id },
            }),
          }),
        }),
      );
    });
  });

  describe('create, update, remove', () => {
    it('menolak LECTURER lain membuat tugas di kelas dosen lain', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });

      await expect(
        service.create(
          {
            classId: 10,
            title: 'Tugas Baru',
            deadline: '2026-12-30T23:59:00.000Z',
          },
          otherLecturerActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('menolak materialId jika materi sudah memiliki tugas lain', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.material.findUnique.mockResolvedValue({
        id: 5,
        classId: 10,
        assignment: { id: 99 },
      });

      await expect(
        service.create(
          {
            classId: 10,
            materialId: 5,
            title: 'Tugas Duplikat',
            deadline: '2026-12-30T23:59:00.000Z',
          },
          lecturerActor,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('menolak materialId jika materi berbeda kelas', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.material.findUnique.mockResolvedValue({
        id: 5,
        classId: 99,
        assignment: null,
      });

      await expect(
        service.create(
          {
            classId: 10,
            materialId: 5,
            title: 'Tugas Salah Kelas',
            deadline: '2026-12-30T23:59:00.000Z',
          },
          lecturerActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('mengizinkan LECTURER pengampu membuat dan memperbarui tugas', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.assignment.create.mockResolvedValue(sampleAssignment);

      const created = await service.create(
        {
          classId: 10,
          title: 'Tugas 1: REST API',
          deadline: '2026-12-30T23:59:00.000Z',
        },
        lecturerActor,
      );

      expect(created.id).toBe(20);

      prisma.assignment.findUnique.mockResolvedValue({ id: 20, classId: 10 });
      prisma.assignment.update.mockResolvedValue({
        ...sampleAssignment,
        title: 'Tugas 1 Revisi',
      });

      const updated = await service.update(
        20,
        { title: 'Tugas 1 Revisi' },
        lecturerActor,
      );

      expect(updated.title).toBe('Tugas 1 Revisi');
    });

    it('menolak STUDENT menghapus tugas', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        submissions: [],
      });

      await expect(service.remove(20, studentActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
