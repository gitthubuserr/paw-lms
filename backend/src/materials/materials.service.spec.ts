import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialActor, MaterialsService } from './materials.service';

describe('MaterialsService', () => {
  let service: MaterialsService;
  const adminActor: MaterialActor = { id: 1, role: 'ADMIN' };
  const lecturerActor: MaterialActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: MaterialActor = { id: 3, role: 'LECTURER' };
  const studentActor: MaterialActor = { id: 4, role: 'STUDENT' };

  const sampleMaterial = {
    id: 10,
    classId: 1,
    title: 'Slide 1',
    fileUrl: '/uploads/materials/slide1.pdf',
    class: {
      id: 1,
      name: 'PAW',
      lecturerId: 2,
      lecturer: { id: 2, name: 'Dosen PAW', email: 'dosen@lms.test' },
    },
  };

  const prisma = {
    class: { findUnique: jest.fn() },
    enrollment: { findUnique: jest.fn() },
    assignment: {
      create: jest.fn(),
      update: jest.fn(),
    },
    submission: {
      count: jest.fn(),
    },
    material: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        MaterialsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(MaterialsService);
  });

  describe('resolveLocalFilePath (anti path traversal)', () => {
    it('menolak path traversal keluar dari direktori uploads', () => {
      expect(service.resolveLocalFilePath('/uploads/../../.env')).toBeNull();
      expect(
        service.resolveLocalFilePath('/uploads/materials/../../../package.json'),
      ).toBeNull();
      expect(service.resolveLocalFilePath('/uploads/')).toBeNull();
      expect(service.resolveLocalFilePath('https://example.com/a.pdf')).toBeNull();
    });
  });

  describe('findAll (RBAC & scoping)', () => {
    it('mengizinkan ADMIN mengambil semua materi tanpa filter kelas', async () => {
      prisma.material.findMany.mockResolvedValue([sampleMaterial]);

      const result = await service.findAll(adminActor);
      expect(result).toEqual([sampleMaterial]);
      expect(prisma.material.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: undefined }),
      );
    });

    it('membatasi LECTURER hanya ke materi kelas yang dia ampu saat classId kosong', async () => {
      prisma.material.findMany.mockResolvedValue([sampleMaterial]);

      const result = await service.findAll(lecturerActor);
      expect(result).toEqual([sampleMaterial]);
      expect(prisma.material.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { class: { lecturerId: lecturerActor.id } },
        }),
      );
    });

    it('membatasi STUDENT hanya ke materi kelas yang dia ikuti saat classId kosong', async () => {
      prisma.material.findMany.mockResolvedValue([sampleMaterial]);

      const result = await service.findAll(studentActor);
      expect(result).toEqual([sampleMaterial]);
      expect(prisma.material.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            class: { enrollments: { some: { studentId: studentActor.id } } },
          },
        }),
      );
    });

    it('melempar 404 saat classId tidak ditemukan', async () => {
      prisma.class.findUnique.mockResolvedValue(null);

      await expect(service.findAll(adminActor, 999)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('menolak STUDENT yang belum terdaftar dengan 403 saat memfilter classId', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(service.findAll(studentActor, 1)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.material.findMany).not.toHaveBeenCalled();
    });

    it('mengizinkan STUDENT yang terdaftar melihat materi kelasnya', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 50,
        classId: 1,
        studentId: 4,
      });
      prisma.material.findMany.mockResolvedValue([sampleMaterial]);

      const result = await service.findAll(studentActor, 1);
      expect(result).toEqual([sampleMaterial]);
    });

    it('menolak LECTURER lain dengan 403 saat memfilter classId bukan miliknya', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });

      await expect(
        service.findAll(otherLecturerActor, 1),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.material.findMany).not.toHaveBeenCalled();
    });

    it('mengizinkan ADMIN memfilter materi kelas mana pun', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.material.findMany.mockResolvedValue([sampleMaterial]);

      const result = await service.findAll(adminActor, 1);
      expect(result).toEqual([sampleMaterial]);
    });
  });

  describe('findOne (RBAC & ownership)', () => {
    it('mengizinkan ADMIN mengakses materi mana pun', async () => {
      prisma.material.findUnique.mockResolvedValue(sampleMaterial);

      const result = await service.findOne(10, adminActor);
      expect(result).toEqual(sampleMaterial);
    });

    it('menolak LECTURER lain dengan 403', async () => {
      prisma.material.findUnique.mockResolvedValue(sampleMaterial);

      await expect(
        service.findOne(10, otherLecturerActor),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('mengizinkan STUDENT yang terdaftar mengakses materi', async () => {
      prisma.material.findUnique.mockResolvedValue(sampleMaterial);
      prisma.enrollment.findUnique.mockResolvedValue({
        id: 50,
        classId: 1,
        studentId: 4,
      });

      const result = await service.findOne(10, studentActor);
      expect(result).toEqual(sampleMaterial);
    });

    it('menolak STUDENT yang belum terdaftar dengan 403', async () => {
      prisma.material.findUnique.mockResolvedValue(sampleMaterial);
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(service.findOne(10, studentActor)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('create', () => {
    it('menolak fileUrl palsu berawalan /uploads/ jika bukan hasil upload server', async () => {
      await expect(
        service.create(
          {
            classId: 1,
            title: 'Test',
            fileUrl: '/uploads/../../.env',
            isUploadedFile: false,
          },
          lecturerActor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('menolak URL berbahaya seperti javascript:', async () => {
      await expect(
        service.create(
          {
            classId: 1,
            title: 'Test',
            fileUrl: 'javascript:alert(1)',
            isUploadedFile: false,
          },
          lecturerActor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('menolak STUDENT mengunggah materi', async () => {
      await expect(
        service.create(
          {
            classId: 1,
            title: 'Slide 1',
            fileUrl: 'https://example.com/slide.pdf',
            isUploadedFile: false,
          },
          studentActor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('menolak dosen yang bukan pengampu kelas mengunggah materi', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });

      await expect(
        service.create(
          {
            classId: 1,
            title: 'Slide 1',
            fileUrl: 'https://example.com/slide.pdf',
            isUploadedFile: false,
          },
          otherLecturerActor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('menerima URL eksternal https:// yang valid dari dosen pengampu', async () => {
      const createdMaterial = {
        id: 10,
        classId: 1,
        title: 'Slide 1',
        fileUrl: 'https://example.com/slide.pdf',
        assignment: null,
      };
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.material.create.mockResolvedValue(createdMaterial);
      prisma.material.findUniqueOrThrow.mockResolvedValue(createdMaterial);

      const created = await service.create(
        {
          classId: 1,
          title: 'Slide 1',
          fileUrl: 'https://example.com/slide.pdf',
          isUploadedFile: false,
        },
        lecturerActor,
      );

      expect(created.id).toBe(10);
      expect(prisma.material.create).toHaveBeenCalledTimes(1);
      expect(prisma.assignment.create).not.toHaveBeenCalled();
    });

    it('membuat materi beserta tugas opsional dalam satu transaksi', async () => {
      const deadlineIso = '2026-12-25T23:59:00.000Z';
      const createdMaterial = {
        id: 11,
        classId: 1,
        title: 'Slide 2',
        fileUrl: 'https://example.com/slide2.pdf',
      };
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.material.create.mockResolvedValue(createdMaterial);
      prisma.assignment.create.mockResolvedValue({
        id: 21,
        classId: 1,
        materialId: 11,
        title: 'Latihan 2',
        description: 'Kerjakan soal',
        deadline: new Date(deadlineIso),
      });
      prisma.material.findUniqueOrThrow.mockResolvedValue({
        ...createdMaterial,
        assignment: { id: 21, title: 'Latihan 2' },
      });

      const created = await service.create(
        {
          classId: 1,
          title: 'Slide 2',
          fileUrl: 'https://example.com/slide2.pdf',
          isUploadedFile: false,
          assignmentTitle: 'Latihan 2',
          assignmentDescription: 'Kerjakan soal',
          assignmentDeadline: deadlineIso,
        },
        lecturerActor,
      );

      expect(prisma.assignment.create).toHaveBeenCalledWith({
        data: {
          classId: 1,
          materialId: 11,
          title: 'Latihan 2',
          description: 'Kerjakan soal',
          deadline: new Date(deadlineIso),
        },
      });
      expect(created.assignment).toEqual({ id: 21, title: 'Latihan 2' });
    });

    it('menolak pembuatan tugas pada materi jika deadline tidak disertakan', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });

      await expect(
        service.create(
          {
            classId: 1,
            title: 'Slide 3',
            fileUrl: 'https://example.com/slide3.pdf',
            isUploadedFile: false,
            assignmentTitle: 'Tugas Tanpa Deadline',
          },
          lecturerActor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
