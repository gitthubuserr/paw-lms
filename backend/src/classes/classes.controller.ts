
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
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';

@Controller('classes')
export class ClassesController {
  constructor(
    private readonly classesService: ClassesService,
  ) {}

  // Membuat kelas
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

  // Mengambil seluruh kelas
  @Get()
  findAll() {
    return this.classesService.findAll();
  }

  // Mengambil daftar dosen
  // Harus diletakkan sebelum @Get(':id')
  @Get('lecturers')
  findLecturers() {
    return this.classesService.findLecturers();
  }

  // =====================================
  // PENGELOLAAN PENDAFTARAN MAHASISWA
  // =====================================

  // Mengambil mahasiswa yang terdaftar
  @Get(':id/enrollments')
  @Roles(Role.ADMIN)
  getEnrollments(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.classesService.getEnrollments(id);
  }

  // Mendaftarkan mahasiswa ke kelas
  @Post(':id/enrollments')
  @Roles(Role.ADMIN)
  enrollStudents(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { studentIds: number[] },
  ) {
    return this.classesService.enrollStudents(
      id,
      body.studentIds,
    );
  }

  // Mengeluarkan mahasiswa dari kelas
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

  // Mengubah kelas
  @Patch(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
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

  // Menghapus kelas
  @Delete(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.remove(id, actor);
  }
}
