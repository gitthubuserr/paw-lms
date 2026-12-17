import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { SubmissionActor, SubmissionsService } from './submissions.service';

describe('SubmissionsService', () => {
  let service: SubmissionsService;

  const adminActor: SubmissionActor = { id: 1, role: 'ADMIN' };
  const lecturerActor: SubmissionActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: SubmissionActor = { id: 3, role: 'LECTURER' };
  const studentActor: SubmissionActor = { id: 4, role: 'STUDENT' };
  const otherStudentActor: SubmissionActor = { id: 5, role: 'STUDENT' };

  const futureDeadline = new Date(Date.now() + 86_400_000);
  const pastDeadline = new Date(Date.now() - 86_400_000);

  const sampleSubmission = {
    id: 100,
    assignmentId: 20,
    studentId: 4,
    fileUrl: 'https://github.com/student/tugas-1',
    submittedAt: new Date(),
    student: {
      id: 4,
      name: 'Andi Pratama',
      email: 'mahasiswa1@pawlms.ac.id',
      identityNumber: '1237050002',
    },
    assignment: {
      id: 20,
      title: 'Tugas 1',
      deadline: futureDeadline,
      classId: 10,
      class: {
        id: 10,
        name: 'PAW',
        lecturerId: 2,
        lecturer: { id: 2, name: 'Dosen PAW', email: 'dosen@lms.test' },
      },
    },
    grade: null,
  };

  const prisma = {
    assignment: { findUnique: jest.fn() },
    enrollment: { findUnique: jest.fn() },
    submission: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        SubmissionsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(SubmissionsService);
  });

  describe('resolveLocalFilePath (anti path traversal)', () => {
    it('menolak path traversal, root /uploads/, null-byte, dan URL eksternal', () => {
      expect(service.resolveLocalFilePath('/uploads/')).toBeNull();
      expect(service.resolveLocalFilePath('/uploads/submissions/a.pdf\0.txt')).toBeNull();
      expect(service.resolveLocalFilePath('/uploads/../../.env')).toBeNull();
      expect(
        service.resolveLocalFilePath('/uploads/submissions/../../../package.json'),
      ).toBeNull();
      expect(service.resolveLocalFilePath('https://example.com/a.pdf')).toBeNull();
    });
  });

  describe('submit', () => {
    it('menolak non-STUDENT mengumpulkan tugas', async () => {
      await expect(
        service.submit(
          {
            assignmentId: 20,
            fileUrl: 'https://example.com/tugas.pdf',
            isUploadedFile: false,
          },
          lecturerActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('menolak URL berbahaya seperti javascript:', async () => {
      await expect(
        service.submit(
          {
            assignmentId: 20,
            fileUrl: 'javascript:alert(1)',
            isUploadedFile: false,
          },
          studentActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('menolak STUDENT yang belum terdaftar di kelas', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        deadline: futureDeadline,
      });
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(
        service.submit(
          {
            assignmentId: 20,
            fileUrl: 'https://github.com/student/tugas',
            isUploadedFile: false,
          },
          studentActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('menolak pengumpulan jika tenggat waktu sudah lewat', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        deadline: pastDeadline,
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 1,
        classId: 10,
        studentId: 4,
      });

      await expect(
        service.submit(
          {
            assignmentId: 20,
            fileUrl: 'https://github.com/student/tugas',
            isUploadedFile: false,
          },
          studentActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('menolak pembaruan jika pengumpulan sudah dinilai', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        deadline: futureDeadline,
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 1,
        classId: 10,
        studentId: 4,
      });
      prisma.submission.findUnique.mockResolvedValue({
        id: 100,
        fileUrl: 'https://github.com/student/old',
        grade: { id: 50 },
      });

      await expect(
        service.submit(
          {
            assignmentId: 20,
            fileUrl: 'https://github.com/student/new',
            isUploadedFile: false,
          },
          studentActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('membuat pengumpulan baru untuk STUDENT terdaftar sebelum deadline', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        deadline: futureDeadline,
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 1,
        classId: 10,
        studentId: 4,
      });
      prisma.submission.findUnique.mockResolvedValue(null);
      prisma.submission.create.mockResolvedValue(sampleSubmission);

      const created = await service.submit(
        {
          assignmentId: 20,
          fileUrl: 'https://github.com/student/tugas-1',
          isUploadedFile: false,
        },
        studentActor,
      );

      expect(created.id).toBe(100);
      expect(prisma.submission.create).toHaveBeenCalledTimes(1);
    });

    it('memperbarui pengumpulan yang belum dinilai', async () => {
      prisma.assignment.findUnique.mockResolvedValue({
        id: 20,
        classId: 10,
        deadline: futureDeadline,
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 1,
        classId: 10,
        studentId: 4,
      });
      prisma.submission.findUnique.mockResolvedValue({
        id: 100,
        fileUrl: 'https://github.com/student/old',
        grade: null,
      });
      prisma.submission.update.mockResolvedValue(sampleSubmission);

      const updated = await service.submit(
        {
          assignmentId: 20,
          fileUrl: 'https://github.com/student/tugas-1',
          isUploadedFile: false,
        },
        studentActor,
      );

      expect(updated.id).toBe(100);
      expect(prisma.submission.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('findOne & findByAssignment (RBAC & ownership)', () => {
    it('menolak STUDENT lain mengakses pengumpulan milik temannya', async () => {
      prisma.submission.findUnique.mockResolvedValue(sampleSubmission);

      await expect(
        service.findOne(100, otherStudentActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('menolak LECTURER lain mengakses pengumpulan kelas dosen lain', async () => {
      prisma.submission.findUnique.mockResolvedValue(sampleSubmission);

      await expect(
        service.findOne(100, otherLecturerActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('mengizinkan ADMIN, LECTURER pengampu, dan STUDENT pemilik mengakses findOne', async () => {
      prisma.submission.findUnique.mockResolvedValue(sampleSubmission);

      expect((await service.findOne(100, adminActor)).id).toBe(100);
      expect((await service.findOne(100, lecturerActor)).id).toBe(100);
      expect((await service.findOne(100, studentActor)).id).toBe(100);
    });

    it('melempar 404 saat findByAssignment untuk tugas tidak ada', async () => {
      prisma.assignment.findUnique.mockResolvedValue(null);

      await expect(
        service.findByAssignment(999, lecturerActor),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('menolak STUDENT membatalkan pengumpulan yang sudah dinilai', async () => {
      prisma.submission.findUnique.mockResolvedValue({
        id: 100,
        studentId: 4,
        fileUrl: 'https://github.com/student/tugas-1',
        grade: { id: 1 },
        assignment: { deadline: futureDeadline },
      });

      await expect(service.remove(100, studentActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('mengizinkan STUDENT membatalkan pengumpulan miliknya yang belum dinilai sebelum deadline', async () => {
      prisma.submission.findUnique.mockResolvedValue({
        id: 100,
        studentId: 4,
        fileUrl: 'https://github.com/student/tugas-1',
        grade: null,
        assignment: { deadline: futureDeadline },
      });
      prisma.submission.delete.mockResolvedValue({ id: 100 });

      await service.remove(100, studentActor);
      expect(prisma.submission.delete).toHaveBeenCalledWith({
        where: { id: 100 },
      });
    });
  });
});
