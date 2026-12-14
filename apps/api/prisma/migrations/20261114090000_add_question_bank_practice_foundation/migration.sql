CREATE TYPE "question_category_enum" AS ENUM (
    'GENERAL',
    'TECHNICAL',
    'BEHAVIORAL',
    'CODING',
    'SYSTEM_DESIGN',
    'PROJECT_EXPERIENCE'
);

CREATE TYPE "question_publication_status_enum" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "practice_attempt_status_enum" AS ENUM ('DRAFT', 'EVALUATING', 'COMPLETED', 'FAILED');

CREATE TABLE "questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "content" TEXT NOT NULL,
    "context" TEXT,
    "category" "question_category_enum" NOT NULL,
    "topic" VARCHAR(150) NOT NULL,
    "difficulty" "difficulty_enum" NOT NULL,
    "target_role" VARCHAR(150) NOT NULL,
    "experience_level" "experience_level_enum",
    "publication_status" "question_publication_status_enum" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "questions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "questions_content_not_blank_check" CHECK (length(btrim("content")) > 0),
    CONSTRAINT "questions_topic_not_blank_check" CHECK (length(btrim("topic")) > 0),
    CONSTRAINT "questions_target_role_not_blank_check" CHECK (length(btrim("target_role")) > 0),
    CONSTRAINT "questions_catalog_difficulty_check" CHECK ("difficulty" IN ('EASY', 'MEDIUM', 'HARD'))
);

CREATE TABLE "question_bookmarks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_bookmarks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "practice_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "status" "practice_attempt_status_enum" NOT NULL DEFAULT 'DRAFT',
    "answer_text" TEXT,
    "evaluation_data" JSONB,
    "evaluation_version" VARCHAR(50) NOT NULL DEFAULT 'practice-evaluation-v1',
    "score" DECIMAL(4,2),
    "failure_code" VARCHAR(100),
    "evaluation_attempt_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMPTZ(6),
    "processing_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "practice_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "practice_attempts_score_check" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= 10)),
    CONSTRAINT "practice_attempts_attempt_count_check" CHECK ("evaluation_attempt_count" >= 0),
    CONSTRAINT "practice_attempts_answer_not_blank_check" CHECK ("answer_text" IS NULL OR length(btrim("answer_text")) > 0),
    CONSTRAINT "practice_attempts_evaluation_version_not_blank_check" CHECK (length(btrim("evaluation_version")) > 0),
    CONSTRAINT "practice_attempts_lifecycle_check" CHECK (
        ("status" = 'DRAFT' AND "submitted_at" IS NULL AND "processing_at" IS NULL AND "completed_at" IS NULL AND "evaluation_data" IS NULL AND "score" IS NULL AND "failure_code" IS NULL)
        OR
        ("status" = 'EVALUATING' AND "answer_text" IS NOT NULL AND "submitted_at" IS NOT NULL AND "processing_at" IS NOT NULL AND "completed_at" IS NULL AND "evaluation_data" IS NULL AND "score" IS NULL AND "failure_code" IS NULL)
        OR
        ("status" = 'COMPLETED' AND "answer_text" IS NOT NULL AND "submitted_at" IS NOT NULL AND "completed_at" IS NOT NULL AND "evaluation_data" IS NOT NULL AND "score" IS NOT NULL AND "failure_code" IS NULL)
        OR
        ("status" = 'FAILED' AND "answer_text" IS NOT NULL AND "submitted_at" IS NOT NULL AND "completed_at" IS NOT NULL AND "evaluation_data" IS NULL AND "score" IS NULL AND "failure_code" IS NOT NULL)
    )
);

CREATE INDEX "questions_publication_status_created_at_idx" ON "questions"("publication_status", "created_at" DESC);
CREATE INDEX "questions_publication_status_category_difficulty_idx" ON "questions"("publication_status", "category", "difficulty");
CREATE INDEX "questions_publication_status_target_role_idx" ON "questions"("publication_status", "target_role");
CREATE INDEX "questions_publication_status_topic_idx" ON "questions"("publication_status", "topic");

CREATE UNIQUE INDEX "question_bookmarks_user_id_question_id_key" ON "question_bookmarks"("user_id", "question_id");
CREATE INDEX "question_bookmarks_user_id_created_at_idx" ON "question_bookmarks"("user_id", "created_at" DESC);
CREATE INDEX "question_bookmarks_question_id_idx" ON "question_bookmarks"("question_id");

CREATE INDEX "practice_attempts_user_id_updated_at_idx" ON "practice_attempts"("user_id", "updated_at" DESC);
CREATE INDEX "practice_attempts_user_id_status_updated_at_idx" ON "practice_attempts"("user_id", "status", "updated_at" DESC);
CREATE INDEX "practice_attempts_question_id_created_at_idx" ON "practice_attempts"("question_id", "created_at" DESC);
CREATE INDEX "practice_attempts_status_processing_at_idx" ON "practice_attempts"("status", "processing_at");

ALTER TABLE "question_bookmarks"
    ADD CONSTRAINT "question_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "question_bookmarks_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "practice_attempts"
    ADD CONSTRAINT "practice_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "practice_attempts_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
