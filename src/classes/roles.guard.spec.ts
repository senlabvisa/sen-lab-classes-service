import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

const ctx = (user: unknown, required: string[] | undefined): ExecutionContext => {
  const reflector = new Reflector();
  jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(required);
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => null,
    getClass: () => null,
    _reflector: reflector,
  } as unknown as ExecutionContext & { _reflector: Reflector };
};

describe('RolesGuard', () => {
  it('allows when no roles required', () => {
    const c = ctx({ role: 'student' }, undefined);
    expect(new RolesGuard((c as any)._reflector).canActivate(c)).toBe(true);
  });

  it('allows when role matches (teacher in [admin, teacher])', () => {
    const c = ctx({ role: 'teacher' }, ['admin', 'teacher']);
    expect(new RolesGuard((c as any)._reflector).canActivate(c)).toBe(true);
  });

  it('forbids when role does not match', () => {
    const c = ctx({ role: 'student' }, ['admin', 'teacher']);
    expect(() => new RolesGuard((c as any)._reflector).canActivate(c)).toThrow(ForbiddenException);
  });

  it('forbids when no user on request', () => {
    const c = ctx(undefined, ['admin']);
    expect(() => new RolesGuard((c as any)._reflector).canActivate(c)).toThrow(ForbiddenException);
  });
});
