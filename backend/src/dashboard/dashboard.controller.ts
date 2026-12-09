import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ACCESS_COOKIE, CurrentUser, Roles } from '../common';
import type { SafeUser } from '../common';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('lecturer')
  @Roles(Role.LECTURER)
  getLecturerDashboard(@CurrentUser() actor: SafeUser) {
    return this.dashboardService.getLecturerDashboard(actor);
  }

  @Get('student')
  @Roles(Role.STUDENT)
  getStudentDashboard(@CurrentUser() actor: SafeUser) {
    return this.dashboardService.getStudentDashboard(actor);
  }
}
