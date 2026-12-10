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
  constructor(private readonly classesService: ClassesService) {}

  @Post()
  @Roles(Role.ADMIN, Role.LECTURER)
  create(
    @Body() createClassDto: CreateClassDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.create(createClassDto, actor);
  }

  @Get()
  findAll() {
    return this.classesService.findAll();
  }

  // WAJIB di atas @Get(':id')
  @Get('lecturers')
  findLecturers() {
    return this.classesService.findLecturers();
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.findOne(id, actor);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateClassDto: UpdateClassDto,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.update(id, updateClassDto, actor);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.LECTURER)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: SafeUser,
  ) {
    return this.classesService.remove(id, actor);
  }
}