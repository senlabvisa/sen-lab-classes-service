import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type {
  AssignmentDto,
  ClassDto,
  ClassStudentDto,
  CreateAssignmentDto,
  CreateClassDto,
  JoinClassResultDto,
} from '@senlabvisa/shared-types';
import { PrismaService } from '../prisma/prisma.service';

type ClassRow = {
  id: string;
  teacherId: string;
  name: string;
  academicYear: string;
  subject: string | null;
  gradeLevel: string | null;
  joinCode: string;
  whitelist: string[];
  createdAt: Date;
  updatedAt: Date;
};

const SUBJECT_PREFIX: Record<string, string> = {
  'Physique-Chimie': 'PHY',
  Maths: 'MATH',
  SVT: 'SVT',
};

function generateJoinCode(subject?: string | null, gradeLevel?: string | null): string {
  const prefix = subject ? (SUBJECT_PREFIX[subject] ?? subject.slice(0, 3).toUpperCase()) : 'CLS';
  const grade = gradeLevel ? gradeLevel.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3) : '';
  const rand = randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
  return `${prefix}${grade}-${rand}`;
}

type ClassStudentRow = {
  classId: string;
  studentId: string;
  enrolledAt: Date;
};

@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateClassDto): Promise<ClassDto> {
    try {
      const row = await this.prisma.class.create({
        data: {
          teacherId: input.teacherId,
          name: input.name,
          academicYear: input.academicYear,
          ...(input.subject !== undefined ? { subject: input.subject } : {}),
          ...(input.gradeLevel !== undefined ? { gradeLevel: input.gradeLevel } : {}),
          joinCode: generateJoinCode(input.subject, input.gradeLevel),
          whitelist: [],
        },
      });
      return this.toDto(row);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('Class already exists for this (teacher, name, year)');
      }
      throw err;
    }
  }

  async regenerateCode(id: string): Promise<ClassDto> {
    try {
      const current = await this.prisma.class.findUnique({ where: { id } });
      const row = await this.prisma.class.update({
        where: { id },
        data: { joinCode: generateJoinCode(current?.subject, current?.gradeLevel) },
      });
      return this.toDto(row);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Class not found');
      }
      throw err;
    }
  }

  async updateWhitelist(id: string, identifiers: string[]): Promise<ClassDto> {
    const cleaned = Array.from(
      new Set(identifiers.map((s) => s.trim()).filter((s) => s.length > 0)),
    );
    try {
      const row = await this.prisma.class.update({
        where: { id },
        data: { whitelist: cleaned },
      });
      return this.toDto(row);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Class not found');
      }
      throw err;
    }
  }

  async joinByCode(
    code: string,
    student: { userId: string; identifier: string },
  ): Promise<JoinClassResultDto> {
    const cls = await this.prisma.class.findUnique({ where: { joinCode: code } });
    if (!cls) throw new NotFoundException('Code de classe inconnu');
    if (!cls.whitelist.includes(student.identifier)) {
      throw new ForbiddenException(
        `Ton identifiant n'est pas autorisé pour cette classe (whitelist).`,
      );
    }
    try {
      await this.prisma.classStudent.create({
        data: { classId: cls.id, studentId: student.userId },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        // déjà inscrit → idempotent
      } else {
        throw err;
      }
    }
    return { classId: cls.id, className: cls.name };
  }

  async findAll(filters: { teacherId?: string } = {}): Promise<ClassDto[]> {
    const args: {
      where?: { teacherId: string };
      orderBy: Array<{ academicYear?: 'desc'; name?: 'asc' }>;
    } = {
      orderBy: [{ academicYear: 'desc' }, { name: 'asc' }],
    };
    if (filters.teacherId) args.where = { teacherId: filters.teacherId };
    const rows = await this.prisma.class.findMany(args);
    return rows.map((r) => this.toDto(r));
  }

  async findById(id: string): Promise<ClassDto> {
    const row = await this.prisma.class.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Class not found');
    return this.toDto(row);
  }

  async update(id: string, input: Partial<CreateClassDto>): Promise<ClassDto> {
    try {
      const row = await this.prisma.class.update({ where: { id }, data: input });
      return this.toDto(row);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Class not found');
      }
      throw err;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.class.delete({ where: { id } });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Class not found');
      }
      throw err;
    }
  }

  async enrollStudent(classId: string, studentId: string): Promise<ClassStudentDto> {
    const cls = await this.prisma.class.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Class not found');
    try {
      const row = await this.prisma.classStudent.create({
        data: { classId, studentId },
      });
      return { classId: row.classId, studentId: row.studentId };
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('Student already enrolled in this class');
      }
      throw err;
    }
  }

  async unenrollStudent(classId: string, studentId: string): Promise<void> {
    try {
      await this.prisma.classStudent.delete({
        where: { classId_studentId: { classId, studentId } },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Enrollment not found');
      }
      throw err;
    }
  }

  async assertCanManage(
    classId: string,
    user: { userId: string; role: string },
  ): Promise<void> {
    if (user.role === 'admin' || user.role === 'sysadmin') return;
    const cls = await this.prisma.class.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Class not found');
    if (cls.teacherId !== user.userId) {
      throw new ForbiddenException('You do not own this class');
    }
  }

  async listStudents(classId: string): Promise<ClassStudentDto[]> {
    const cls = await this.prisma.class.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Class not found');
    const rows = await this.prisma.classStudent.findMany({ where: { classId } });
    return rows.map((r: ClassStudentRow) => ({ classId: r.classId, studentId: r.studentId }));
  }

  async createAssignment(classId: string, input: CreateAssignmentDto): Promise<AssignmentDto> {
    const cls = await this.prisma.class.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Class not found');
    try {
      const row = await this.prisma.assignment.create({
        data: {
          classId,
          simulationId: input.simulationId,
          ...(input.dueAt ? { dueAt: new Date(input.dueAt) } : {}),
        },
      });
      return this.toAssignmentDto(row);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('TP déjà assigné à cette classe');
      }
      throw err;
    }
  }

  async listAssignmentsByClass(classId: string): Promise<AssignmentDto[]> {
    const rows = await this.prisma.assignment.findMany({
      where: { classId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toAssignmentDto(r));
  }

  async listAssignmentsForStudent(studentId: string): Promise<AssignmentDto[]> {
    const enrolled = await this.prisma.classStudent.findMany({
      where: { studentId },
      select: { classId: true },
    });
    const classIds = enrolled.map((e) => e.classId);
    if (classIds.length === 0) return [];
    const rows = await this.prisma.assignment.findMany({
      where: { classId: { in: classIds } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toAssignmentDto(r));
  }

  async deleteAssignment(id: string): Promise<void> {
    try {
      await this.prisma.assignment.delete({ where: { id } });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Assignment not found');
      }
      throw err;
    }
  }

  async findAssignmentById(id: string): Promise<AssignmentDto & { classId: string }> {
    const row = await this.prisma.assignment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Assignment not found');
    return this.toAssignmentDto(row);
  }

  private toAssignmentDto(r: {
    id: string;
    classId: string;
    simulationId: string;
    dueAt: Date | null;
    createdAt: Date;
  }): AssignmentDto {
    return {
      id: r.id,
      classId: r.classId,
      simulationId: r.simulationId,
      ...(r.dueAt ? { dueAt: r.dueAt.toISOString() } : {}),
      createdAt: r.createdAt.toISOString(),
    };
  }

  private toDto(r: ClassRow): ClassDto {
    return {
      id: r.id,
      teacherId: r.teacherId,
      name: r.name,
      academicYear: r.academicYear,
      ...(r.subject !== null ? { subject: r.subject } : {}),
      ...(r.gradeLevel !== null ? { gradeLevel: r.gradeLevel } : {}),
      joinCode: r.joinCode,
      whitelist: r.whitelist ?? [],
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
