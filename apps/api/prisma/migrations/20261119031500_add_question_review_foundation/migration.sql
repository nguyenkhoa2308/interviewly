CREATE TYPE "question_review_action_enum" AS ENUM ('START_REVIEW', 'APPROVE', 'REQUEST_CHANGES', 'REJECT', 'REOPEN');

ALTER TABLE "questions"
    ADD COLUMN "approved_content_version" INTEGER,
    ADD COLUMN "approved_rubric_version" INTEGER,
    ADD CONSTRAINT "questions_approved_versions_pair_check" CHECK (
        ("approved_content_version" IS NULL) = ("approved_rubric_version" IS NULL)
        AND ("approved_content_version" IS NULL OR "approved_content_version" >= 1)
        AND ("approved_rubric_version" IS NULL OR "approved_rubric_version" >= 1)
    );

CREATE TABLE "question_review_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(), "question_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL, "action" "question_review_action_enum" NOT NULL,
    "previous_status" "question_review_status_enum" NOT NULL,
    "new_status" "question_review_status_enum" NOT NULL,
    "content_version" INTEGER NOT NULL, "rubric_version" INTEGER NOT NULL,
    "reason" TEXT, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_review_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_review_events_versions_check" CHECK ("content_version" >= 1 AND "rubric_version" >= 1),
    CONSTRAINT "question_review_events_reason_check" CHECK ("reason" IS NULL OR length(btrim("reason")) > 0)
);
CREATE INDEX "question_review_events_question_id_created_at_idx" ON "question_review_events"("question_id", "created_at" DESC);
CREATE INDEX "question_review_events_actor_user_id_created_at_idx" ON "question_review_events"("actor_user_id", "created_at" DESC);
ALTER TABLE "question_review_events" ADD CONSTRAINT "question_review_events_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "question_review_events" ADD CONSTRAINT "question_review_events_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION question_rubric_is_ready(rubric jsonb, expected_version integer)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
    total_weight integer;
    criterion_count integer;
BEGIN
    IF rubric IS NULL OR jsonb_typeof(rubric) <> 'object'
       OR rubric->>'schemaVersion' <> '1'
       OR rubric->>'evaluationMode' <> 'SEMANTIC_EVIDENCE'
       OR NULLIF(btrim(rubric->>'instructions'), '') IS NULL
       OR (rubric->>'rubricVersion')::integer <> expected_version
       OR jsonb_typeof(rubric->'criteria') <> 'array' THEN
        RETURN false;
    END IF;
    SELECT count(*), COALESCE(sum((criterion->>'weight')::integer), 0)
    INTO criterion_count, total_weight
    FROM jsonb_array_elements(rubric->'criteria') criterion
    WHERE jsonb_typeof(criterion) = 'object'
      AND NULLIF(btrim(criterion->>'key'), '') IS NOT NULL
      AND NULLIF(btrim(criterion->>'description'), '') IS NOT NULL
      AND (criterion->>'weight')::integer BETWEEN 1 AND 100;
    RETURN criterion_count = jsonb_array_length(rubric->'criteria')
       AND criterion_count > 0 AND total_weight = 100;
EXCEPTION WHEN OTHERS THEN
    RETURN false;
END; $$;

