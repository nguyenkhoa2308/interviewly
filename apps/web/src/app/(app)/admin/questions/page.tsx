import { AdminAccessGate } from '@/components/admin/question-review/admin-access-gate';
import { AdminQuestionReviewPage } from '@/components/admin/question-review/admin-question-review-page';

export default function AdminQuestionsPage() {
    return (
        <AdminAccessGate>
            <AdminQuestionReviewPage />
        </AdminAccessGate>
    );
}
