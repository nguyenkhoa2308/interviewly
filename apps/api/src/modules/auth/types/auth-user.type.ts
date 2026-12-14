import type { UserRole } from '../../../generated/prisma/client';

export type AuthUser = {
    id: string;
    sessionId: string;
    email: string;
    role: UserRole;
};
