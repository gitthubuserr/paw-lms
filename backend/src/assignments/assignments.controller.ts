import {
  BadRequestException,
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
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ACCESS_COOKIE, CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { AssignmentsService } from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@ApiTags('Assignments')
@ApiBearerAuth()
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar tugas sesuai hak akses (opsional filter classId)' })
  findAll(
    @CurrentUser() actor: SafeUser,
    @Query('classId') classId?: string,
  ) {
    if (classId !== undefined && classId !== '') {
      const parsed = Number(classId);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new BadRequestException(
          'classId harus berupa bilangan bulat positif',
        );
      }
      return this.assignmentsService.findAll(actor, parsed);
    }
    return this.assignmentsService.findAll(actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail tugas beserta daftar pengumpulan (terbatas sesuai peran)' })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.assignmentsService.findOne(id, actor);
  }

  @Post()
  @Roles(Role.ADMIN, Role.LECTURER)
  @ApiOperation({ summary: 'Buat tugas baru pada kelas' })
  create(
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.assignmentsService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  @ApiOperation({ summary: 'Ubah judul, deskripsi, atau tenggat tugas' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.assignmentsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  @ApiOperation({ summary: 'Hapus tugas beserta pengumpulan terkait' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.assignmentsService.remove(id, actor);
  }
}
