import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClassesService } from './classes.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ClassesService', () => {
  let service: ClassesService;
  const prismaMock = {
    class: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    classStudent: {
      create: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [ClassesService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();
    service = module.get(ClassesService);
  });

  const classRow = (over: Partial<Record<string, unknown>> = {}) => ({
    id: 'c1',
    teacherId: 't1',
    name: '3ème A',
    academicYear: '2026-2027',
    subject: null,
    gradeLevel: null,
    joinCode: 'PHY3A-XK42',
    whitelist: [] as string[],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...over,
  });

  describe('create', () => {
    it('creates a class and returns DTO with auto-generated joinCode', async () => {
      prismaMock.class.create.mockResolvedValueOnce(classRow());
      const dto = await service.create({
        teacherId: 't1',
        name: '3ème A',
        academicYear: '2026-2027',
        subject: 'Physique-Chimie',
        gradeLevel: '3eme',
      });
      const call = prismaMock.class.create.mock.calls[0][0];
      expect(call.data.teacherId).toBe('t1');
      expect(call.data.name).toBe('3ème A');
      expect(call.data.subject).toBe('Physique-Chimie');
      expect(call.data.gradeLevel).toBe('3eme');
      expect(call.data.joinCode).toMatch(/^[A-Z0-9-]{6,}$/);
      expect(call.data.whitelist).toEqual([]);
      expect(dto.joinCode).toBe('PHY3A-XK42');
      expect(dto.whitelist).toEqual([]);
    });

    it('throws ConflictException on duplicate (teacherId,name,academicYear)', async () => {
      prismaMock.class.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002' }),
      );
      await expect(
        service.create({ teacherId: 't1', name: '3ème A', academicYear: '2026-2027' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('findAll', () => {
    it('lists all classes sorted by academicYear desc, name asc', async () => {
      prismaMock.class.findMany.mockResolvedValueOnce([classRow(), classRow({ id: 'c2' })]);
      const list = await service.findAll();
      expect(prismaMock.class.findMany).toHaveBeenCalledWith({
        orderBy: [{ academicYear: 'desc' }, { name: 'asc' }],
      });
      expect(list).toHaveLength(2);
    });

    it('filters by teacherId when provided', async () => {
      prismaMock.class.findMany.mockResolvedValueOnce([classRow()]);
      await service.findAll({ teacherId: 't1' });
      expect(prismaMock.class.findMany).toHaveBeenCalledWith({
        where: { teacherId: 't1' },
        orderBy: [{ academicYear: 'desc' }, { name: 'asc' }],
      });
    });
  });

  describe('findById', () => {
    it('returns the class', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow());
      const dto = await service.findById('c1');
      expect(dto.id).toBe('c1');
    });

    it('throws NotFoundException when missing', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(null);
      await expect(service.findById('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('updates name and returns DTO', async () => {
      prismaMock.class.update.mockResolvedValueOnce(classRow({ name: '3ème B' }));
      const dto = await service.update('c1', { name: '3ème B' });
      expect(prismaMock.class.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { name: '3ème B' },
      });
      expect(dto.name).toBe('3ème B');
    });

    it('throws NotFoundException when id missing (P2025)', async () => {
      prismaMock.class.update.mockRejectedValueOnce(
        Object.assign(new Error('gone'), { code: 'P2025' }),
      );
      await expect(service.update('ghost', { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes', async () => {
      prismaMock.class.delete.mockResolvedValueOnce(classRow());
      await expect(service.remove('c1')).resolves.toBeUndefined();
      expect(prismaMock.class.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
    });

    it('throws NotFoundException when id missing (P2025)', async () => {
      prismaMock.class.delete.mockRejectedValueOnce(
        Object.assign(new Error('gone'), { code: 'P2025' }),
      );
      await expect(service.remove('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('enrollStudent', () => {
    it('creates a class_students link', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow());
      prismaMock.classStudent.create.mockResolvedValueOnce({
        classId: 'c1',
        studentId: 's1',
        enrolledAt: new Date('2026-01-02T00:00:00Z'),
      });
      const dto = await service.enrollStudent('c1', 's1');
      expect(prismaMock.classStudent.create).toHaveBeenCalledWith({
        data: { classId: 'c1', studentId: 's1' },
      });
      expect(dto).toEqual({ classId: 'c1', studentId: 's1' });
    });

    it('throws NotFoundException when class missing', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(null);
      await expect(service.enrollStudent('nope', 's1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prismaMock.classStudent.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException on duplicate enrollment (P2002)', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow());
      prismaMock.classStudent.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002' }),
      );
      await expect(service.enrollStudent('c1', 's1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('unenrollStudent', () => {
    it('deletes the link', async () => {
      prismaMock.classStudent.delete.mockResolvedValueOnce({ classId: 'c1', studentId: 's1' });
      await expect(service.unenrollStudent('c1', 's1')).resolves.toBeUndefined();
      expect(prismaMock.classStudent.delete).toHaveBeenCalledWith({
        where: { classId_studentId: { classId: 'c1', studentId: 's1' } },
      });
    });

    it('throws NotFoundException when link missing (P2025)', async () => {
      prismaMock.classStudent.delete.mockRejectedValueOnce(
        Object.assign(new Error('gone'), { code: 'P2025' }),
      );
      await expect(service.unenrollStudent('c1', 'ghost')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('assertCanManage (teacher ownership)', () => {
    it('allows admin unconditionally', async () => {
      await expect(
        service.assertCanManage('c1', { userId: 't2', role: 'admin' }),
      ).resolves.toBeUndefined();
      expect(prismaMock.class.findUnique).not.toHaveBeenCalled();
    });

    it('allows sysadmin unconditionally', async () => {
      await expect(
        service.assertCanManage('c1', { userId: 'sa', role: 'sysadmin' }),
      ).resolves.toBeUndefined();
      expect(prismaMock.class.findUnique).not.toHaveBeenCalled();
    });

    it('allows teacher when they own the class', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow({ teacherId: 't1' }));
      await expect(
        service.assertCanManage('c1', { userId: 't1', role: 'teacher' }),
      ).resolves.toBeUndefined();
    });

    it('forbids teacher when they do not own the class', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow({ teacherId: 'other' }));
      await expect(
        service.assertCanManage('c1', { userId: 't1', role: 'teacher' }),
      ).rejects.toThrow(/not own|Forbidden/);
    });

    it('forbids when class missing (treated as NotFound)', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.assertCanManage('ghost', { userId: 't1', role: 'teacher' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('regenerateCode', () => {
    it('updates joinCode and returns the new code', async () => {
      prismaMock.class.update.mockResolvedValueOnce(classRow({ joinCode: 'PHY3A-7Q9P' }));
      const result = await service.regenerateCode('c1');
      const call = prismaMock.class.update.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'c1' });
      expect(call.data.joinCode).toMatch(/^[A-Z0-9-]{6,}$/);
      expect(result.joinCode).toBe('PHY3A-7Q9P');
    });

    it('throws NotFoundException when class missing', async () => {
      prismaMock.class.update.mockRejectedValueOnce(
        Object.assign(new Error('gone'), { code: 'P2025' }),
      );
      await expect(service.regenerateCode('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateWhitelist', () => {
    it('replaces the whitelist with normalized identifiers', async () => {
      prismaMock.class.update.mockResolvedValueOnce(
        classRow({ whitelist: ['lycee-x/a', 'lycee-x/b'] }),
      );
      const result = await service.updateWhitelist('c1', [
        '  lycee-x/a  ',
        'lycee-x/b',
        'lycee-x/a', // dedup
        '', // skipped
      ]);
      const call = prismaMock.class.update.mock.calls[0][0];
      expect(call.data.whitelist).toEqual(['lycee-x/a', 'lycee-x/b']);
      expect(result.whitelist).toEqual(['lycee-x/a', 'lycee-x/b']);
    });
  });

  describe('joinByCode', () => {
    const studentInfo = { userId: 's1', identifier: 'lycee-x/moussa' };

    it('enrolls the student when code matches and identifier in whitelist', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(
        classRow({ id: 'c1', whitelist: ['lycee-x/moussa', 'lycee-x/fatou'] }),
      );
      prismaMock.classStudent.create.mockResolvedValueOnce({
        classId: 'c1',
        studentId: 's1',
        enrolledAt: new Date(),
      });
      const result = await service.joinByCode('PHY3A-XK42', studentInfo);
      expect(prismaMock.class.findUnique).toHaveBeenCalledWith({
        where: { joinCode: 'PHY3A-XK42' },
      });
      expect(prismaMock.classStudent.create).toHaveBeenCalledWith({
        data: { classId: 'c1', studentId: 's1' },
      });
      expect(result.classId).toBe('c1');
      expect(result.className).toBe('3ème A');
    });

    it('rejects with NotFoundException when code is unknown', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(null);
      await expect(service.joinByCode('UNKNOWN-1234', studentInfo)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects with ForbiddenException when identifier not in whitelist', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(
        classRow({ whitelist: ['lycee-x/somebody-else'] }),
      );
      await expect(service.joinByCode('PHY3A-XK42', studentInfo)).rejects.toThrow(/whitelist|forbidden/i);
    });

    it('idempotent : already enrolled returns the class info', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(
        classRow({ whitelist: ['lycee-x/moussa'] }),
      );
      prismaMock.classStudent.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002' }),
      );
      const result = await service.joinByCode('PHY3A-XK42', studentInfo);
      expect(result.classId).toBe('c1');
    });
  });

  describe('listStudents', () => {
    it('returns enrolled studentIds for a class', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(classRow());
      prismaMock.classStudent.findMany.mockResolvedValueOnce([
        { classId: 'c1', studentId: 's1', enrolledAt: new Date() },
        { classId: 'c1', studentId: 's2', enrolledAt: new Date() },
      ]);
      const list = await service.listStudents('c1');
      expect(prismaMock.classStudent.findMany).toHaveBeenCalledWith({ where: { classId: 'c1' } });
      expect(list).toEqual([
        { classId: 'c1', studentId: 's1' },
        { classId: 'c1', studentId: 's2' },
      ]);
    });

    it('throws NotFoundException when class missing', async () => {
      prismaMock.class.findUnique.mockResolvedValueOnce(null);
      await expect(service.listStudents('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
