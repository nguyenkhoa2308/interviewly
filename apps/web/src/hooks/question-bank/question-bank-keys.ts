import type { QuestionListParams } from '@/types/question-bank';

export const questionBankKeys = {
    all: ['question-bank'] as const,
    lists: () => [...questionBankKeys.all, 'list'] as const,
    list: (params: QuestionListParams) =>
        [...questionBankKeys.lists(), params] as const,
    details: () => [...questionBankKeys.all, 'detail'] as const,
    detail: (id: string) => [...questionBankKeys.details(), id] as const,
    summary: () => [...questionBankKeys.all, 'summary'] as const,
    filterOptions: (topicGroup?: string) =>
        [
            ...questionBankKeys.all,
            'filter-options',
            ...(topicGroup ? [topicGroup] : []),
        ] as const,
    random: () => [...questionBankKeys.all, 'random'] as const,
    bookmarks: () => [...questionBankKeys.all, 'bookmarks'] as const,
    bookmarkMutations: () =>
        [...questionBankKeys.all, 'bookmark-mutation'] as const,
};
