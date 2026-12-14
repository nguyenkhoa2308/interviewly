'use client';

import { useState } from 'react';
import {
    BookOpenCheck,
    CheckCircle2,
    CircleAlert,
    ExternalLink,
    FileClock,
    LoaderCircle,
    Send,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    useAdminQuestion,
    usePublishAdminQuestion,
    useReviewAdminQuestion,
} from '@/hooks/admin-question-review';
import { ApiError } from '@/lib/api-error';
import type {
    AdminQuestionDetail,
    QuestionReviewAction,
} from '@/types/admin-question-review';
import {
    ADMIN_CATEGORY_LABELS,
    ADMIN_DIFFICULTY_LABELS,
    availableReviewActions,
    PUBLICATION_STATUS_LABELS,
    REVIEW_ACTION_LABELS,
    REVIEW_STATUS_LABELS,
} from './admin-question-labels';
import { formatDate, StatusBadge } from './admin-question-review-page';

type PendingAction = QuestionReviewAction | 'PUBLISH' | null;

export function AdminQuestionReviewDrawer({
    questionId,
    open,
    authorized,
    onOpenChange,
}: {
    questionId: string | null;
    open: boolean;
    authorized: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const detail = useAdminQuestion(questionId ?? '', open && authorized);
    const review = useReviewAdminQuestion();
    const publish = usePublishAdminQuestion();
    const [pendingAction, setPendingAction] = useState<PendingAction>(null);
    const [reason, setReason] = useState('');
    const [reasonError, setReasonError] = useState<string | null>(null);
    const question = detail.data;
    const mutationPending = review.isPending || publish.isPending;

    const closeConfirmation = () => {
        setPendingAction(null);
        setReason('');
        setReasonError(null);
    };

    const execute = () => {
        if (!question || !pendingAction) return;
        if (
            (pendingAction === 'REQUEST_CHANGES' ||
                pendingAction === 'REJECT') &&
            !reason.trim()
        ) {
            setReasonError('Vui lòng nhập lý do có ý nghĩa.');
            return;
        }

        const versions = {
            expectedContentVersion: question.contentVersion,
            expectedRubricVersion: question.rubricVersion,
        };
        const handlers = {
            onSuccess: () => {
                toast.success(
                    pendingAction === 'PUBLISH'
                        ? 'Đã xuất bản câu hỏi.'
                        : 'Đã cập nhật trạng thái kiểm duyệt.',
                );
                closeConfirmation();
            },
            onError: (error: Error) =>
                handleMutationError(error, detail.refetch, closeConfirmation),
        };

        if (pendingAction === 'PUBLISH') {
            publish.mutate(
                { questionId: question.id, command: versions },
                handlers,
            );
        } else {
            review.mutate(
                {
                    questionId: question.id,
                    command: {
                        action: pendingAction,
                        ...versions,
                        ...(reason.trim() ? { reason: reason.trim() } : {}),
                    },
                },
                handlers,
            );
        }
    };

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent
                    aria-describedby={undefined}
                    closeButtonDisabled={mutationPending}
                    className="data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right !top-0 !right-0 !bottom-0 !left-auto flex !h-dvh !max-h-none !w-full !max-w-[740px] !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden !rounded-none border-y-0 border-r-0 border-l-violet-100 bg-[#fbfaff] p-0 shadow-[-18px_0_60px_rgba(57,42,105,0.14)] max-sm:!max-w-none"
                >
                    <header className="flex shrink-0 items-center gap-3 border-b border-violet-100 bg-white px-5 py-4 pr-16 sm:px-6">
                        <span className="flex size-9 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                            <BookOpenCheck className="size-4.5" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-xs font-black tracking-wide text-violet-600 uppercase">
                                Kiểm duyệt nội dung
                            </p>
                            <DialogTitle className="truncate text-base">
                                Chi tiết câu hỏi
                            </DialogTitle>
                        </div>
                    </header>

                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
                        {detail.isLoading ? (
                            <div
                                className="flex min-h-80 items-center justify-center gap-3 text-sm font-semibold text-slate-500"
                                role="status"
                            >
                                <LoaderCircle className="text-primary size-5 animate-spin" />{' '}
                                Đang tải dữ liệu kiểm duyệt…
                            </div>
                        ) : detail.isError || !question ? (
                            <DrawerError
                                error={detail.error}
                                onRetry={() => void detail.refetch()}
                            />
                        ) : (
                            <QuestionReviewContent question={question} />
                        )}
                    </div>

                    {question ? (
                        <footer className="shrink-0 border-t border-violet-100 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                {availableReviewActions(
                                    question.reviewStatus,
                                ).map((action) => (
                                    <Button
                                        key={action}
                                        type="button"
                                        variant={
                                            action === 'REJECT'
                                                ? 'destructive'
                                                : action === 'APPROVE'
                                                  ? 'default'
                                                  : 'outline'
                                        }
                                        disabled={mutationPending}
                                        onClick={() => setPendingAction(action)}
                                    >
                                        {REVIEW_ACTION_LABELS[action]}
                                    </Button>
                                ))}
                                {isPublishEligible(question) ? (
                                    <Button
                                        type="button"
                                        disabled={mutationPending}
                                        onClick={() =>
                                            setPendingAction('PUBLISH')
                                        }
                                    >
                                        <Send /> Xuất bản
                                    </Button>
                                ) : null}
                            </div>
                        </footer>
                    ) : null}
                </DialogContent>
            </Dialog>

            <ActionConfirmation
                action={pendingAction}
                question={question}
                reason={reason}
                reasonError={reasonError}
                pending={mutationPending}
                onReasonChange={(value) => {
                    setReason(value);
                    if (value.trim()) setReasonError(null);
                }}
                onCancel={closeConfirmation}
                onConfirm={execute}
            />
        </>
    );
}

