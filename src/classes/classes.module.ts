import { Module } from '@nestjs/common';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';
import { RolesGuard } from './roles.guard';

@Module({
  controllers: [ClassesController],
  providers: [ClassesService, RolesGuard],
})
export class ClassesModule {}
