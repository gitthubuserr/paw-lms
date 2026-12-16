
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ACCESS_COOKIE, CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { EnrollStudentsDto } from './dto/enroll-students.dto';
import { UpdateClassDto } from './dto/update-class.dto';

@ApiTags('Classes')
@ApiBearerAuth()
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('classes')
export class ClassesController {
  constructor(
    private readonly classesService: ClassesService,
  ) {}

  // =====================================
  // MEMBUAT KELAS - ADMIN SAJA
  // =====================================

  @Post()
  @Roles(Role.ADMIN)
  create(
    @Body() createClassDto: CreateClassDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.create(
      createClassDto,
      actor,
    );
  }

  // =====================================
  // DAFTAR KELAS
  // =====================================

  @Get()
  findAll(
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.findAll(actor);
  }

  // =====================================
  // DAFTAR DOSEN - ADMIN SAJA
  // =====================================

  @Get('lecturers')
  @Roles(Role.ADMIN)
  findLecturers() {
    return this.classesService.findLecturers();
  }

  // =====================================
  // PENGELOLAAN PENDAFTARAN MAHASISWA
  // =====================================

  @Get(':id/enrollments')
  @Roles(Role.ADMIN)
  getEnrollments(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.classesService.getEnrollments(id);
  }

  @Post(':id/enrollments')
  @Roles(Role.ADMIN)
  enrollStudents(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EnrollStudentsDto,
  ) {
    return this.classesService.enrollStudents(id, dto.studentIds);
  }

  @Delete(':id/enrollments/:studentId')
  @Roles(Role.ADMIN)
  removeStudent(
    @Param('id', ParseIntPipe) id: number,
    @Param('studentId', ParseIntPipe)
    studentId: number,
  ) {
    return this.classesService.removeStudent(
      id,
      studentId,
    );
  }

  // =====================================
  // DETAIL KELAS
  // =====================================

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.findOne(id, actor);
  }

  // =====================================
  // EDIT KELAS - ADMIN SAJA
  // =====================================

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateClassDto: UpdateClassDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.update(
      id,
      updateClassDto,
      actor,
    );
  }

  // =====================================
  // HAPUS KELAS - ADMIN SAJA
  // =====================================

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.remove(id, actor);
  }
}
