import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
      findMany: jest.fn(),
      createMany: jest.fn(),
      delete: jest.fn(),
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

  describe('findAll', () => {
    it('memfilter kelas berdasarkan lecturerId untuk LECTURER', async () => {
      prisma.class.findMany.mockResolvedValue([sampleClass]);

      const result = await service.findAll(lecturerActor);

      expect(result).toEqual([sampleClass]);
      expect(prisma.class.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { lecturerId: lecturerActor.id },
        }),
      );
    });

    it('mengambil semua kelas tanpa filter lecturerId untuk ADMIN', async () => {
      prisma.class.findMany.mockResolvedValue([sampleClass]);

      await service.findAll(adminActor);

      expect(prisma.class.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: undefined,
        }),
      );
    });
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

  describe('create, update, remove (ADMIN only)', () => {
    it('menolak LECTURER membuat kelas baru', async () => {
      await expect(
        service.create({ name: 'Kelas Baru' }, lecturerActor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.class.create).not.toHaveBeenCalled();
    });

    it('menolak LECTURER mengubah kelas', async () => {
      await expect(
        service.update(10, { name: 'Ubah Nama' }, lecturerActor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.class.update).not.toHaveBeenCalled();
    });

    it('menolak LECTURER menghapus kelas', async () => {
      await expect(service.remove(10, lecturerActor)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.class.delete).not.toHaveBeenCalled();
    });

    it('mengizinkan ADMIN mengubah kelas yang ada', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.class.update.mockResolvedValue({
        ...sampleClass,
        name: 'PAW Lanjutan',
      });

      const result = await service.update(
        10,
        { name: '  PAW Lanjutan  ' },
        adminActor,
      );

      expect(result.name).toBe('PAW Lanjutan');
      expect(prisma.class.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10 },
          data: { name: 'PAW Lanjutan' },
        }),
      );
    });

    it('mengizinkan ADMIN menghapus kelas yang ada', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.class.delete.mockResolvedValue(sampleClass);

      await service.remove(10, adminActor);

      expect(prisma.class.delete).toHaveBeenCalledWith({ where: { id: 10 } });
    });
  });

  describe('enrollments management (ADMIN)', () => {
    it('menolak enrollStudents bila studentIds kosong atau tidak valid', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });

      await expect(service.enrollStudents(10, [])).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.enrollment.createMany).not.toHaveBeenCalled();
    });

    it('menolak enrollStudents bila ada ID bukan mahasiswa aktif', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.user.findMany.mockResolvedValue([{ id: 4 }]);

      await expect(service.enrollStudents(10, [4, 99])).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.enrollment.createMany).not.toHaveBeenCalled();
    });

    it('mendaftarkan mahasiswa unik dengan skipDuplicates dan mengembalikan daftar terbaru', async () => {
      const enrolledList = [
        {
          id: 100,
          classId: 10,
          studentId: 4,
          student: {
            id: 4,
            name: 'Mhs',
            email: 'mhs@lms.test',
            identityNumber: '2026001',
          },
        },
      ];
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.user.findMany.mockResolvedValue([{ id: 4 }]);
      prisma.enrollment.createMany.mockResolvedValue({ count: 1 });
      prisma.enrollment.findMany.mockResolvedValue(enrolledList);

      const result = await service.enrollStudents(10, [4, 4]);

      expect(prisma.enrollment.createMany).toHaveBeenCalledWith({
        data: [{ classId: 10, studentId: 4 }],
        skipDuplicates: true,
      });
      expect(result).toEqual(enrolledList);
    });

    it('melempar 404 saat removeStudent untuk mahasiswa yang belum terdaftar', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(service.removeStudent(10, 4)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('menghapus enrollment saat removeStudent berhasil', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 10, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 100,
        classId: 10,
        studentId: 4,
      });
      prisma.enrollment.delete.mockResolvedValue({ id: 100 });

      const result = await service.removeStudent(10, 4);

      expect(prisma.enrollment.delete).toHaveBeenCalledWith({
        where: { classId_studentId: { classId: 10, studentId: 4 } },
      });
      expect(result.message).toContain('berhasil dikeluarkan');
    });
  });
});
