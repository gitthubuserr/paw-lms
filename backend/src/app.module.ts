import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ClassesModule } from './classes/classes.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { GradesModule } from './grades/grades.module';

@Module({
  imports: [PrismaModule, ClassesModule, EnrollmentsModule, GradesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}