import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateGradeDto {
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message:
        'Nilai (score) harus berupa angka dengan maksimal 2 angka desimal',
    },
  )
  @Min(0, { message: 'Nilai (score) minimal 0' })
  @Max(100, { message: 'Nilai (score) maksimal 100' })
  score?: number;

  @IsOptional()
  @IsString({ message: 'Feedback harus berupa teks' })
  @MaxLength(2000, { message: 'Feedback maksimal 2000 karakter' })
  feedback?: string;

  @IsOptional()
  @IsInt({ message: 'gradedBy harus berupa bilangan bulat' })
  @Min(1, { message: 'gradedBy tidak valid' })
  gradedBy?: number;
}
