import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthGuard } from '@nestjs/passport';
import request from 'supertest';
import { ClassesModule } from '../src/classes/classes.module';
import { ClassesService } from '../src/classes/classes.service';
import { PrismaService } from '../src/prisma/prisma.service';

class FakeAuthGuard {
  constructor(private readonly role: string, private readonly identifier?: string) {}
  canActivate(ctx: any) {
    const req = ctx.switchToHttp().getRequest();
    req.user = {
      userId: '00000000-0000-0000-0000-000000000000',
      role: this.role,
      ...(this.identifier ? { identifier: this.identifier } : {}),
    };
    return true;
  }
}

const UUID_A = '11111111-1111-4111-9111-111111111111';
const UUID_B = '22222222-2222-4222-a222-222222222222';

const sample = () => ({
  id: UUID_A,
  teacherId: UUID_B,
  name: '3ème A',
  academicYear: '2026-2027',
  joinCode: 'PHY3A-XK42',
  whitelist: [] as string[],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

async function buildApp(
  role: 'sysadmin' | 'admin' | 'teacher' | 'student',
  opts: { identifier?: string } = {},
) {
  const moduleRef = await Test.createTestingModule({
    imports: [ClassesModule],
  })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(ClassesService)
    .useValue({
      create: jest.fn().mockResolvedValue(sample()),
      findAll: jest.fn().mockResolvedValue([sample()]),
      findById: jest.fn().mockResolvedValue(sample()),
      update: jest.fn().mockResolvedValue({ ...sample(), name: '3ème B' }),
      remove: jest.fn().mockResolvedValue(undefined),
      enrollStudent: jest.fn().mockResolvedValue({ classId: UUID_A, studentId: UUID_B }),
      unenrollStudent: jest.fn().mockResolvedValue(undefined),
      listStudents: jest.fn().mockResolvedValue([{ classId: UUID_A, studentId: UUID_B }]),
      assertCanManage: jest.fn().mockResolvedValue(undefined),
      regenerateCode: jest
        .fn()
        .mockResolvedValue({ ...sample(), joinCode: 'PHY3A-7Q9P' }),
      updateWhitelist: jest
        .fn()
        .mockResolvedValue({ ...sample(), whitelist: ['lycee-x/a', 'lycee-x/b'] }),
      joinByCode: jest
        .fn()
        .mockResolvedValue({ classId: UUID_A, className: '3ème A' }),
    })
    .overrideGuard(AuthGuard('jwt'))
    .useValue(new FakeAuthGuard(role, opts.identifier))
    .compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

describe('Classes HTTP (e2e)', () => {
  let app: INestApplication;
  afterEach(async () => { if (app) await app.close(); });

  it('GET /classes/health — public', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer())
      .get('/classes/health')
      .expect(200)
      .expect({ status: 'ok', service: 'classes-service' });
  });

  it('GET /classes — authenticated returns list', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer()).get('/classes').expect(200);
  });

  it('POST /classes — teacher succeeds', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .post('/classes')
      .send({ teacherId: UUID_B, name: '3ème A', academicYear: '2026-2027' })
      .expect(201);
  });

  it('POST /classes — admin succeeds', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer())
      .post('/classes')
      .send({ teacherId: UUID_B, name: '3ème A', academicYear: '2026-2027' })
      .expect(201);
  });

  it('POST /classes — student forbidden', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer())
      .post('/classes')
      .send({ teacherId: UUID_B, name: '3ème A', academicYear: '2026-2027' })
      .expect(403);
  });

  it('POST /classes — validation rejects bad academicYear', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer())
      .post('/classes')
      .send({ teacherId: UUID_B, name: '3ème A', academicYear: '2026' })
      .expect(400);
  });

  it('DELETE /classes/:id — admin only', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer()).delete(`/classes/${UUID_A}`).expect(403);
    await app.close();
    app = await buildApp('admin');
    await request(app.getHttpServer()).delete(`/classes/${UUID_A}`).expect(204);
  });

  it('POST /classes/:id/students — teacher enrolls', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .post(`/classes/${UUID_A}/students`)
      .send({ studentId: UUID_B })
      .expect(201);
  });

  it('POST /classes/:id/students — student forbidden', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer())
      .post(`/classes/${UUID_A}/students`)
      .send({ studentId: UUID_B })
      .expect(403);
  });

  it('DELETE /classes/:id/students/:sid — teacher succeeds (204)', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .delete(`/classes/${UUID_A}/students/${UUID_B}`)
      .expect(204);
  });

  it('GET /classes/:id/students — authenticated returns list', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer())
      .get(`/classes/${UUID_A}/students`)
      .expect(200)
      .expect([{ classId: UUID_A, studentId: UUID_B }]);
  });

  it('GET /classes/:id — rejects non-UUID', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer()).get('/classes/not-a-uuid').expect(400);
  });

  it('POST /classes/:id/regenerate-code — teacher succeeds', async () => {
    app = await buildApp('teacher');
    const res = await request(app.getHttpServer())
      .post(`/classes/${UUID_A}/regenerate-code`)
      .expect(201);
    expect(res.body.joinCode).toBe('PHY3A-7Q9P');
  });

  it('POST /classes/:id/regenerate-code — student forbidden', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer())
      .post(`/classes/${UUID_A}/regenerate-code`)
      .expect(403);
  });

  it('PATCH /classes/:id/whitelist — teacher updates whitelist', async () => {
    app = await buildApp('teacher');
    const res = await request(app.getHttpServer())
      .patch(`/classes/${UUID_A}/whitelist`)
      .send({ whitelist: ['lycee-x/a', 'lycee-x/b'] })
      .expect(200);
    expect(res.body.whitelist).toEqual(['lycee-x/a', 'lycee-x/b']);
  });

  it('PATCH /classes/:id/whitelist — validation rejects non-array', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .patch(`/classes/${UUID_A}/whitelist`)
      .send({ whitelist: 'foo' })
      .expect(400);
  });

  it('POST /classes/join — student joins with code', async () => {
    app = await buildApp('student', { identifier: 'lycee-x/moussa' });
    const res = await request(app.getHttpServer())
      .post('/classes/join')
      .send({ code: 'PHY3A-XK42' })
      .expect(200);
    expect(res.body).toEqual({ classId: UUID_A, className: '3ème A' });
  });

  it('POST /classes/join — teacher forbidden (student-only)', async () => {
    app = await buildApp('teacher', { identifier: 't' });
    await request(app.getHttpServer())
      .post('/classes/join')
      .send({ code: 'PHY3A-XK42' })
      .expect(403);
  });

  it('POST /classes/join — validation rejects empty code', async () => {
    app = await buildApp('student', { identifier: 'lycee-x/moussa' });
    await request(app.getHttpServer())
      .post('/classes/join')
      .send({ code: '' })
      .expect(400);
  });
});
