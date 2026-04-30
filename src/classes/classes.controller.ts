import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type {
  AssignmentDto,
  ClassDto,
  ClassStudentDto,
  JoinClassResultDto,
} from '@senlabvisa/shared-types';
import { ClassesService } from './classes.service';
import {
  CreateAssignmentInput,
  CreateClassInput,
  EnrollStudentInput,
  JoinClassInput,
  UpdateClassInput,
  UpdateWhitelistInput,
} from './dto';
import { Roles, RolesGuard } from './roles.guard';

type AuthedReq = {
  user: { userId: string; role: string; identifier?: string; schoolId?: string };
};

@Controller('classes')
export class ClassesController {
  constructor(private readonly svc: ClassesService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'classes-service' };
  }

  @Get()
  @UseGuards(AuthGuard('jwt'))
  findAll(@Query('teacherId') teacherId?: string): Promise<ClassDto[]> {
    return this.svc.findAll(teacherId ? { teacherId } : {});
  }

  @Get(':id')
  @UseGuards(AuthGuard('jwt'))
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<ClassDto> {
    return this.svc.findById(id);
  }

  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  create(@Body() input: CreateClassInput, @Req() req: AuthedReq): Promise<ClassDto> {
    const teacherId = req.user.role === 'teacher' ? req.user.userId : input.teacherId;
    return this.svc.create({ ...input, teacherId });
  }

  @Patch(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateClassInput,
    @Req() req: AuthedReq,
  ): Promise<ClassDto> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.update(id, input);
  }

  @Post(':id/regenerate-code')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  async regenerateCode(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: AuthedReq,
  ): Promise<ClassDto> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.regenerateCode(id);
  }

  @Patch(':id/whitelist')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  async updateWhitelist(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateWhitelistInput,
    @Req() req: AuthedReq,
  ): Promise<ClassDto> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.updateWhitelist(id, input.whitelist);
  }

  @Post('join')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('student')
  @HttpCode(200)
  join(@Body() input: JoinClassInput, @Req() req: AuthedReq): Promise<JoinClassResultDto> {
    if (!req.user.identifier) {
      throw new Error('Missing identifier in JWT (need re-login)');
    }
    return this.svc.joinByCode(input.code, {
      userId: req.user.userId,
      identifier: req.user.identifier,
    });
  }

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin')
  @HttpCode(204)
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.svc.remove(id);
  }

  // ---------- Assignments ----------

  @Get('assignments/mine')
  @UseGuards(AuthGuard('jwt'))
  myAssignments(@Req() req: AuthedReq): Promise<AssignmentDto[]> {
    return this.svc.listAssignmentsForStudent(req.user.userId);
  }

  @Get(':id/assignments')
  @UseGuards(AuthGuard('jwt'))
  listAssignments(@Param('id', new ParseUUIDPipe()) id: string): Promise<AssignmentDto[]> {
    return this.svc.listAssignmentsByClass(id);
  }

  @Post(':id/assignments')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  async createAssignment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: CreateAssignmentInput,
    @Req() req: AuthedReq,
  ): Promise<AssignmentDto> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.createAssignment(id, input);
  }

  @Delete('assignments/:assignmentId')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('sysadmin', 'admin', 'teacher')
  @HttpCode(204)
  async deleteAssignment(
    @Param('assignmentId', new ParseUUIDPipe()) assignmentId: string,
    @Req() req: AuthedReq,
  ): Promise<void> {
    const a = await this.svc.findAssignmentById(assignmentId);
    await this.svc.assertCanManage(a.classId, req.user);
    await this.svc.deleteAssignment(assignmentId);
  }

  @Get(':id/students')
  @UseGuards(AuthGuard('jwt'))
  listStudents(@Param('id', new ParseUUIDPipe()) id: string): Promise<ClassStudentDto[]> {
    return this.svc.listStudents(id);
  }

  @Post(':id/students')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('admin', 'teacher')
  async enrollStudent(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: EnrollStudentInput,
    @Req() req: { user: { userId: string; role: string } },
  ): Promise<ClassStudentDto> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.enrollStudent(id, input.studentId);
  }

  @Delete(':id/students/:studentId')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('admin', 'teacher')
  @HttpCode(204)
  async unenrollStudent(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Req() req: { user: { userId: string; role: string } },
  ): Promise<void> {
    await this.svc.assertCanManage(id, req.user);
    return this.svc.unenrollStudent(id, studentId);
  }
}
