CREATE TYPE "question_revision_review_action_enum" AS ENUM (
    'START_REVIEW', 'APPROVE', 'REQUEST_CHANGES', 'REJECT', 'RESUBMIT'
);

ALTER TABLE "question_review_events"
    ALTER COLUMN "action" DROP NOT NULL,
    ADD COLUMN "revision_action" "question_revision_review_action_enum",
    ADD COLUMN "revision_version" INTEGER;

ALTER TABLE "question_review_events"
    DROP CONSTRAINT "question_review_events_target_check",
    ADD CONSTRAINT "question_review_events_revision_version_check"
        CHECK ("revision_version" IS NULL OR "revision_version" >= 1),
    ADD CONSTRAINT "question_review_events_target_check" CHECK (
        ("target" = 'QUESTION' AND "revision_id" IS NULL
            AND "action" IS NOT NULL AND "revision_action" IS NULL
            AND "revision_version" IS NULL)
        OR
        ("target" = 'REVISION' AND "revision_id" IS NOT NULL
            AND "action" IS NULL AND "revision_action" IS NOT NULL
            AND "revision_version" IS NOT NULL)
    );

CREATE UNIQUE INDEX "question_review_events_revision_transition_key"
    ON "question_review_events"(
        "revision_id", "revision_version", "revision_action",
        "previous_status", "new_status"
    ) WHERE "target" = 'REVISION';

