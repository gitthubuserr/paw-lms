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
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { CreateGradeDto } from './dto/create-grade.dto';
import { QueryGradeDto } from './dto/query-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';
import { GradesService } from './grades.service';

@Controller('grades')
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  @Post()
  @Roles(Role.ADMIN, Role.LECTURER)
  create(
    @Body() createGradeDto: CreateGradeDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.create(createGradeDto, actor);
  }

  @Get()
  findAll(@Query() query: QueryGradeDto, @CurrentUser() actor: SafeUser) {
    return this.gradesService.findAll(query, actor);
  }

  @Get('students')
  @Roles(Role.ADMIN, Role.LECTURER)
  findStudents(@CurrentUser() actor: SafeUser) {
    return this.gradesService.findStudents(actor);
  }

  @Get('assignment/:assignmentId')
  @Roles(Role.ADMIN, Role.LECTURER)
  findByAssignment(
    @Param('assignmentId', ParseIntPipe) assignmentId: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.findByAssignment(assignmentId, actor);
  }

  @Get('submission/:submissionId')
  findBySubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.findBySubmission(submissionId, actor);
  }

  @Get('student/:studentId')
  findByStudent(
    @Param('studentId', ParseIntPipe) studentId: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.findByStudent(studentId, actor);
  }

  // WAJIB paling bawah di antara route GET
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.findOne(id, actor);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateGradeDto: UpdateGradeDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.update(id, updateGradeDto, actor);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.gradesService.remove(id, actor);
  }
}
