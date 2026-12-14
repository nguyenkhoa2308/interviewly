CREATE TYPE "question_review_status_enum" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED');

CREATE TABLE "question_topics" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(), "key" VARCHAR(180) NOT NULL,
    "name" VARCHAR(150) NOT NULL, "parent_id" UUID, "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_topics_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_topics_key_not_blank_check" CHECK (length(btrim("key")) > 0),
    CONSTRAINT "question_topics_name_not_blank_check" CHECK (length(btrim("name")) > 0),
    CONSTRAINT "question_topics_no_self_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id")
);
CREATE UNIQUE INDEX "question_topics_key_key" ON "question_topics"("key");
CREATE INDEX "question_topics_parent_id_sort_order_key_idx" ON "question_topics"("parent_id", "sort_order", "key");
CREATE INDEX "question_topics_is_active_sort_order_key_idx" ON "question_topics"("is_active", "sort_order", "key");
ALTER TABLE "question_topics" ADD CONSTRAINT "question_topics_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "question_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "questions"
    ADD COLUMN "external_key" VARCHAR(180), ADD COLUMN "reference_answer" TEXT,
    ADD COLUMN "explanation" TEXT, ADD COLUMN "primary_topic_id" UUID,
    ADD COLUMN "review_status" "question_review_status_enum" NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN "content_version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "rubric_version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "evaluation_rubric" JSONB, ADD COLUMN "reviewed_at" TIMESTAMPTZ(6),
    ADD COLUMN "verified_at" TIMESTAMPTZ(6),
    ADD CONSTRAINT "questions_content_version_check" CHECK ("content_version" >= 1),
    ADD CONSTRAINT "questions_rubric_version_check" CHECK ("rubric_version" >= 1),
    ADD CONSTRAINT "questions_external_key_not_blank_check" CHECK ("external_key" IS NULL OR length(btrim("external_key")) > 0),
    ADD CONSTRAINT "questions_reference_answer_not_blank_check" CHECK ("reference_answer" IS NULL OR length(btrim("reference_answer")) > 0),
    ADD CONSTRAINT "questions_explanation_not_blank_check" CHECK ("explanation" IS NULL OR length(btrim("explanation")) > 0);
CREATE UNIQUE INDEX "questions_external_key_key" ON "questions"("external_key");
CREATE INDEX "questions_primary_topic_id_idx" ON "questions"("primary_topic_id");
CREATE INDEX "questions_review_status_publication_status_idx" ON "questions"("review_status", "publication_status");
ALTER TABLE "questions" ADD CONSTRAINT "questions_primary_topic_id_fkey" FOREIGN KEY ("primary_topic_id") REFERENCES "question_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Legacy published rows are not backfilled with invented catalog metadata. NOT
-- VALID preserves them while enforcing this invariant for future inserts/updates.
ALTER TABLE "questions" ADD CONSTRAINT "questions_publication_readiness_check"
    CHECK ("publication_status" <> 'PUBLISHED' OR (
        "review_status" = 'APPROVED' AND "external_key" IS NOT NULL
        AND "reference_answer" IS NOT NULL AND "explanation" IS NOT NULL
        AND "evaluation_rubric" IS NOT NULL
    )) NOT VALID;

CREATE TABLE "question_key_points" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(), "question_id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL, "description" TEXT NOT NULL, "sort_order" INTEGER NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_key_points_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_key_points_key_not_blank_check" CHECK (length(btrim("key")) > 0),
    CONSTRAINT "question_key_points_description_not_blank_check" CHECK (length(btrim("description")) > 0),
    CONSTRAINT "question_key_points_sort_order_check" CHECK ("sort_order" >= 0)
);
CREATE UNIQUE INDEX "question_key_points_question_id_key_key" ON "question_key_points"("question_id", "key");
CREATE UNIQUE INDEX "question_key_points_question_id_sort_order_key" ON "question_key_points"("question_id", "sort_order");
ALTER TABLE "question_key_points" ADD CONSTRAINT "question_key_points_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "question_sources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(), "question_id" UUID NOT NULL,
    "url" VARCHAR(2048) NOT NULL, "title" VARCHAR(300) NOT NULL,
    "publisher" VARCHAR(200), "source_type" VARCHAR(80) NOT NULL,
    "license" VARCHAR(120), "accessed_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_sources_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_sources_url_not_blank_check" CHECK (length(btrim("url")) > 0),
    CONSTRAINT "question_sources_title_not_blank_check" CHECK (length(btrim("title")) > 0),
    CONSTRAINT "question_sources_type_not_blank_check" CHECK (length(btrim("source_type")) > 0)
);
CREATE UNIQUE INDEX "question_sources_question_id_url_key" ON "question_sources"("question_id", "url");
ALTER TABLE "question_sources" ADD CONSTRAINT "question_sources_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "question_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(), "question_id" UUID NOT NULL,
    "content_version" INTEGER NOT NULL, "rubric_version" INTEGER NOT NULL,
    "external_key" VARCHAR(180) NOT NULL, "content" TEXT NOT NULL, "context" TEXT,
    "reference_answer" TEXT NOT NULL, "explanation" TEXT NOT NULL, "category" "question_category_enum" NOT NULL,
    "topic" VARCHAR(150) NOT NULL, "primary_topic_key" VARCHAR(180) NOT NULL, "primary_topic_name" VARCHAR(150) NOT NULL,
    "difficulty" "difficulty_enum" NOT NULL, "target_role" VARCHAR(150) NOT NULL,
    "experience_level" "experience_level_enum", "evaluation_rubric" JSONB NOT NULL,
    "key_points_snapshot" JSONB NOT NULL, "sources_snapshot" JSONB NOT NULL,
    "review_status" "question_review_status_enum" NOT NULL DEFAULT 'DRAFT',
    "reviewed_at" TIMESTAMPTZ(6), "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_revisions_content_version_check" CHECK ("content_version" >= 1),
    CONSTRAINT "question_revisions_rubric_version_check" CHECK ("rubric_version" >= 1),
    CONSTRAINT "question_revisions_content_not_blank_check" CHECK (length(btrim("content")) > 0),
    CONSTRAINT "question_revisions_topic_not_blank_check" CHECK (length(btrim("topic")) > 0),
    CONSTRAINT "question_revisions_target_role_not_blank_check" CHECK (length(btrim("target_role")) > 0),
    CONSTRAINT "question_revisions_key_points_array_check" CHECK (jsonb_typeof("key_points_snapshot") = 'array'),
    CONSTRAINT "question_revisions_sources_array_check" CHECK (jsonb_typeof("sources_snapshot") = 'array'),
    CONSTRAINT "question_revisions_catalog_difficulty_check" CHECK ("difficulty" IN ('EASY', 'MEDIUM', 'HARD'))
);
CREATE UNIQUE INDEX "question_revisions_question_id_content_version_key" ON "question_revisions"("question_id", "content_version");
CREATE INDEX "question_revisions_question_id_review_status_created_at_idx" ON "question_revisions"("question_id", "review_status", "created_at" DESC);
ALTER TABLE "question_revisions" ADD CONSTRAINT "question_revisions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "practice_attempts"
    ADD COLUMN "question_content_version" INTEGER,
    ADD COLUMN "question_rubric_version" INTEGER,
    ADD CONSTRAINT "practice_attempts_question_content_version_check" CHECK ("question_content_version" IS NULL OR "question_content_version" >= 1),
    ADD CONSTRAINT "practice_attempts_question_rubric_version_check" CHECK ("question_rubric_version" IS NULL OR "question_rubric_version" >= 1);