CREATE OR REPLACE FUNCTION enforce_question_review_event_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    current_question record;
    transition_is_valid boolean;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        RAISE EXCEPTION USING ERRCODE = '55000', CONSTRAINT = 'question_review_events_append_only_guard',
            MESSAGE = 'Question review events are append-only';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM "users" WHERE "id" = NEW."actor_user_id" AND "role" = 'ADMIN'
          AND "status" = 'ACTIVE' AND "deleted_at" IS NULL
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', CONSTRAINT = 'question_review_events_admin_actor_guard',
            MESSAGE = 'Question review actions require an active ADMIN actor';
    END IF;

    SELECT "id", "review_status", "content_version", "rubric_version", "external_key",
           "reference_answer", "explanation", "evaluation_rubric", "primary_topic_id"
    INTO current_question FROM "questions" WHERE "id" = NEW."question_id" FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Question does not exist'; END IF;
    IF current_question."review_status" <> NEW."previous_status"
       OR current_question."content_version" <> NEW."content_version"
       OR current_question."rubric_version" <> NEW."rubric_version" THEN
        RAISE EXCEPTION USING ERRCODE = '40001', CONSTRAINT = 'question_review_events_stale_state_guard',
            MESSAGE = 'Question review event is stale';
    END IF;

    transition_is_valid := CASE NEW."action"
        WHEN 'START_REVIEW' THEN NEW."previous_status" = 'DRAFT' AND NEW."new_status" = 'IN_REVIEW'
        WHEN 'APPROVE' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'APPROVED'
        WHEN 'REQUEST_CHANGES' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'CHANGES_REQUESTED'
        WHEN 'REJECT' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'REJECTED'
        WHEN 'REOPEN' THEN NEW."previous_status" IN ('CHANGES_REQUESTED', 'REJECTED') AND NEW."new_status" = 'IN_REVIEW'
        ELSE false END;
    IF NOT transition_is_valid THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'question_review_events_transition_guard',
            MESSAGE = 'Invalid question review transition';
    END IF;
    IF NEW."action" IN ('REQUEST_CHANGES', 'REJECT')
       AND (NEW."reason" IS NULL OR length(btrim(NEW."reason")) = 0) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'question_review_events_reason_required_guard',
            MESSAGE = 'A reason is required for this review action';
    END IF;
    IF NEW."action" = 'APPROVE' AND (
        current_question."external_key" IS NULL OR current_question."reference_answer" IS NULL
        OR current_question."explanation" IS NULL
        OR NOT question_rubric_is_ready(current_question."evaluation_rubric", current_question."rubric_version")
        OR current_question."primary_topic_id" IS NULL
        OR NOT EXISTS (SELECT 1 FROM "question_key_points" WHERE "question_id" = NEW."question_id")
        OR NOT EXISTS (SELECT 1 FROM "question_sources" WHERE "question_id" = NEW."question_id")
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'question_review_events_approval_readiness_guard',
            MESSAGE = 'Question is incomplete and cannot be approved';
    END IF;
    RETURN NEW;
END; $$;

CREATE TRIGGER question_review_events_integrity_trigger
BEFORE INSERT OR UPDATE OR DELETE ON "question_review_events"
FOR EACH ROW EXECUTE FUNCTION enforce_question_review_event_integrity();

CREATE OR REPLACE FUNCTION verify_question_review_event_applied()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "questions" WHERE "id" = NEW."question_id"
          AND "review_status" = NEW."new_status"
          AND "content_version" = NEW."content_version"
          AND "rubric_version" = NEW."rubric_version"
          AND (NEW."action" <> 'APPROVE' OR (
              "approved_content_version" = NEW."content_version"
              AND "approved_rubric_version" = NEW."rubric_version"))
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'question_review_events_application_guard',
            MESSAGE = 'Review event must be committed with its matching Question transition';
    END IF;
    RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER question_review_events_application_trigger
AFTER INSERT ON "question_review_events" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION verify_question_review_event_applied();

CREATE OR REPLACE FUNCTION enforce_question_publication_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    content_changed boolean;
    rubric_changed boolean;
    approval_invalidated boolean := false;
    expected_action "question_review_action_enum";
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW."publication_status" = 'PUBLISHED' OR NEW."review_status" <> 'DRAFT'
           OR NEW."approved_content_version" IS NOT NULL OR NEW."approved_rubric_version" IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_initial_state_guard',
                MESSAGE = 'Questions must be created in an unapproved DRAFT state';
        END IF;
        RETURN NEW;
    END IF;

    content_changed := NEW."external_key" IS DISTINCT FROM OLD."external_key"
        OR NEW."content" IS DISTINCT FROM OLD."content" OR NEW."context" IS DISTINCT FROM OLD."context"
        OR NEW."reference_answer" IS DISTINCT FROM OLD."reference_answer"
        OR NEW."explanation" IS DISTINCT FROM OLD."explanation" OR NEW."category" IS DISTINCT FROM OLD."category"
        OR NEW."topic" IS DISTINCT FROM OLD."topic" OR NEW."primary_topic_id" IS DISTINCT FROM OLD."primary_topic_id"
        OR NEW."difficulty" IS DISTINCT FROM OLD."difficulty" OR NEW."target_role" IS DISTINCT FROM OLD."target_role"
        OR NEW."experience_level" IS DISTINCT FROM OLD."experience_level";
    rubric_changed := NEW."evaluation_rubric" IS DISTINCT FROM OLD."evaluation_rubric";

    IF NEW."content_version" < OLD."content_version" OR NEW."rubric_version" < OLD."rubric_version" THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_version_monotonicity_guard',
            MESSAGE = 'Question content and rubric versions cannot decrease';
    END IF;
    IF OLD."publication_status" = 'PUBLISHED' AND (
        content_changed OR rubric_changed OR NEW."review_status" IS DISTINCT FROM OLD."review_status"
        OR NEW."content_version" IS DISTINCT FROM OLD."content_version"
        OR NEW."rubric_version" IS DISTINCT FROM OLD."rubric_version"
        OR NEW."approved_content_version" IS DISTINCT FROM OLD."approved_content_version"
        OR NEW."approved_rubric_version" IS DISTINCT FROM OLD."approved_rubric_version") THEN
        RAISE EXCEPTION USING ERRCODE = '55000', CONSTRAINT = 'questions_published_content_immutable_guard',
            MESSAGE = 'Published question content is immutable; use a reviewed revision promotion';
    END IF;

    IF OLD."publication_status" <> 'PUBLISHED' THEN
        IF (content_changed OR rubric_changed) AND NEW."content_version" <= OLD."content_version" THEN
            NEW."content_version" := OLD."content_version" + 1;
        END IF;
        IF rubric_changed AND NEW."rubric_version" <= OLD."rubric_version" THEN
            NEW."rubric_version" := OLD."rubric_version" + 1;
        END IF;
        IF (content_changed OR rubric_changed OR NEW."content_version" IS DISTINCT FROM OLD."content_version"
            OR NEW."rubric_version" IS DISTINCT FROM OLD."rubric_version")
           AND (OLD."review_status" = 'APPROVED' OR OLD."approved_content_version" IS NOT NULL
                OR OLD."approved_rubric_version" IS NOT NULL) THEN
            NEW."review_status" := 'DRAFT'; NEW."approved_content_version" := NULL;
            NEW."approved_rubric_version" := NULL; NEW."reviewed_at" := NULL; approval_invalidated := true;
        END IF;
    END IF;

    IF NEW."review_status" IS DISTINCT FROM OLD."review_status" AND NOT approval_invalidated THEN
        expected_action := CASE
            WHEN OLD."review_status" = 'DRAFT' AND NEW."review_status" = 'IN_REVIEW' THEN 'START_REVIEW'
            WHEN OLD."review_status" = 'IN_REVIEW' AND NEW."review_status" = 'APPROVED' THEN 'APPROVE'
            WHEN OLD."review_status" = 'IN_REVIEW' AND NEW."review_status" = 'CHANGES_REQUESTED' THEN 'REQUEST_CHANGES'
            WHEN OLD."review_status" = 'IN_REVIEW' AND NEW."review_status" = 'REJECTED' THEN 'REJECT'
            WHEN OLD."review_status" IN ('CHANGES_REQUESTED', 'REJECTED') AND NEW."review_status" = 'IN_REVIEW' THEN 'REOPEN'
            ELSE NULL END;
        IF expected_action IS NULL OR NOT EXISTS (
            SELECT 1 FROM "question_review_events" WHERE "question_id" = NEW."id" AND "action" = expected_action
              AND "previous_status" = OLD."review_status" AND "new_status" = NEW."review_status"
              AND "content_version" = NEW."content_version" AND "rubric_version" = NEW."rubric_version") THEN
            RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_review_transition_evidence_guard',
                MESSAGE = 'Question review transition requires matching review evidence';
        END IF;
    END IF;

    IF NEW."review_status" = 'APPROVED' THEN
        IF NEW."approved_content_version" IS DISTINCT FROM NEW."content_version"
           OR NEW."approved_rubric_version" IS DISTINCT FROM NEW."rubric_version" OR NEW."reviewed_at" IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_approval_version_guard',
                MESSAGE = 'Approved Question must bind the current content and rubric versions';
        END IF;
    ELSIF NEW."approved_content_version" IS NOT NULL OR NEW."approved_rubric_version" IS NOT NULL THEN
        RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_non_approved_version_guard',
            MESSAGE = 'Only approved Questions may retain approval versions';
    END IF;

    IF OLD."publication_status" <> 'PUBLISHED' AND NEW."publication_status" = 'PUBLISHED' THEN
        IF OLD."review_status" <> 'APPROVED' OR NEW."review_status" <> 'APPROVED'
           OR OLD."approved_content_version" IS DISTINCT FROM OLD."content_version"
           OR OLD."approved_rubric_version" IS DISTINCT FROM OLD."rubric_version"
           OR NEW."approved_content_version" IS DISTINCT FROM NEW."content_version"
           OR NEW."approved_rubric_version" IS DISTINCT FROM NEW."rubric_version"
           OR NEW."external_key" IS NULL OR NEW."reference_answer" IS NULL OR NEW."explanation" IS NULL
           OR NOT question_rubric_is_ready(NEW."evaluation_rubric", NEW."rubric_version")
           OR NEW."primary_topic_id" IS NULL OR NEW."reviewed_at" IS NULL
           OR NOT EXISTS (SELECT 1 FROM "question_key_points" WHERE "question_id" = NEW."id")
           OR NOT EXISTS (SELECT 1 FROM "question_sources" WHERE "question_id" = NEW."id")
           OR NOT EXISTS (
               SELECT 1 FROM "question_review_events" WHERE "question_id" = NEW."id" AND "action" = 'APPROVE'
                 AND "new_status" = 'APPROVED' AND "content_version" = NEW."content_version"
                 AND "rubric_version" = NEW."rubric_version"
                 AND xmin::text <> pg_current_xact_id()::text) THEN
            RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'questions_publication_transition_guard',
                MESSAGE = 'Question is not ready for publication with committed approval evidence';
        END IF;
    END IF;
    RETURN NEW;
END; $$;
