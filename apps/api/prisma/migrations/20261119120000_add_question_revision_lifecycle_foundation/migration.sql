CREATE TYPE "question_revision_kind_enum" AS ENUM ('LEGACY_SNAPSHOT', 'PUBLISHED_BASELINE', 'PROPOSAL');
CREATE TYPE "question_revision_status_enum" AS ENUM ('BASELINE', 'DRAFT', 'IN_REVIEW', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'PROMOTED');
CREATE TYPE "question_review_target_enum" AS ENUM ('QUESTION', 'REVISION');

ALTER TABLE "question_revisions" ALTER COLUMN "review_status" DROP DEFAULT;
ALTER TABLE "question_revisions" RENAME COLUMN "review_status" TO "revision_status";
ALTER TABLE "question_revisions"
    ALTER COLUMN "revision_status" TYPE "question_revision_status_enum" USING "revision_status"::text::"question_revision_status_enum",
    ALTER COLUMN "revision_status" SET DEFAULT 'DRAFT',
    ADD COLUMN "kind" "question_revision_kind_enum" NOT NULL DEFAULT 'LEGACY_SNAPSHOT',
    ADD COLUMN "revision_number" INTEGER,
    ADD COLUMN "base_content_version" INTEGER,
    ADD COLUMN "base_rubric_version" INTEGER,
    ADD COLUMN "revision_version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "approved_revision_version" INTEGER,
    ADD COLUMN "created_by_user_id" UUID,
    ADD COLUMN "updated_by_user_id" UUID,
    ADD COLUMN "promoted_at" TIMESTAMPTZ(6);

WITH numbered AS (
    SELECT "id", row_number() OVER (PARTITION BY "question_id" ORDER BY "created_at", "id") AS number
    FROM "question_revisions"
)
UPDATE "question_revisions" revision SET "revision_number" = numbered.number
FROM numbered WHERE revision."id" = numbered."id";

ALTER TABLE "question_revisions"
    ALTER COLUMN "revision_number" SET NOT NULL,
    ADD CONSTRAINT "question_revisions_revision_number_check" CHECK ("revision_number" >= 0),
    ADD CONSTRAINT "question_revisions_revision_version_check" CHECK ("revision_version" >= 1),
    ADD CONSTRAINT "question_revisions_base_versions_check" CHECK (("base_content_version" IS NULL AND "base_rubric_version" IS NULL) OR ("base_content_version" >= 1 AND "base_rubric_version" >= 1)),
    ADD CONSTRAINT "question_revisions_provenance_check" CHECK (
        "kind" = 'LEGACY_SNAPSHOT'
        OR ("kind" = 'PUBLISHED_BASELINE' AND "revision_status" = 'BASELINE' AND "revision_number" = 0
            AND "base_content_version" = "content_version" AND "base_rubric_version" = "rubric_version"
            AND "approved_revision_version" IS NULL AND "created_by_user_id" IS NULL
            AND "updated_by_user_id" IS NULL AND "promoted_at" IS NULL)
        OR ("kind" = 'PROPOSAL' AND "revision_status" <> 'BASELINE' AND "revision_number" >= 1
            AND "base_content_version" IS NOT NULL AND "base_rubric_version" IS NOT NULL
            AND "created_by_user_id" IS NOT NULL AND "updated_by_user_id" IS NOT NULL)
    ),
    ADD CONSTRAINT "question_revisions_approval_binding_check" CHECK (
        CASE WHEN "kind" = 'PROPOSAL' AND "revision_status" IN ('APPROVED', 'PROMOTED')
             THEN "approved_revision_version" = "revision_version"
             WHEN "kind" = 'PROPOSAL' THEN "approved_revision_version" IS NULL ELSE true END
    ),
    ADD CONSTRAINT "question_revisions_promoted_at_check" CHECK (
        "kind" <> 'PROPOSAL' OR (("revision_status" = 'PROMOTED') = ("promoted_at" IS NOT NULL))
    );

DROP INDEX "question_revisions_question_id_content_version_key";
DROP INDEX "question_revisions_question_id_review_status_created_at_idx";
CREATE UNIQUE INDEX "question_revisions_question_id_revision_number_key" ON "question_revisions"("question_id", "revision_number");
CREATE UNIQUE INDEX "question_revisions_question_id_id_key" ON "question_revisions"("question_id", "id");
CREATE INDEX "question_revisions_question_id_revision_status_created_at_idx" ON "question_revisions"("question_id", "revision_status", "created_at" DESC);
CREATE INDEX "question_revisions_created_by_user_id_idx" ON "question_revisions"("created_by_user_id");
CREATE INDEX "question_revisions_updated_by_user_id_idx" ON "question_revisions"("updated_by_user_id");
CREATE UNIQUE INDEX "question_revisions_one_active_proposal_per_question" ON "question_revisions"("question_id")
    WHERE "kind" = 'PROPOSAL' AND "revision_status" IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'CHANGES_REQUESTED');
CREATE UNIQUE INDEX "question_revisions_published_version_identity_key" ON "question_revisions"("question_id", "content_version", "rubric_version")
    WHERE "revision_status" IN ('BASELINE', 'PROMOTED');

