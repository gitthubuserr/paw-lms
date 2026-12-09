import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialsService } from './materials.service';

describe('MaterialsService', () => {
  let service: MaterialsService;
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
        service.create({
          classId: 1,
          title: 'Test',
          fileUrl: '/uploads/../../.env',
          isUploadedFile: false,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('menolak URL berbahaya seperti javascript:', async () => {
      await expect(
        service.create({
          classId: 1,
          title: 'Test',
          fileUrl: 'javascript:alert(1)',
          isUploadedFile: false,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('menerima URL eksternal https:// yang valid', async () => {
      prisma.class.findUnique.mockResolvedValue({ id: 1, lecturerId: 2 });
      prisma.material.create.mockResolvedValue({
        id: 10,
        classId: 1,
        title: 'Slide 1',
        fileUrl: 'https://example.com/slide.pdf',
      });

      const created = await service.create({
        classId: 1,
        title: 'Slide 1',
        fileUrl: 'https://example.com/slide.pdf',
        isUploadedFile: false,
        lecturerId: 2,
      });

      expect(created.id).toBe(10);
      expect(prisma.material.create).toHaveBeenCalledTimes(1);
    });
  });
});
