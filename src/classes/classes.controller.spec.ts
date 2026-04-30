import { Test } from '@nestjs/testing';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';

describe('ClassesController', () => {
  let controller: ClassesController;
  const svcMock = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    enrollStudent: jest.fn(),
    unenrollStudent: jest.fn(),
    listStudents: jest.fn(),
    assertCanManage: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [ClassesController],
      providers: [{ provide: ClassesService, useValue: svcMock }],
    }).compile();
    controller = module.get(ClassesController);
  });

  it('health returns ok', () => {
    expect(controller.health()).toEqual({ status: 'ok', service: 'classes-service' });
  });

  it('GET /classes delegates to findAll with no filter', async () => {
    svcMock.findAll.mockResolvedValueOnce([]);
    await controller.findAll(undefined);
    expect(svcMock.findAll).toHaveBeenCalledWith({});
  });

  it('GET /classes?teacherId=X passes the filter through', async () => {
    svcMock.findAll.mockResolvedValueOnce([]);
    await controller.findAll('t1');
    expect(svcMock.findAll).toHaveBeenCalledWith({ teacherId: 't1' });
  });

  it('POST /classes — admin preserves teacherId from body', async () => {
    svcMock.create.mockResolvedValueOnce({ id: 'c1' });
    await controller.create(
      { teacherId: 't-from-body', name: '3ème A', academicYear: '2026-2027' },
      { user: { userId: 'admin-id', role: 'admin' } },
    );
    expect(svcMock.create).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: 't-from-body' }),
    );
  });

  it('POST /classes — teacher override teacherId with self (ignores body)', async () => {
    svcMock.create.mockResolvedValueOnce({ id: 'c1' });
    await controller.create(
      { teacherId: 't-from-body', name: '3ème A', academicYear: '2026-2027' },
      { user: { userId: 't-self', role: 'teacher' } },
    );
    expect(svcMock.create).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: 't-self' }),
    );
  });

  it('PATCH /classes/:id — calls assertCanManage then update', async () => {
    svcMock.update.mockResolvedValueOnce({ id: 'c1', name: 'New' });
    await controller.update(
      'c1',
      { name: 'New' },
      { user: { userId: 't1', role: 'teacher' } },
    );
    expect(svcMock.assertCanManage).toHaveBeenCalledWith('c1', { userId: 't1', role: 'teacher' });
    expect(svcMock.update).toHaveBeenCalledWith('c1', { name: 'New' });
  });

  it('POST /classes/:id/students — calls assertCanManage then enrollStudent', async () => {
    svcMock.enrollStudent.mockResolvedValueOnce({ classId: 'c1', studentId: 's1' });
    await controller.enrollStudent(
      'c1',
      { studentId: 's1' },
      { user: { userId: 't1', role: 'teacher' } },
    );
    expect(svcMock.assertCanManage).toHaveBeenCalled();
    expect(svcMock.enrollStudent).toHaveBeenCalledWith('c1', 's1');
  });

  it('DELETE /classes/:id/students/:sid — calls assertCanManage then unenrollStudent', async () => {
    svcMock.unenrollStudent.mockResolvedValueOnce(undefined);
    await controller.unenrollStudent(
      'c1',
      's1',
      { user: { userId: 't1', role: 'teacher' } },
    );
    expect(svcMock.assertCanManage).toHaveBeenCalled();
    expect(svcMock.unenrollStudent).toHaveBeenCalledWith('c1', 's1');
  });

  it('GET /classes/:id/students delegates to listStudents', async () => {
    svcMock.listStudents.mockResolvedValueOnce([]);
    const res = await controller.listStudents('c1');
    expect(svcMock.listStudents).toHaveBeenCalledWith('c1');
    expect(res).toEqual([]);
  });
});
