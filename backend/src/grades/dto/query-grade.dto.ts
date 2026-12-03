import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class QueryGradeDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'classId harus berupa bilangan bulat' })
  @Min(1, { message: 'classId tidak valid' })
  classId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'assignmentId harus berupa bilangan bulat' })
  @Min(1, { message: 'assignmentId tidak valid' })
  assignmentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'studentId harus berupa bilangan bulat' })
  @Min(1, { message: 'studentId tidak valid' })
  studentId?: number;
}
