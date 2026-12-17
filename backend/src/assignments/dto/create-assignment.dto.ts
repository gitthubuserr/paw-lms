import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../common/validation';

export class CreateAssignmentDto {
  @ApiProperty({ example: 1, description: 'ID kelas tempat tugas dibuat' })
  @Type(() => Number)
  @IsInt({ message: 'classId harus berupa bilangan bulat' })
  @Min(1, { message: 'classId harus lebih besar dari 0' })
  classId: number;

  @ApiProperty({ example: 'Tugas 1: REST API NestJS' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Judul tugas wajib diisi' })
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ example: 'Buat endpoint CRUD lengkap dengan validasi DTO.' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({
    example: '2026-12-30T23:59:00.000Z',
    description: 'Batas waktu pengumpulan tugas (ISO 8601)',
  })
  @IsDateString({}, { message: 'Batas waktu pengumpulan harus berupa tanggal ISO yang valid' })
  deadline: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'ID materi terkait (opsional, harus berada di kelas yang sama)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'materialId harus berupa bilangan bulat' })
  @Min(1, { message: 'materialId harus lebih besar dari 0' })
  materialId?: number;
}
