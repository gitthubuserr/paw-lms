import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsInt, Min } from 'class-validator';

export class EnrollStudentsDto {
  @ApiProperty({
    type: [Number],
    example: [4, 5],
    description: 'Daftar ID mahasiswa aktif yang akan didaftarkan ke kelas',
  })
  @IsArray({ message: 'studentIds harus berupa array ID mahasiswa' })
  @ArrayNotEmpty({ message: 'Pilih minimal satu mahasiswa yang valid' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Setiap studentId harus berupa bilangan bulat' })
  @Min(1, { each: true, message: 'Setiap studentId harus lebih besar dari 0' })
  studentIds: number[];
}
