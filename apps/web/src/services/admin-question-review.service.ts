import { getData, postData } from '@/lib/api-client';
import { normalizeApiError } from '@/lib/api-error';
import type { ApiSuccessResponse } from '@/types/api';
import type {
    AdminQuestionDetail,
    AdminQuestionListParams,
    AdminQuestionMutationResult,
    AdminQuestionPage,
    PublishQuestionCommand,
    ReviewQuestionCommand,
} from '@/types/admin-question-review';

export function serializeAdminQuestionParams(
    params: AdminQuestionListParams,
): string {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') query.set(key, String(value));
    });
    return query.toString();
}

export async function getAdminQuestions(params: AdminQuestionListParams) {
    try {
        const response = await getData<ApiSuccessResponse<AdminQuestionPage>>(
            `/admin/questions?${serializeAdminQuestionParams(params)}`,
        );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function getAdminQuestion(id: string) {
    try {
        const response = await getData<ApiSuccessResponse<AdminQuestionDetail>>(
            `/admin/questions/${id}`,
        );
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function reviewAdminQuestion(
    id: string,
    command: ReviewQuestionCommand,
) {
    try {
        const response = await postData<
            ApiSuccessResponse<AdminQuestionMutationResult>
        >(`/admin/questions/${id}/review`, command);
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function publishAdminQuestion(
    id: string,
    command: PublishQuestionCommand,
) {
    try {
        const response = await postData<
            ApiSuccessResponse<AdminQuestionMutationResult>
        >(`/admin/questions/${id}/publish`, command);
        return response.data;
    } catch (error) {
        throw normalizeApiError(error);
    }
}
