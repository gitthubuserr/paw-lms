import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ClassActor, ClassesService } from './classes.service';

describe('ClassesService', () => {
  let service: ClassesService;

  const adminActor: ClassActor = { id: 1, role: 'ADMIN' };
  const lecturerActor: ClassActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: ClassActor = { id: 3, role: 'LECTURER' };
  const studentActor: ClassActor = { id: 4, role: 'STUDENT' };

  const sampleClass = {
    id: 10,
    name: 'Pemrograman Aplikasi Web',
    description: 'Kelas PAW',
    lecturerId: 2,
    lecturer: { id: 2, name: 'Dosen PAW', email: 'dosen@lms.test' },
    enrollments: [],
    materials: [],
    assignments: [],
  };

  const prisma = {
    class: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    enrollment: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ClassesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(ClassesService);
  });

  describe('findOne (RBAC & ownership)', () => {
    it('melempar 404 jika kelas tidak ditemukan', async () => {
      prisma.class.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999, adminActor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('mengizinkan ADMIN mengakses semua kelas', async () => {
      prisma.class.findUnique.mockResolvedValue(sampleClass);

      const result = await service.findOne(10, adminActor);
      expect(result).toEqual(sampleClass);
      expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    });

    it('mengizinkan LECTURER pengampu mengakses kelasnya sendiri', async () => {
      prisma.class.findUnique.mockResolvedValue(sampleClass);

      const result = await service.findOne(10, lecturerActor);
      expect(result).toEqual(sampleClass);
    });

    it('menolak LECTURER lain dengan 403 ForbiddenException', async () => {
      prisma.class.findUnique.mockResolvedValue(sampleClass);

      await expect(
        service.findOne(10, otherLecturerActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('mengizinkan STUDENT yang terdaftar di kelas', async () => {
      prisma.class.findUnique.mockResolvedValue(sampleClass);
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 100,
        classId: 10,
        studentId: 4,
      });

      const result = await service.findOne(10, studentActor);
      expect(result).toEqual(sampleClass);
      expect(prisma.enrollment.findUnique).toHaveBeenCalledWith({
        where: {
          classId_studentId: {
            classId: 10,
            studentId: 4,
          },
        },
      });
    });

    it('menolak STUDENT yang belum terdaftar dengan 403 ForbiddenException', async () => {
      prisma.class.findUnique.mockResolvedValue(sampleClass);
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(service.findOne(10, studentActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
