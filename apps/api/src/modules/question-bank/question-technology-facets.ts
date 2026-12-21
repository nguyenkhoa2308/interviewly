import type { Prisma } from '../../generated/prisma/client';

// Classify catalog metadata only. Mixed taxonomy groups require explicit question keys.
function technology(
    value: string,
    label: string,
    topicKeys: string[],
    questionKeys: string[] = [],
): {
    value: string;
    label: string;
    topicKeys: string[];
    questionKeys: string[];
    where: Prisma.QuestionWhereInput;
} {
    return {
        value,
        label,
        topicKeys,
        questionKeys,
        where: {
            OR: [
                ...(topicKeys.length
                    ? [{ primaryTopic: { key: { in: topicKeys } } }]
                    : []),
                ...(questionKeys.length
                    ? [{ externalKey: { in: questionKeys } }]
                    : []),
            ],
        },
    };
}

export const questionTechnologies = [
    technology(
        'angular',
        'Angular',
        [],
        ['broad.vue-angular.angular-signals.001'],
    ),
    technology('cpp', 'C++', [], ['broad.systems-memory.cpp-raii.001']),
    technology('dotnet', '.NET', ['broad.dotnet']),
    technology(
        'flutter',
        'Flutter',
        [],
        ['broad.mobile-development.flutter-widget-state.001'],
    ),
    technology('git', 'Git', [], ['broad.git-cicd.git-merge-rebase.001']),
    technology('go', 'Go', ['broad.golang']),
    technology('html-css', 'HTML & CSS', ['broad.web-platform']),
    technology('http', 'HTTP & Web', ['web.fundamentals']),
    technology(
        'graphql',
        'GraphQL',
        [],
        ['broad.api-architecture.graphql-n-plus-one.001'],
    ),
    technology('java', 'Java', [], ['broad.java-kotlin.hash-equals.001']),
    technology(
        'javascript',
        'JavaScript',
        ['broad.javascript-advanced'],
        [
            'javascript.closure-state.001',
            'javascript.event-loop-ordering.001',
            'javascript.async-search-race.001',
        ],
    ),
    technology(
        'kotlin',
        'Kotlin',
        [],
        ['broad.java-kotlin.kotlin-coroutine-scope.001'],
    ),
    technology('kubernetes', 'Kubernetes', ['broad.cloud-kubernetes']),
    technology(
        'nodejs',
        'Node.js',
        ['broad.node-streams'],
        ['node.event-loop-blocking.001'],
    ),
    technology('postgresql', 'PostgreSQL', [
        'database.postgresql',
        'broad.postgres-concurrency',
    ]),
    technology('python', 'Python', ['broad.python-core']),
    technology('react', 'React', ['react.core', 'broad.react-state']),
    technology('redis', 'Redis', [], ['broad.nosql-caching.redis-ttl.001']),
    technology('rust', 'Rust', [], ['broad.systems-memory.rust-ownership.001']),
    technology(
        'typescript',
        'TypeScript',
        ['broad.typescript-advanced'],
        ['typescript.narrowing-unions.001'],
    ),
    technology('vue', 'Vue.js', [], ['broad.vue-angular.vue-reactivity.001']),
];

export function technologiesForQuestion(question: {
    primaryTopic: { key: string } | null;
    externalKey: string | null;
}) {
    return questionTechnologies.filter(
        ({ topicKeys, questionKeys }) =>
            (question.primaryTopic &&
                topicKeys.includes(question.primaryTopic.key)) ||
            (question.externalKey &&
                questionKeys.includes(question.externalKey)),
    );
}