function QuestionReviewContent({
    question,
}: {
    question: AdminQuestionDetail;
}) {
    const rubricTotal =
        question.evaluationRubric?.criteria.reduce(
            (sum, item) => sum + item.weight,
            0,
        ) ?? 0;
    return (
        <article className="space-y-4">
            <section className="rounded-xl border border-violet-100 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge kind="review" value={question.reviewStatus} />
                    <StatusBadge
                        kind="publication"
                        value={question.publicationStatus}
                    />
                    <span className="text-xs font-bold text-slate-400">
                        C{question.contentVersion} · R{question.rubricVersion}
                    </span>
                </div>
                <h2 className="mt-3 text-lg leading-7 font-black tracking-tight text-slate-950 sm:text-xl">
                    {question.content}
                </h2>
                {question.context ? (
                    <p className="mt-3 text-sm leading-6 font-medium whitespace-pre-wrap text-slate-600">
                        {question.context}
                    </p>
                ) : null}
                <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
                    <Meta
                        label="Chủ đề"
                        value={question.primaryTopic?.name ?? question.topic}
                    />
                    <Meta
                        label="Phân loại"
                        value={`${ADMIN_CATEGORY_LABELS[question.category]} · ${ADMIN_DIFFICULTY_LABELS[question.difficulty]}`}
                    />
                    <Meta label="Vai trò" value={question.targetRole} />
                    <Meta
                        label="External key"
                        value={question.externalKey ?? 'Không có'}
                    />
                </dl>
            </section>

            <TextSection
                title="Đáp án tham khảo"
                value={question.referenceAnswer}
            />
            <TextSection
                title="Giải thích kỹ thuật"
                value={question.explanation}
            />

            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <SectionHeading
                    title="Rubric đánh giá ngữ nghĩa"
                    trailing={`${rubricTotal}/100`}
                />
                {question.evaluationRubric ? (
                    <div className="mt-3 space-y-3">
                        <p className="text-sm leading-6 font-medium text-slate-600">
                            {question.evaluationRubric.instructions}
                        </p>
                        {question.evaluationRubric.criteria.map((criterion) => (
                            <div
                                key={criterion.key}
                                className="rounded-lg border border-slate-100 bg-slate-50/60 p-3.5"
                            >
                                <div className="flex items-start justify-between gap-4">
                                    <h4 className="text-sm font-extrabold text-slate-900">
                                        {criterion.description}
                                    </h4>
                                    <span className="shrink-0 rounded-md bg-violet-100 px-2 py-1 text-xs font-black text-violet-700">
                                        {criterion.weight} điểm
                                    </span>
                                </div>
                                <DetailList
                                    label="Bằng chứng mong đợi"
                                    items={criterion.expectedEvidence}
                                />
                                {criterion.acceptableAlternatives.length ? (
                                    <DetailList
                                        label="Cách trả lời hợp lệ khác"
                                        items={criterion.acceptableAlternatives}
                                    />
                                ) : null}
                                {criterion.misconceptionIndicators.length ? (
                                    <DetailList
                                        label="Dấu hiệu hiểu sai"
                                        items={criterion.misconceptionIndicators.map(
                                            (item) =>
                                                `${item.severity === 'MAJOR' ? 'Nghiêm trọng' : 'Nhẹ'}: ${item.description}`,
                                        )}
                                    />
                                ) : null}
                                <p className="mt-2 text-xs leading-5 text-slate-500">
                                    <strong>Thiếu ý:</strong>{' '}
                                    {criterion.missingEvidenceGuidance}
                                </p>
                                <p className="mt-1 text-xs leading-5 text-slate-500">
                                    <strong>Hiểu sai:</strong>{' '}
                                    {criterion.incorrectEvidenceGuidance}
                                </p>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyLine text="Chưa có rubric đánh giá." />
                )}
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <SectionHeading
                        title="Ý chính"
                        trailing={`${question.keyPoints.length}`}
                    />
                    <div className="mt-3 space-y-2">
                        {question.keyPoints.map((point) => (
                            <div
                                key={point.key}
                                className="flex gap-2.5 text-sm leading-5"
                            >
                                <CheckCircle2
                                    className={`mt-0.5 size-4 shrink-0 ${point.isRequired ? 'text-violet-600' : 'text-slate-300'}`}
                                />
                                <span className="font-medium text-slate-600">
                                    {point.description}
                                    <span className="ml-1 text-[11px] font-bold text-slate-400">
                                        {point.isRequired
                                            ? 'Bắt buộc'
                                            : 'Tùy chọn'}
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <SectionHeading
                        title="Nguồn tham khảo"
                        trailing={`${question.sources.length}`}
                    />
                    <div className="mt-3 space-y-3">
                        {question.sources.map((source) => (
                            <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group block rounded-lg border border-slate-100 p-3 outline-none hover:border-violet-200 hover:bg-violet-50/30 focus-visible:ring-2 focus-visible:ring-violet-300"
                            >
                                <span className="flex items-start justify-between gap-2 text-sm font-bold text-slate-800">
                                    {source.title}
                                    <ExternalLink className="size-3.5 shrink-0 text-slate-400 group-hover:text-violet-600" />
                                </span>
                                <span className="mt-1 block text-xs font-medium text-slate-500">
                                    {[
                                        source.publisher,
                                        source.sourceType,
                                        source.license,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </span>
                            </a>
                        ))}
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <SectionHeading title="Phiên bản và trạng thái" />
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Meta
                        label="Hiện tại"
                        value={`Content v${question.contentVersion} · Rubric v${question.rubricVersion}`}
                    />
                    <Meta
                        label="Đã phê duyệt"
                        value={
                            question.approvedContentVersion &&
                            question.approvedRubricVersion
                                ? `Content v${question.approvedContentVersion} · Rubric v${question.approvedRubricVersion}`
                                : 'Chưa có'
                        }
                    />
                    <Meta
                        label="Kiểm duyệt"
                        value={REVIEW_STATUS_LABELS[question.reviewStatus]}
                    />
                    <Meta
                        label="Xuất bản"
                        value={
                            PUBLICATION_STATUS_LABELS[
                                question.publicationStatus
                            ]
                        }
                    />
                </dl>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
                <History question={question} />
                <Revisions question={question} />
            </section>
        </article>
    );
}

function History({ question }: { question: AdminQuestionDetail }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
            <SectionHeading
                title="Lịch sử kiểm duyệt"
                trailing={`${question.reviewEvents.length}`}
            />
            {question.reviewEvents.length ? (
                <ol className="mt-3 space-y-3">
                    {question.reviewEvents.map((event) => (
                        <li
                            key={event.id}
                            className="border-l-2 border-violet-100 pl-3"
                        >
                            <p className="text-sm font-bold text-slate-800">
                                {REVIEW_ACTION_LABELS[event.action]}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-500">
                                {REVIEW_STATUS_LABELS[event.previousStatus]} →{' '}
                                {REVIEW_STATUS_LABELS[event.newStatus]}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-slate-500">
                                {event.actor.fullName} · C{event.contentVersion}
                                /R{event.rubricVersion} ·{' '}
                                {formatDate(event.createdAt)}
                            </p>
                            {event.reason ? (
                                <p className="mt-1 text-xs leading-5 text-slate-600">
                                    {event.reason}
                                </p>
                            ) : null}
                        </li>
                    ))}
                </ol>
            ) : (
                <EmptyLine text="Chưa có lịch sử kiểm duyệt." />
            )}
        </section>
    );
}

function Revisions({ question }: { question: AdminQuestionDetail }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
            <SectionHeading
                title="Các revision"
                trailing={`${question.revisions.length}`}
            />
            {question.revisions.length ? (
                <ol className="mt-3 space-y-2">
                    {question.revisions.map((revision) => (
                        <li
                            key={revision.id}
                            className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5"
                        >
                            <FileClock className="size-4 text-violet-600" />
                            <span className="min-w-0 text-xs font-semibold text-slate-600">
                                C{revision.contentVersion}/R
                                {revision.rubricVersion} ·{' '}
                                {REVIEW_STATUS_LABELS[revision.reviewStatus]}
                                <span className="block text-slate-400">
                                    {formatDate(revision.createdAt)}
                                </span>
                            </span>
                        </li>
                    ))}
                </ol>
            ) : (
                <EmptyLine text="Chưa có revision được ghi nhận." />
            )}
        </section>
    );
}

function ActionConfirmation({
    action,
    question,
    reason,
    reasonError,
    pending,
    onReasonChange,
    onCancel,
    onConfirm,
}: {
    action: PendingAction;
    question?: AdminQuestionDetail;
    reason: string;
    reasonError: string | null;
    pending: boolean;
    onReasonChange: (value: string) => void;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    const needsReason = action === 'REQUEST_CHANGES' || action === 'REJECT';
    const title =
        action === 'PUBLISH'
            ? 'Xác nhận xuất bản'
            : action === 'APPROVE'
              ? 'Xác nhận phê duyệt'
              : action
                ? REVIEW_ACTION_LABELS[action]
                : '';
    return (
        <Dialog
            open={Boolean(action)}
            onOpenChange={(open) => {
                if (!open) onCancel();
            }}
        >
            <DialogContent
                mobileVariant="compact"
                closeButtonDisabled={pending}
                className="p-5 sm:p-6"
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        {action === 'PUBLISH'
                            ? 'Câu hỏi sẽ hiển thị trong Ngân hàng câu hỏi công khai.'
                            : action === 'APPROVE'
                              ? 'Phê duyệt chỉ áp dụng cho đúng phiên bản nội dung và rubric hiện tại.'
                              : 'Xác nhận chuyển trạng thái kiểm duyệt cho câu hỏi này.'}
                    </DialogDescription>
                </DialogHeader>
                {question ? (
                    <div className="mt-4 rounded-lg border border-violet-100 bg-violet-50/60 p-3 text-sm font-semibold text-slate-700">
                        Content v{question.contentVersion} · Rubric v
                        {question.rubricVersion}
                    </div>
                ) : null}
                {needsReason ? (
                    <label className="mt-4 block text-sm font-bold text-slate-700">
                        Lý do<span className="text-rose-600"> *</span>
                        <textarea
                            value={reason}
                            maxLength={2000}
                            onChange={(event) =>
                                onReasonChange(event.target.value)
                            }
                            rows={4}
                            className="focus-visible:ring-primary/30 mt-2 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2"
                            aria-invalid={Boolean(reasonError)}
                        />
                        {reasonError ? (
                            <span className="mt-1 block text-xs font-semibold text-rose-600">
                                {reasonError}
                            </span>
                        ) : null}
                    </label>
                ) : null}
                <DialogFooter className="mt-5">
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={pending}
                        onClick={onCancel}
                    >
                        Hủy
                    </Button>
                    <Button
                        type="button"
                        variant={
                            action === 'REJECT' ? 'destructive' : 'default'
                        }
                        disabled={pending}
                        onClick={onConfirm}
                    >
                        {pending ? (
                            <LoaderCircle className="animate-spin" />
                        ) : null}{' '}
                        Xác nhận
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function TextSection({
    title,
    value,
}: {
    title: string;
    value: string | null;
}) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <SectionHeading title={title} />
            {value ? (
                <p className="mt-3 text-sm leading-7 font-medium whitespace-pre-wrap text-slate-600">
                    {value}
                </p>
            ) : (
                <EmptyLine text="Chưa có nội dung." />
            )}
        </section>
    );
}
function SectionHeading({
    title,
    trailing,
}: {
    title: string;
    trailing?: string;
}) {
    return (
        <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-black text-slate-950">{title}</h3>
            {trailing ? (
                <span className="text-xs font-bold text-slate-400">
                    {trailing}
                </span>
            ) : null}
        </div>
    );
}
function Meta({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-[11px] font-black tracking-wide text-slate-400 uppercase">
                {label}
            </dt>
            <dd className="mt-1 text-sm font-bold break-words text-slate-700">
                {value}
            </dd>
        </div>
    );
}
function DetailList({ label, items }: { label: string; items: string[] }) {
    return (
        <div className="mt-2">
            <p className="text-xs font-bold text-slate-500">{label}</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600">
                {items.map((item, index) => (
                    <li key={`${index}-${item}`}>{item}</li>
                ))}
            </ul>
        </div>
    );
}
function EmptyLine({ text }: { text: string }) {
    return <p className="mt-3 text-sm font-medium text-slate-400">{text}</p>;
}

function DrawerError({
    error,
    onRetry,
}: {
    error: Error | null;
    onRetry: () => void;
}) {
    const apiError = error instanceof ApiError ? error : null;
    const forbidden = apiError?.statusCode === 403;
    const notFound = apiError?.statusCode === 404;
    return (
        <div
            className="flex min-h-80 flex-col items-center justify-center px-4 text-center"
            role="alert"
        >
            <CircleAlert className="size-8 text-rose-500" />
            <h2 className="mt-4 text-lg font-black text-slate-950">
                {forbidden
                    ? 'Không có quyền truy cập'
                    : notFound
                      ? 'Không tìm thấy câu hỏi'
                      : 'Không thể tải chi tiết'}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 font-medium text-slate-500">
                {forbidden
                    ? 'Quyền quản trị có thể đã thay đổi. Không có dữ liệu bảo mật nào được hiển thị.'
                    : notFound
                      ? 'Câu hỏi có thể đã bị xóa hoặc không còn khả dụng.'
                      : 'Vui lòng thử tải lại dữ liệu kiểm duyệt.'}
            </p>
            {!forbidden && !notFound ? (
                <Button className="mt-5" variant="outline" onClick={onRetry}>
                    Thử lại
                </Button>
            ) : null}
        </div>
    );
}

function isPublishEligible(question: AdminQuestionDetail) {
    return (
        question.reviewStatus === 'APPROVED' &&
        question.publicationStatus === 'DRAFT' &&
        question.approvedContentVersion === question.contentVersion &&
        question.approvedRubricVersion === question.rubricVersion
    );
}

function handleMutationError(
    error: Error,
    refetch: () => Promise<unknown>,
    close: () => void,
) {
    const apiError = error instanceof ApiError ? error : null;
    if (apiError?.statusCode === 409) {
        toast.error('Nội dung câu hỏi đã thay đổi', {
            description: 'Vui lòng tải lại trước khi tiếp tục.',
        });
        close();
        void refetch();
        return;
    }
    if (apiError?.statusCode === 503) {
        toast.error('Tạm thời không thể kiểm duyệt', {
            description:
                'Kết nối reviewer đang không khả dụng. Bạn vẫn có thể xem dữ liệu.',
        });
        return;
    }
    toast.error('Không thể hoàn tất thao tác', {
        description:
            apiError?.message ?? 'Vui lòng kiểm tra dữ liệu và thử lại.',
    });
}
