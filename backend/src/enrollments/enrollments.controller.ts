import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { EnrollmentsService } from './enrollments.service';

@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  // POST /enrollments -> Tambah mahasiswa ke kelas
  @Post()
  @Roles(Role.ADMIN, Role.LECTURER)
  addParticipant(
    @Body() dto: CreateEnrollmentDto,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.enrollmentsService.addParticipant(dto, currentUser);
  }

  // GET /enrollments/my-classes -> Daftar kelas yang diikuti mahasiswa
  @Get('my-classes')
  @Roles(Role.STUDENT)
  getMyClasses(@CurrentUser() currentUser: SafeUser) {
    return this.enrollmentsService.getMyClasses(currentUser);
  }

  // GET /enrollments/class/:classId -> Daftar peserta dalam satu kelas
  @Get('class/:classId')
  getClassParticipants(
    @Param('classId', ParseIntPipe) classId: number,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.enrollmentsService.getClassParticipants(classId, currentUser);
  }

  // GET /enrollments/class/:classId/available-students -> Pilihan mahasiswa yang belum masuk kelas
  @Get('class/:classId/available-students')
  @Roles(Role.ADMIN, Role.LECTURER)
  getAvailableStudents(
    @Param('classId', ParseIntPipe) classId: number,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.enrollmentsService.getAvailableStudents(classId, currentUser);
  }

  // DELETE /enrollments/class/:classId/student/:studentId -> Hapus mahasiswa dari kelas
  @Delete('class/:classId/student/:studentId')
  @Roles(Role.ADMIN, Role.LECTURER)
  removeParticipant(
    @Param('classId', ParseIntPipe) classId: number,
    @Param('studentId', ParseIntPipe) studentId: number,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.enrollmentsService.removeParticipant(classId, studentId, currentUser);
  }
}