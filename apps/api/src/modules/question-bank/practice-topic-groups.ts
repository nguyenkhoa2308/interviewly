import type { Prisma } from '../../generated/prisma/client';

// Practice groups use stable catalog keys; the actual counts come from visible questions.
export const practiceTopicGroups = {
    frontend: {
        label: 'Frontend & Web',
        topics: [
            'web.fundamentals',
            'javascript.typescript',
            'react.core',
            'broad.web-platform',
            'broad.javascript-advanced',
            'broad.typescript-advanced',
            'broad.react-state',
            'broad.vue-angular',
        ],
    },
    backend: {
        label: 'Backend & API',
        topics: [
            'node.backend-api',
            'broad.networking',
            'broad.node-streams',
            'broad.python-core',
            'broad.java-kotlin',
            'broad.dotnet',
            'broad.golang',
            'broad.api-architecture',
        ],
    },
    data: {
        label: 'Cơ sở dữ liệu & AI',
        topics: [
            'database.postgresql',
            'broad.sql-data-modeling',
            'broad.postgres-concurrency',
            'broad.nosql-caching',
            'broad.data-engineering',
            'broad.machine-learning-ai',
        ],
    },
    algorithms: {
        label: 'Thuật toán & nền tảng',
        topics: [
            'dsa.fundamentals',
            'broad.data-structures',
            'broad.algorithms-graphs',
            'broad.systems-memory',
        ],
    },
    architecture: {
        label: 'Kiến trúc & DevOps',
        topics: [
            'broad.cloud-kubernetes',
            'broad.distributed-systems',
            'broad.git-cicd',
            'broad.observability-sre',
            'broad.software-architecture',
        ],
    },
    quality: {
        label: 'Kiểm thử & bảo mật',
        topics: ['broad.application-security', 'broad.software-testing'],
    },
    platforms: {
        label: 'Mobile, Game & IoT',
        topics: [
            'broad.mobile-development',
            'broad.game-engineering',
            'broad.embedded-iot',
        ],
    },
    behavioral: {
        label: 'Phỏng vấn hành vi',
        topics: ['behavioral.engineering'],
    },
    other: { label: 'Chủ đề khác', topics: [] },
} satisfies Record<string, { label: string; topics: string[] }>;

export type PracticeTopicGroup = keyof typeof practiceTopicGroups;
export const practiceTopicGroupKeys = Object.keys(
    practiceTopicGroups,
) as PracticeTopicGroup[];
const groupByTopic = new Map(
    practiceTopicGroupKeys.flatMap((group) =>
        practiceTopicGroups[group].topics.map((key) => [key, group] as const),
    ),
);
export const groupedTopicKeys = [...groupByTopic.keys()];

export function practiceGroupForTopic(key: string | null): PracticeTopicGroup {
    return (key ? groupByTopic.get(key) : undefined) ?? 'other';
}

export function practiceTopicGroupWhere(
    group: PracticeTopicGroup,
): Prisma.QuestionWhereInput {
    if (group === 'other') {
        return {
            NOT: { primaryTopic: { is: { key: { in: groupedTopicKeys } } } },
        };
    }
    return {
        primaryTopic: {
            is: { key: { in: practiceTopicGroups[group].topics } },
        },
    };
}