ALTER TABLE "question_revisions"
    ADD CONSTRAINT "question_revisions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "question_revisions_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only complete, approval-bound published rows receive a baseline. Incomplete
-- legacy rows remain unbound instead of receiving invented metadata or actors.
INSERT INTO "question_revisions" (
    "question_id", "content_version", "rubric_version", "kind", "revision_status", "revision_number",
    "base_content_version", "base_rubric_version", "revision_version", "external_key", "content", "context",
    "reference_answer", "explanation", "category", "topic", "primary_topic_key", "primary_topic_name",
    "difficulty", "target_role", "experience_level", "evaluation_rubric", "key_points_snapshot",
    "sources_snapshot", "reviewed_at", "verified_at"
)
SELECT question."id", question."content_version", question."rubric_version", 'PUBLISHED_BASELINE', 'BASELINE', 0,
    question."content_version", question."rubric_version", 1, question."external_key", question."content", question."context",
    question."reference_answer", question."explanation", question."category", question."topic", topic."key", topic."name",
    question."difficulty", question."target_role", question."experience_level", question."evaluation_rubric",
    (SELECT jsonb_agg(jsonb_build_object('key', point."key", 'description', point."description", 'sortOrder', point."sort_order", 'isRequired', point."is_required") ORDER BY point."sort_order") FROM "question_key_points" point WHERE point."question_id" = question."id"),
    (SELECT jsonb_agg(jsonb_build_object('url', source."url", 'title', source."title", 'publisher', source."publisher", 'sourceType', source."source_type", 'license', source."license", 'accessedAt', source."accessed_at") ORDER BY source."url") FROM "question_sources" source WHERE source."question_id" = question."id"),
    question."reviewed_at", question."verified_at"
FROM "questions" question JOIN "question_topics" topic ON topic."id" = question."primary_topic_id"
WHERE question."publication_status" = 'PUBLISHED' AND question."review_status" = 'APPROVED'
  AND question."approved_content_version" = question."content_version" AND question."approved_rubric_version" = question."rubric_version"
  AND question."external_key" IS NOT NULL AND question."reference_answer" IS NOT NULL AND question."explanation" IS NOT NULL
  AND question_rubric_is_ready(question."evaluation_rubric", question."rubric_version")
  AND EXISTS (SELECT 1 FROM "question_key_points" point WHERE point."question_id" = question."id")
  AND EXISTS (SELECT 1 FROM "question_sources" source WHERE source."question_id" = question."id")
  AND NOT EXISTS (SELECT 1 FROM "question_revisions" existing WHERE existing."question_id" = question."id" AND existing."revision_number" = 0);

ALTER TABLE "questions" ADD COLUMN "published_revision_id" UUID;
CREATE UNIQUE INDEX "questions_published_revision_id_key" ON "questions"("published_revision_id");
CREATE UNIQUE INDEX "questions_id_published_revision_id_key" ON "questions"("id", "published_revision_id");
UPDATE "questions" question SET "published_revision_id" = revision."id"
FROM "question_revisions" revision WHERE revision."question_id" = question."id" AND revision."kind" = 'PUBLISHED_BASELINE';
ALTER TABLE "questions" ADD CONSTRAINT "questions_published_revision_same_question_fkey"
    FOREIGN KEY ("id", "published_revision_id") REFERENCES "question_revisions"("question_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "practice_attempts" ADD COLUMN "question_revision_id" UUID,
    ADD CONSTRAINT "practice_attempts_question_revision_same_question_fkey"
    FOREIGN KEY ("question_id", "question_revision_id") REFERENCES "question_revisions"("question_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX "practice_attempts_question_revision_id_idx" ON "practice_attempts"("question_revision_id");

ALTER TABLE "question_review_events"
    ADD COLUMN "target" "question_review_target_enum" NOT NULL DEFAULT 'QUESTION',
    ADD COLUMN "revision_id" UUID,
    ADD CONSTRAINT "question_review_events_target_check" CHECK (("target" = 'QUESTION' AND "revision_id" IS NULL) OR ("target" = 'REVISION' AND "revision_id" IS NOT NULL)),
    ADD CONSTRAINT "question_review_events_revision_same_question_fkey"
    FOREIGN KEY ("question_id", "revision_id") REFERENCES "question_revisions"("question_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX "question_review_events_revision_id_created_at_idx" ON "question_review_events"("revision_id", "created_at" DESC);

CREATE OR REPLACE FUNCTION guard_immutable_question_revision_snapshots() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."kind" = 'PUBLISHED_BASELINE' OR OLD."revision_status" = 'PROMOTED' THEN
        RAISE EXCEPTION USING ERRCODE = '55000', CONSTRAINT = 'question_revisions_immutable_snapshot_guard', MESSAGE = 'Published Question revision snapshots are immutable';
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER question_revisions_immutable_snapshot_trigger BEFORE UPDATE OR DELETE ON "question_revisions"
FOR EACH ROW EXECUTE FUNCTION guard_immutable_question_revision_snapshots();
