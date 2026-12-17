import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim } from '../../common/validation';

export class UpdateAssignmentDto {
  @ApiPropertyOptional({ example: 'Tugas 1: REST API NestJS (Revisi)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Judul tugas tidak boleh kosong' })
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ example: 'Tambahkan unit test untuk service.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:00.000Z' })
  @IsOptional()
  @IsDateString({}, { message: 'Batas waktu pengumpulan harus berupa tanggal ISO yang valid' })
  deadline?: string;
}
