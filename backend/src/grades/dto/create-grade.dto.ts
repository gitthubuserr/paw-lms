import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateGradeDto {
  @IsInt({ message: 'submissionId harus berupa bilangan bulat' })
  @Min(1, { message: 'submissionId tidak valid' })
  @IsNotEmpty({ message: 'submissionId wajib diisi' })
  submissionId: number;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message:
        'Nilai (score) harus berupa angka dengan maksimal 2 angka desimal',
    },
  )
  @Min(0, { message: 'Nilai (score) minimal 0' })
  @Max(100, { message: 'Nilai (score) maksimal 100' })
  score: number;

  @IsOptional()
  @IsString({ message: 'Feedback harus berupa teks' })
  @MaxLength(2000, { message: 'Feedback maksimal 2000 karakter' })
  feedback?: string;

  @IsInt({ message: 'gradedBy harus berupa bilangan bulat' })
  @Min(1, { message: 'gradedBy tidak valid' })
  @IsNotEmpty({ message: 'gradedBy wajib diisi' })
  gradedBy: number;
}
