import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { GradeActor, GradesService } from './grades.service';

describe('GradesService', () => {
  let service: GradesService;

  const adminActor: GradeActor = { id: 1, role: 'ADMIN' };
  const lecturerActor: GradeActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: GradeActor = { id: 3, role: 'LECTURER' };
  const studentActor: GradeActor = { id: 4, role: 'STUDENT' };

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    submission: {
      findUnique: jest.fn(),
    },
    assignment: {
      findUnique: jest.fn(),
    },
    grade: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GradesService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<GradesService>(GradesService);
  });

  describe('findStudents', () => {
    it('membatasi daftar mahasiswa ke kelas yang diampu LECTURER', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.findStudents(lecturerActor);

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            role: 'STUDENT',
            isActive: true,
            enrollments: {
              some: {
                class: { lecturerId: lecturerActor.id },
              },
            },
          },
        }),
      );
    });

    it('mengembalikan seluruh mahasiswa aktif untuk ADMIN', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.findStudents(adminActor);

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            role: 'STUDENT',
            isActive: true,
          },
        }),
      );
    });
  });

  describe('create', () => {
    it('berhasil membuat nilai oleh dosen pengampu kelas', async () => {
      mockPrisma.submission.findUnique.mockResolvedValue({
        id: 10,
        assignmentId: 1,
        studentId: 4,
        grade: null,
        assignment: {
          id: 1,
          class: {
            id: 1,
            name: 'Pemrograman Aplikasi Web',
            lecturerId: 2,
          },
        },
      });
      const createdGrade = {
        id: 1,
        submissionId: 10,
        score: 88.5,
        feedback: 'Implementasi rapi dan lengkap.',
        gradedBy: 2,
      };
      mockPrisma.grade.create.mockResolvedValue(createdGrade);

      const result = await service.create(
        {
          submissionId: 10,
          score: 88.5,
          feedback: '  Implementasi rapi dan lengkap.  ',
        },
        lecturerActor,
      );

      expect(result).toEqual(createdGrade);
      expect(mockPrisma.grade.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            submissionId: 10,
            score: 88.5,
            feedback: 'Implementasi rapi dan lengkap.',
            gradedBy: 2,
          },
        }),
      );
    });

    it('melempar 404 NotFoundException jika submission tidak ditemukan', async () => {
      mockPrisma.submission.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          {
            submissionId: 999,
            score: 80,
          },
          lecturerActor,
        ),
      ).rejects.toThrow(NotFoundException);

      expect(mockPrisma.grade.create).not.toHaveBeenCalled();
    });

    it('melempar 409 ConflictException jika submission sudah memiliki nilai', async () => {
      mockPrisma.submission.findUnique.mockResolvedValue({
        id: 10,
        grade: { id: 1, score: 85 },
        assignment: {
          id: 1,
          class: { id: 1, lecturerId: 2 },
        },
      });

      await expect(
        service.create(
          {
            submissionId: 10,
            score: 90,
          },
          lecturerActor,
        ),
      ).rejects.toThrow(ConflictException);

      expect(mockPrisma.grade.create).not.toHaveBeenCalled();
    });

    it('melempar 403 ForbiddenException jika dosen bukan pengampu kelas terkait', async () => {
      mockPrisma.submission.findUnique.mockResolvedValue({
        id: 10,
        grade: null,
        assignment: {
          id: 1,
          class: { id: 1, lecturerId: 2 },
        },
      });

      await expect(
        service.create(
          {
            submissionId: 10,
            score: 75,
          },
          otherLecturerActor,
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(mockPrisma.grade.create).not.toHaveBeenCalled();
    });

    it('melempar 403 ForbiddenException jika penilai memiliki role STUDENT', async () => {
      mockPrisma.submission.findUnique.mockResolvedValue({
        id: 10,
        grade: null,
        assignment: {
          id: 1,
          class: { id: 1, lecturerId: 2 },
        },
      });

      await expect(
        service.create(
          {
            submissionId: 10,
            score: 100,
          },
          studentActor,
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(mockPrisma.grade.create).not.toHaveBeenCalled();
    });
  });

  describe('findByAssignment', () => {
    it('menghitung summary nilai dengan akurat dari submissions yang sudah dan belum dinilai', async () => {
      mockPrisma.assignment.findUnique.mockResolvedValue({
        id: 1,
        classId: 1,
        title: 'Tugas 1: REST API NestJS',
        description: 'Buat endpoint CRUD',
        deadline: new Date('2026-12-10T23:59:00Z'),
        class: {
          id: 1,
          name: 'Pemrograman Aplikasi Web',
          description: 'Mata kuliah PAW',
          lecturerId: 2,
          lecturer: {
            id: 2,
            name: 'Dosen PAW',
            email: 'dosen.paw@pawlms.ac.id',
          },
        },
        submissions: [
          {
            id: 1,
            studentId: 4,
            fileUrl: '/uploads/s1.pdf',
            student: { id: 4, name: 'Mhs 1', email: 'mhs1@pawlms.ac.id' },
            grade: { id: 101, score: 90, feedback: 'Bagus' },
          },
          {
            id: 2,
            studentId: 5,
            fileUrl: '/uploads/s2.pdf',
            student: { id: 5, name: 'Mhs 2', email: 'mhs2@pawlms.ac.id' },
            grade: { id: 102, score: 75.5, feedback: 'Cukup baik' },
          },
          {
            id: 3,
            studentId: 6,
            fileUrl: '/uploads/s3.pdf',
            student: { id: 6, name: 'Mhs 3', email: 'mhs3@pawlms.ac.id' },
            grade: null,
          },
        ],
      });

      const result = await service.findByAssignment(1, lecturerActor);

      expect(result.summary).toEqual({
        totalSubmissions: 3,
        gradedCount: 2,
        ungradedCount: 1,
        averageScore: 82.75,
        highestScore: 90,
        lowestScore: 75.5,
      });
      expect(result.submissions).toHaveLength(3);
      expect(result.assignment.id).toBe(1);
    });
  });

  describe('findByStudent', () => {
    it('menolak mahasiswa melihat nilai milik mahasiswa lain', async () => {
      await expect(service.findByStudent(5, studentActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('update', () => {
    it('berhasil memperbarui score, feedback, dan gradedAt setelah validasi penilai', async () => {
      mockPrisma.grade.findUnique.mockResolvedValue({
        id: 1,
        submissionId: 10,
        score: 80,
        feedback: 'Awal',
        gradedBy: 2,
        submission: {
          id: 10,
          assignment: {
            id: 1,
            class: {
              id: 1,
              lecturerId: 2,
            },
          },
        },
      });
      const updatedGrade = {
        id: 1,
        submissionId: 10,
        score: 92,
        feedback: 'Sudah diperbaiki dengan sangat baik.',
        gradedBy: 2,
      };
      mockPrisma.grade.update.mockResolvedValue(updatedGrade);

      const result = await service.update(
        1,
        {
          score: 92,
          feedback: 'Sudah diperbaiki dengan sangat baik.',
        },
        lecturerActor,
      );

      expect(result).toEqual(updatedGrade);
      expect(mockPrisma.grade.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: expect.objectContaining({
            score: 92,
            feedback: 'Sudah diperbaiki dengan sangat baik.',
            gradedBy: 2,
            gradedAt: expect.any(Date),
          }),
        }),
      );
    });
  });
});
