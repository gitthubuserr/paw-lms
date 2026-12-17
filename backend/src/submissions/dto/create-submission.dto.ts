import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { trim } from '../../common/validation';

export class CreateSubmissionDto {
  @ApiProperty({ example: 1, description: 'ID tugas yang dikumpulkan' })
  @Type(() => Number)
  @IsInt({ message: 'assignmentId harus berupa bilangan bulat' })
  @Min(1, { message: 'assignmentId harus lebih besar dari 0' })
  assignmentId: number;

  @ApiPropertyOptional({
    example: 'https://github.com/mahasiswa/tugas-paw',
    description: 'URL eksternal (http/https) jika tidak mengunggah file langsung',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  fileUrl?: string;
}
