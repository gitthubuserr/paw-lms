import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { trim } from '../../common/validation';

export class CreateClassDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nama kelas wajib diisi' })
  @MaxLength(200)
  name: string;

  @Transform(trim)
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lecturerId?: number;
}