CREATE OR REPLACE FUNCTION question_revision_actor_is_active_admin(actor_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public."users"
        WHERE "id" = actor_id AND "role" = 'ADMIN'
          AND "status" = 'ACTIVE' AND "deleted_at" IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION enforce_question_review_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    current_question record;
    current_revision record;
    transition_is_valid boolean;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        RAISE EXCEPTION USING ERRCODE = '55000',
            CONSTRAINT = 'question_review_events_append_only_guard',
            MESSAGE = 'Question review events are append-only';
    END IF;

    IF NOT question_revision_actor_is_active_admin(NEW."actor_user_id") THEN
        RAISE EXCEPTION USING ERRCODE = '42501',
            CONSTRAINT = 'question_review_events_admin_actor_guard',
            MESSAGE = 'Question review actions require an active ADMIN actor';
    END IF;

    -- Both target types take locks in the same order: Question, then Revision.
    SELECT "id", "review_status", "content_version", "rubric_version",
           "external_key", "reference_answer", "explanation",
           "evaluation_rubric", "primary_topic_id"
    INTO current_question
    FROM "questions"
    WHERE "id" = NEW."question_id"
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Question does not exist';
    END IF;

    IF NEW."target" = 'QUESTION' THEN
        IF current_question."review_status" <> NEW."previous_status"
           OR current_question."content_version" <> NEW."content_version"
           OR current_question."rubric_version" <> NEW."rubric_version" THEN
            RAISE EXCEPTION USING ERRCODE = '40001',
                CONSTRAINT = 'question_review_events_stale_state_guard',
                MESSAGE = 'Question review event is stale';
        END IF;

        transition_is_valid := CASE NEW."action"
            WHEN 'START_REVIEW' THEN NEW."previous_status" = 'DRAFT' AND NEW."new_status" = 'IN_REVIEW'
            WHEN 'APPROVE' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'APPROVED'
            WHEN 'REQUEST_CHANGES' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'CHANGES_REQUESTED'
            WHEN 'REJECT' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'REJECTED'
            WHEN 'REOPEN' THEN NEW."previous_status" IN ('CHANGES_REQUESTED', 'REJECTED') AND NEW."new_status" = 'IN_REVIEW'
            ELSE false
        END;
        IF NOT transition_is_valid THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_review_events_transition_guard',
                MESSAGE = 'Invalid question review transition';
        END IF;
        IF NEW."action" IN ('REQUEST_CHANGES', 'REJECT')
           AND (NEW."reason" IS NULL OR length(btrim(NEW."reason")) = 0) THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_review_events_reason_required_guard',
                MESSAGE = 'A reason is required for this review action';
        END IF;
        IF NEW."action" = 'APPROVE' AND (
            current_question."external_key" IS NULL
            OR current_question."reference_answer" IS NULL
            OR current_question."explanation" IS NULL
            OR NOT question_rubric_is_ready(
                current_question."evaluation_rubric",
                current_question."rubric_version"
            )
            OR current_question."primary_topic_id" IS NULL
            OR NOT EXISTS (
                SELECT 1 FROM "question_key_points"
                WHERE "question_id" = NEW."question_id"
            )
            OR NOT EXISTS (
                SELECT 1 FROM "question_sources"
                WHERE "question_id" = NEW."question_id"
            )
        ) THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_review_events_approval_readiness_guard',
                MESSAGE = 'Question is incomplete and cannot be approved';
        END IF;
        RETURN NEW;
    END IF;

    SELECT * INTO current_revision
    FROM "question_revisions"
    WHERE "id" = NEW."revision_id" AND "question_id" = NEW."question_id"
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = '23503',
            CONSTRAINT = 'question_review_events_revision_target_guard',
            MESSAGE = 'Question revision does not exist for this Question';
    END IF;
    IF current_revision."kind" <> 'PROPOSAL' THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_review_events_revision_kind_guard',
            MESSAGE = 'Only revision proposals can be reviewed';
    END IF;
    IF current_revision."revision_status"::text <> NEW."previous_status"::text
       OR current_revision."content_version" <> NEW."content_version"
       OR current_revision."rubric_version" <> NEW."rubric_version"
       OR current_revision."revision_version" <> NEW."revision_version" THEN
        RAISE EXCEPTION USING ERRCODE = '40001',
            CONSTRAINT = 'question_review_events_revision_stale_state_guard',
            MESSAGE = 'Question revision review event is stale';
    END IF;

    transition_is_valid := CASE NEW."revision_action"
        WHEN 'START_REVIEW' THEN NEW."previous_status" = 'DRAFT' AND NEW."new_status" = 'IN_REVIEW'
        WHEN 'APPROVE' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'APPROVED'
        WHEN 'REQUEST_CHANGES' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'CHANGES_REQUESTED'
        WHEN 'REJECT' THEN NEW."previous_status" = 'IN_REVIEW' AND NEW."new_status" = 'REJECTED'
        WHEN 'RESUBMIT' THEN NEW."previous_status" = 'CHANGES_REQUESTED' AND NEW."new_status" = 'IN_REVIEW'
        ELSE false
    END;
    IF NOT transition_is_valid THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_review_events_revision_transition_guard',
            MESSAGE = 'Invalid Question revision review transition';
    END IF;
    IF NEW."revision_action" IN ('REQUEST_CHANGES', 'REJECT')
       AND (NEW."reason" IS NULL OR length(btrim(NEW."reason")) = 0) THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_review_events_reason_required_guard',
            MESSAGE = 'A reason is required for this revision review action';
    END IF;
    IF NEW."revision_action" = 'APPROVE' AND (
        NULLIF(btrim(current_revision."external_key"), '') IS NULL
        OR NULLIF(btrim(current_revision."content"), '') IS NULL
        OR NULLIF(btrim(current_revision."reference_answer"), '') IS NULL
        OR NULLIF(btrim(current_revision."explanation"), '') IS NULL
        OR NULLIF(btrim(current_revision."primary_topic_key"), '') IS NULL
        OR NOT question_rubric_is_ready(
            current_revision."evaluation_rubric",
            current_revision."rubric_version"
        )
        OR jsonb_typeof(current_revision."key_points_snapshot") <> 'array'
        OR jsonb_array_length(current_revision."key_points_snapshot") = 0
        OR jsonb_typeof(current_revision."sources_snapshot") <> 'array'
        OR jsonb_array_length(current_revision."sources_snapshot") = 0
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_review_events_revision_approval_readiness_guard',
            MESSAGE = 'Question revision is incomplete and cannot be approved';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION verify_question_review_event_applied()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF NEW."target" = 'QUESTION' THEN
        IF NOT EXISTS (
            SELECT 1 FROM "questions"
            WHERE "id" = NEW."question_id"
              AND "review_status" = NEW."new_status"
              AND "content_version" = NEW."content_version"
              AND "rubric_version" = NEW."rubric_version"
              AND (NEW."action" <> 'APPROVE' OR (
                  "approved_content_version" = NEW."content_version"
                  AND "approved_rubric_version" = NEW."rubric_version"))
        ) THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_review_events_application_guard',
                MESSAGE = 'Review event must be committed with its matching Question transition';
        END IF;
        RETURN NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "question_revisions"
        WHERE "id" = NEW."revision_id"
          AND "question_id" = NEW."question_id"
          AND "revision_status"::text = NEW."new_status"::text
          AND "revision_version" = NEW."revision_version"
          AND (NEW."revision_action" <> 'APPROVE'
               OR "approved_revision_version" = NEW."revision_version")
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_review_events_revision_application_guard',
            MESSAGE = 'Review event must be committed with its matching revision transition';
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_question_revision_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    content_changed boolean;
    status_changed boolean;
    expected_action "question_revision_review_action_enum";
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION USING ERRCODE = '55000',
            CONSTRAINT = 'question_revisions_delete_guard',
            MESSAGE = 'Question revision history cannot be deleted';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW."kind" <> 'PROPOSAL'
           OR NEW."revision_status" <> 'DRAFT'
           OR NEW."revision_version" <> 1
           OR NEW."approved_revision_version" IS NOT NULL
           OR NEW."promoted_at" IS NOT NULL
           OR NEW."created_by_user_id" IS DISTINCT FROM NEW."updated_by_user_id"
           OR NOT question_revision_actor_is_active_admin(NEW."created_by_user_id")
           OR NOT EXISTS (
               SELECT 1 FROM "questions"
               WHERE "id" = NEW."question_id"
                 AND "publication_status" = 'PUBLISHED'
                 AND "published_revision_id" IS NOT NULL
           ) THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_initial_state_guard',
                MESSAGE = 'Revision proposals must start as actor-owned DRAFTs for a published Question';
        END IF;
        RETURN NEW;
    END IF;

    IF OLD."kind" <> 'PROPOSAL' OR OLD."revision_status" IN ('BASELINE', 'PROMOTED') THEN
        RAISE EXCEPTION USING ERRCODE = '55000',
            CONSTRAINT = 'question_revisions_immutable_snapshot_guard',
            MESSAGE = 'Historical Question revision snapshots are immutable';
    END IF;
    IF OLD."revision_status" IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION USING ERRCODE = '55000',
            CONSTRAINT = 'question_revisions_terminal_state_guard',
            MESSAGE = 'Approved and rejected Question revisions are immutable';
    END IF;
    IF NEW."id" IS DISTINCT FROM OLD."id"
       OR NEW."question_id" IS DISTINCT FROM OLD."question_id"
       OR NEW."kind" IS DISTINCT FROM OLD."kind"
       OR NEW."revision_number" IS DISTINCT FROM OLD."revision_number"
       OR NEW."base_content_version" IS DISTINCT FROM OLD."base_content_version"
       OR NEW."base_rubric_version" IS DISTINCT FROM OLD."base_rubric_version"
       OR NEW."content_version" IS DISTINCT FROM OLD."content_version"
       OR NEW."rubric_version" IS DISTINCT FROM OLD."rubric_version"
       OR NEW."created_by_user_id" IS DISTINCT FROM OLD."created_by_user_id"
       OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
       OR NEW."verified_at" IS DISTINCT FROM OLD."verified_at"
       OR NEW."promoted_at" IS DISTINCT FROM OLD."promoted_at" THEN
        RAISE EXCEPTION USING ERRCODE = '55000',
            CONSTRAINT = 'question_revisions_identity_guard',
            MESSAGE = 'Question revision identity and provenance are immutable';
    END IF;

    content_changed := NEW."external_key" IS DISTINCT FROM OLD."external_key"
        OR NEW."content" IS DISTINCT FROM OLD."content"
        OR NEW."context" IS DISTINCT FROM OLD."context"
        OR NEW."reference_answer" IS DISTINCT FROM OLD."reference_answer"
        OR NEW."explanation" IS DISTINCT FROM OLD."explanation"
        OR NEW."category" IS DISTINCT FROM OLD."category"
        OR NEW."topic" IS DISTINCT FROM OLD."topic"
        OR NEW."primary_topic_key" IS DISTINCT FROM OLD."primary_topic_key"
        OR NEW."primary_topic_name" IS DISTINCT FROM OLD."primary_topic_name"
        OR NEW."difficulty" IS DISTINCT FROM OLD."difficulty"
        OR NEW."target_role" IS DISTINCT FROM OLD."target_role"
        OR NEW."experience_level" IS DISTINCT FROM OLD."experience_level"
        OR NEW."evaluation_rubric" IS DISTINCT FROM OLD."evaluation_rubric"
        OR NEW."key_points_snapshot" IS DISTINCT FROM OLD."key_points_snapshot"
        OR NEW."sources_snapshot" IS DISTINCT FROM OLD."sources_snapshot";
    status_changed := NEW."revision_status" IS DISTINCT FROM OLD."revision_status";

    IF content_changed THEN
        IF OLD."revision_status" NOT IN ('DRAFT', 'CHANGES_REQUESTED')
           OR status_changed THEN
            RAISE EXCEPTION USING ERRCODE = '55000',
                CONSTRAINT = 'question_revisions_content_state_guard',
                MESSAGE = 'Question revision content is not editable in this lifecycle state';
        END IF;
        IF NEW."revision_version" IS DISTINCT FROM OLD."revision_version"
           OR NEW."approved_revision_version" IS NOT NULL
           OR NOT question_revision_actor_is_active_admin(NEW."updated_by_user_id") THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_content_version_guard',
                MESSAGE = 'Revision edits require a valid actor and database-managed version';
        END IF;
        NEW."revision_version" := OLD."revision_version" + 1;
    ELSIF NEW."revision_version" IS DISTINCT FROM OLD."revision_version" THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            CONSTRAINT = 'question_revisions_revision_version_guard',
            MESSAGE = 'revisionVersion changes only when revision content changes';
    END IF;

    IF status_changed THEN
        IF content_changed
           OR OLD."revision_status" IN ('APPROVED', 'REJECTED', 'PROMOTED')
           OR NEW."revision_status" = 'PROMOTED'
           OR NOT question_revision_actor_is_active_admin(NEW."updated_by_user_id") THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_transition_guard',
                MESSAGE = 'Invalid or unauthorized Question revision transition';
        END IF;
        expected_action := CASE
            WHEN OLD."revision_status" = 'DRAFT' AND NEW."revision_status" = 'IN_REVIEW' THEN 'START_REVIEW'
            WHEN OLD."revision_status" = 'IN_REVIEW' AND NEW."revision_status" = 'APPROVED' THEN 'APPROVE'
            WHEN OLD."revision_status" = 'IN_REVIEW' AND NEW."revision_status" = 'CHANGES_REQUESTED' THEN 'REQUEST_CHANGES'
            WHEN OLD."revision_status" = 'IN_REVIEW' AND NEW."revision_status" = 'REJECTED' THEN 'REJECT'
            WHEN OLD."revision_status" = 'CHANGES_REQUESTED' AND NEW."revision_status" = 'IN_REVIEW' THEN 'RESUBMIT'
            ELSE NULL
        END;
        IF expected_action IS NULL OR NOT EXISTS (
            SELECT 1 FROM "question_review_events"
            WHERE "target" = 'REVISION'
              AND "question_id" = NEW."question_id"
              AND "revision_id" = NEW."id"
              AND "actor_user_id" = NEW."updated_by_user_id"
              AND "revision_action" = expected_action
              AND "previous_status"::text = OLD."revision_status"::text
              AND "new_status"::text = NEW."revision_status"::text
              AND "content_version" = NEW."content_version"
              AND "rubric_version" = NEW."rubric_version"
              AND "revision_version" = NEW."revision_version"
              AND xmin::text = pg_current_xact_id()::text
        ) THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_transition_evidence_guard',
                MESSAGE = 'Revision transition requires new matching review evidence';
        END IF;
        IF NEW."revision_status" = 'APPROVED' THEN
            IF NEW."approved_revision_version" IS DISTINCT FROM NEW."revision_version"
               OR NEW."reviewed_at" IS NULL THEN
                RAISE EXCEPTION USING ERRCODE = '23514',
                    CONSTRAINT = 'question_revisions_approval_version_guard',
                    MESSAGE = 'Approved revision must bind its exact current version';
            END IF;
        ELSIF NEW."approved_revision_version" IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_non_approved_version_guard',
                MESSAGE = 'Only approved revisions may retain approval binding';
        END IF;
    ELSE
        IF NEW."approved_revision_version" IS DISTINCT FROM OLD."approved_revision_version"
           OR NEW."reviewed_at" IS DISTINCT FROM OLD."reviewed_at" THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_decision_metadata_guard',
                MESSAGE = 'Revision decision metadata changes only with lifecycle transitions';
        END IF;
        IF NOT content_changed
           AND NEW."updated_by_user_id" IS DISTINCT FROM OLD."updated_by_user_id" THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                CONSTRAINT = 'question_revisions_updated_actor_guard',
                MESSAGE = 'Revision update actor requires a content or lifecycle change';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER question_revisions_lifecycle_integrity_trigger
BEFORE INSERT OR UPDATE OR DELETE ON "question_revisions"
FOR EACH ROW EXECUTE FUNCTION enforce_question_revision_integrity();
