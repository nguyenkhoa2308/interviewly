import {
    ExecutionContext,
    ForbiddenException,
    UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { jest } from '@jest/globals';
import { UserRole } from '../../../generated/prisma/client';
import { RolesGuard } from './roles.guard';

function context(user?: { role: UserRole }, body: object = {}) {
    return {
        getHandler: () => rolesHandler,
        getClass: () => TestController,
        switchToHttp: () => ({ getRequest: () => ({ user, body }) }),
    } as unknown as ExecutionContext;
}
class TestController {}
function rolesHandler() {}

describe('RolesGuard', () => {
    const reflector = {
        getAllAndOverride: jest.fn(() => [UserRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    it('returns 401 when authentication did not establish a principal', () => {
        expect(() => guard.canActivate(context())).toThrow(
            UnauthorizedException,
        );
    });

    it('returns 403 for an authenticated USER', () => {
        expect(() =>
            guard.canActivate(context({ role: UserRole.USER })),
        ).toThrow(ForbiddenException);
    });

    it('allows ADMIN and ignores a forged role in request data', () => {
        expect(
            guard.canActivate(
                context({ role: UserRole.ADMIN }, { role: UserRole.USER }),
            ),
        ).toBe(true);
        expect(() =>
            guard.canActivate(
                context({ role: UserRole.USER }, { role: UserRole.ADMIN }),
            ),
        ).toThrow(ForbiddenException);
    });

    it('denies a principal after its validated role is downgraded', () => {
        expect(() =>
            guard.canActivate(context({ role: UserRole.USER })),
        ).toThrow(ForbiddenException);
    });
});
