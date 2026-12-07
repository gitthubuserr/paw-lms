import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { EnrollmentsService, CurrentUser } from './enrollments.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { Public } from '../common/decorators/public.decorator';
import { SkipResponseWrap } from '../common/decorators/skip-response-wrap.decorator';

// TODO: hapus @Public() & @SkipResponseWrap() setelah frontend modul enrollments terintegrasi AuthProvider & services/api
@Public()
@SkipResponseWrap()
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  // Helper membaca user dari JWT Guard (jika nanti Auth sudah digabung)
  // ATAU dari header 'x-user-id' & 'x-user-role' untuk testing mandiri saat ini
  private extractUser(req: any, userIdHeader?: string, roleHeader?: string): CurrentUser {
    if (req?.user?.id && req?.user?.role) {
      return { id: Number(req.user.id), role: req.user.role };
    }
    if (userIdHeader && roleHeader) {
      return {
        id: Number(userIdHeader),
        role: roleHeader.toUpperCase() as CurrentUser['role'],
      };
    }
    throw new UnauthorizedException(
      'User tidak terautentikasi. Kirim header x-user-id dan x-user-role.',
    );
  }

  // POST /enrollments -> Tambah mahasiswa ke kelas
  @Post()
  addParticipant(
    @Body() dto: CreateEnrollmentDto,
    @Req() req: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const currentUser = this.extractUser(req, userId, role);
    return this.enrollmentsService.addParticipant(dto, currentUser);
  }

  // GET /enrollments/my-classes -> Daftar kelas yang diikuti mahasiswa
  @Get('my-classes')
  getMyClasses(
    @Req() req: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const currentUser = this.extractUser(req, userId, role);
    return this.enrollmentsService.getMyClasses(currentUser);
  }

  // GET /enrollments/class/:classId -> Daftar peserta dalam satu kelas
  @Get('class/:classId')
  getClassParticipants(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const currentUser = this.extractUser(req, userId, role);
    return this.enrollmentsService.getClassParticipants(classId, currentUser);
  }

  // GET /enrollments/class/:classId/available-students -> Pilihan mahasiswa yang belum masuk kelas
  @Get('class/:classId/available-students')
  getAvailableStudents(@Param('classId', ParseIntPipe) classId: number) {
    return this.enrollmentsService.getAvailableStudents(classId);
  }

  // DELETE /enrollments/class/:classId/student/:studentId -> Hapus mahasiswa dari kelas
  @Delete('class/:classId/student/:studentId')
  removeParticipant(
    @Param('classId', ParseIntPipe) classId: number,
    @Param('studentId', ParseIntPipe) studentId: number,
    @Req() req: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const currentUser = this.extractUser(req, userId, role);
    return this.enrollmentsService.removeParticipant(classId, studentId, currentUser);
  }
}