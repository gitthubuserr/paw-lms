import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialActor, MaterialsService } from './materials.service';

describe('MaterialsService', () => {
  let service: MaterialsService;
  const lecturerActor: MaterialActor = { id: 2, role: 'LECTURER' };
  const otherLecturerActor: MaterialActor = { id: 3, role: 'LECTURER' };
  const studentActor: MaterialActor = { id: 4, role: 'STUDENT' };

  const prisma = {
    class: { findUnique: jest.fn() },
    material: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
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
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.material.create.mockResolvedValue({
        id: 10,
        classId: 1,
        title: 'Slide 1',
        fileUrl: 'https://example.com/slide.pdf',
      });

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
    });
  });
});
