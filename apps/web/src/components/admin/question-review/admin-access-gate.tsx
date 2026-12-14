'use client';

import { LoaderCircle, LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useMe } from '@/hooks/auth/use-me';

export function AdminAccessGate({ children }: { children: ReactNode }) {
    const meQuery = useMe();

    if (meQuery.isLoading) {
        return (
            <div
                className="flex min-h-[calc(100dvh-4rem)] items-center justify-center gap-3 text-sm font-semibold text-slate-500"
                role="status"
            >
                <LoaderCircle className="text-primary size-5 animate-spin" />
                Đang xác minh quyền truy cập…
            </div>
        );
    }

    if (meQuery.isError || !meQuery.data) {
        return (
            <AccessState
                title="Không thể xác minh phiên đăng nhập"
                description="Phiên làm việc có thể đã hết hạn. Vui lòng đăng nhập lại hoặc thử tải lại trang."
                action={
                    <Button
                        variant="outline"
                        onClick={() => void meQuery.refetch()}
                    >
                        Thử lại
                    </Button>
                }
            />
        );
    }

    if (meQuery.data.role !== 'ADMIN' || meQuery.data.status !== 'ACTIVE') {
        return (
            <AccessState
                title="Bạn không có quyền truy cập"
                description="Khu vực này chỉ dành cho quản trị viên đang hoạt động. Không có dữ liệu kiểm duyệt nào được tải."
            />
        );
    }

    return <>{children}</>;
}

function AccessState({
    title,
    description,
    action,
}: {
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <section className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-lg flex-col items-center justify-center px-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <LockKeyhole className="size-5" />
            </span>
            <h1 className="mt-4 text-xl font-black text-slate-950">{title}</h1>
            <p className="mt-2 text-sm leading-6 font-medium text-slate-500">
                {description}
            </p>
            {action ? <div className="mt-5">{action}</div> : null}
        </section>
    );
}
