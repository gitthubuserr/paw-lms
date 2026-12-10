import { Transform, Type } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, Min } from 'class-validator';

export class CreateEnrollmentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  classId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  studentId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  )
  @IsEmail()
  studentEmail?: string; // Opsional: dosen bisa tambah pakai ID atau email mahasiswa
}