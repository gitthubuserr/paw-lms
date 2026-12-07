import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { GradesService } from './grades.service';
import { CreateGradeDto } from './dto/create-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';
import { QueryGradeDto } from './dto/query-grade.dto';
import { Public } from '../common/decorators/public.decorator';
import { SkipResponseWrap } from '../common/decorators/skip-response-wrap.decorator';

// TODO: hapus @Public() & @SkipResponseWrap() setelah frontend modul grades terintegrasi AuthProvider & services/api
@Public()
@SkipResponseWrap()
@Controller('grades')
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  @Post()
  create(@Body() createGradeDto: CreateGradeDto) {
    return this.gradesService.create(createGradeDto);
  }

  @Get()
  findAll(@Query() query: QueryGradeDto) {
    return this.gradesService.findAll(query);
  }

  @Get('students')
  findStudents() {
    return this.gradesService.findStudents();
  }

  @Get('assignment/:assignmentId')
  findByAssignment(@Param('assignmentId', ParseIntPipe) assignmentId: number) {
    return this.gradesService.findByAssignment(assignmentId);
  }

  @Get('submission/:submissionId')
  findBySubmission(@Param('submissionId', ParseIntPipe) submissionId: number) {
    return this.gradesService.findBySubmission(submissionId);
  }

  @Get('student/:studentId')
  findByStudent(@Param('studentId', ParseIntPipe) studentId: number) {
    return this.gradesService.findByStudent(studentId);
  }

  // WAJIB paling bawah di antara route GET
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.gradesService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateGradeDto: UpdateGradeDto,
  ) {
    return this.gradesService.update(id, updateGradeDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.gradesService.remove(id);
  }
}
