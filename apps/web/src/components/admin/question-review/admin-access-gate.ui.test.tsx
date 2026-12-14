import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminAccessGate } from './admin-access-gate';

const mocks = vi.hoisted(() => ({ useMe: vi.fn() }));
vi.mock('@/hooks/auth/use-me', () => ({ useMe: mocks.useMe }));

describe('AdminAccessGate', () => {
    beforeEach(() => vi.clearAllMocks());

    it('keeps confidential children unmounted while auth is loading', () => {
        mocks.useMe.mockReturnValue({ isLoading: true });
        render(
            <AdminAccessGate>
                <div>Confidential queue</div>
            </AdminAccessGate>,
        );
        expect(
            screen.getByText('Đang xác minh quyền truy cập…'),
        ).toBeInTheDocument();
        expect(
            screen.queryByText('Confidential queue'),
        ).not.toBeInTheDocument();
    });

    it('denies normal users without mounting admin data UI', () => {
        mocks.useMe.mockReturnValue({
            isLoading: false,
            isError: false,
            data: { role: 'USER', status: 'ACTIVE' },
        });
        render(
            <AdminAccessGate>
                <div>Confidential queue</div>
            </AdminAccessGate>,
        );
        expect(
            screen.getByText('Bạn không có quyền truy cập'),
        ).toBeInTheDocument();
        expect(
            screen.queryByText('Confidential queue'),
        ).not.toBeInTheDocument();
    });

    it('renders children only for active administrators', () => {
        mocks.useMe.mockReturnValue({
            isLoading: false,
            isError: false,
            data: { role: 'ADMIN', status: 'ACTIVE' },
        });
        render(
            <AdminAccessGate>
                <div>Confidential queue</div>
            </AdminAccessGate>,
        );
        expect(screen.getByText('Confidential queue')).toBeInTheDocument();
    });

    it('shows a controlled session error state', () => {
        mocks.useMe.mockReturnValue({
            isLoading: false,
            isError: true,
            data: undefined,
            refetch: vi.fn(),
        });
        render(
            <AdminAccessGate>
                <div>Confidential queue</div>
            </AdminAccessGate>,
        );
        expect(
            screen.getByText('Không thể xác minh phiên đăng nhập'),
        ).toBeInTheDocument();
    });
});
