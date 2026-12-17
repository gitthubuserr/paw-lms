import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { emptyToUndefined, trim } from '../../common/validation';

export class CreateMaterialDto {
  @Type(() => Number)
  @IsInt({ message: 'classId wajib berupa angka yang valid' })
  @Min(1, { message: 'classId wajib berupa angka positif' })
  classId!: number;

  @Transform(trim)
  @IsString({ message: 'Judul materi wajib berupa teks' })
  @MinLength(1, { message: 'Judul materi wajib diisi' })
  @MaxLength(200, { message: 'Judul materi maksimal 200 karakter' })
  title!: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  fileUrl?: string;

  // Data tugas (opsional)
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  assignmentTitle?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  assignmentDescription?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsDateString()
  assignmentDeadline?: string;
}
