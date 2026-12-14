ALTER TABLE "questions"
    DROP CONSTRAINT "questions_publication_readiness_check";

CREATE OR REPLACE FUNCTION enforce_question_publication_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    content_changed boolean;
    rubric_changed boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW."publication_status" = 'PUBLISHED' THEN
            RAISE EXCEPTION USING
                ERRCODE = '23514',
                CONSTRAINT = 'questions_publication_transition_guard',
                MESSAGE = 'Questions must be created unpublished and published through the guarded transition';
        END IF;
        RETURN NEW;
    END IF;

    content_changed :=
        NEW."external_key" IS DISTINCT FROM OLD."external_key"
        OR NEW."content" IS DISTINCT FROM OLD."content"
        OR NEW."context" IS DISTINCT FROM OLD."context"
        OR NEW."reference_answer" IS DISTINCT FROM OLD."reference_answer"
        OR NEW."explanation" IS DISTINCT FROM OLD."explanation"
        OR NEW."category" IS DISTINCT FROM OLD."category"
        OR NEW."topic" IS DISTINCT FROM OLD."topic"
        OR NEW."primary_topic_id" IS DISTINCT FROM OLD."primary_topic_id"
        OR NEW."difficulty" IS DISTINCT FROM OLD."difficulty"
        OR NEW."target_role" IS DISTINCT FROM OLD."target_role"
        OR NEW."experience_level" IS DISTINCT FROM OLD."experience_level";
    rubric_changed :=
        NEW."evaluation_rubric" IS DISTINCT FROM OLD."evaluation_rubric";

    IF NEW."content_version" < OLD."content_version"
       OR NEW."rubric_version" < OLD."rubric_version" THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'questions_version_monotonicity_guard',
            MESSAGE = 'Question content and rubric versions cannot decrease';
    END IF;

    IF OLD."publication_status" = 'PUBLISHED' AND (
        content_changed
        OR rubric_changed
        OR NEW."review_status" IS DISTINCT FROM OLD."review_status"
        OR NEW."content_version" IS DISTINCT FROM OLD."content_version"
        OR NEW."rubric_version" IS DISTINCT FROM OLD."rubric_version"
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '55000',
            CONSTRAINT = 'questions_published_content_immutable_guard',
            MESSAGE = 'Published question content is immutable; use a reviewed revision promotion';
    END IF;

    IF OLD."publication_status" <> 'PUBLISHED' THEN
        IF (content_changed OR rubric_changed)
           AND NEW."content_version" <= OLD."content_version" THEN
            NEW."content_version" := OLD."content_version" + 1;
        END IF;
        IF rubric_changed AND NEW."rubric_version" <= OLD."rubric_version" THEN
            NEW."rubric_version" := OLD."rubric_version" + 1;
        END IF;
    END IF;

    IF OLD."publication_status" <> 'PUBLISHED'
       AND NEW."publication_status" = 'PUBLISHED' THEN
        IF NEW."review_status" <> 'APPROVED'
           OR NEW."external_key" IS NULL
           OR NEW."reference_answer" IS NULL
           OR NEW."explanation" IS NULL
           OR NEW."evaluation_rubric" IS NULL
           OR NEW."primary_topic_id" IS NULL
           OR NEW."reviewed_at" IS NULL
           OR NOT EXISTS (
               SELECT 1 FROM "question_key_points"
               WHERE "question_id" = NEW."id"
           )
           OR NOT EXISTS (
               SELECT 1 FROM "question_sources"
               WHERE "question_id" = NEW."id"
           ) THEN
            RAISE EXCEPTION USING
                ERRCODE = '23514',
                CONSTRAINT = 'questions_publication_transition_guard',
                MESSAGE = 'Question is not ready for publication';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER questions_publication_integrity_trigger
BEFORE INSERT OR UPDATE ON "questions"
FOR EACH ROW
EXECUTE FUNCTION enforce_question_publication_integrity();

CREATE OR REPLACE FUNCTION enforce_question_child_mutations(question_ids uuid[])
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    locked_question record;
BEGIN
    FOR locked_question IN
        SELECT "id", "publication_status"
        FROM "questions"
        WHERE "id" = ANY(question_ids)
        ORDER BY "id"
        FOR UPDATE
    LOOP
        IF locked_question."publication_status" = 'PUBLISHED' THEN
            RAISE EXCEPTION USING
                ERRCODE = '55000',
                CONSTRAINT = 'questions_published_children_immutable_guard',
                MESSAGE = 'Published question key points and sources are immutable';
        END IF;
    END LOOP;

    UPDATE "questions"
    SET "content_version" = "content_version" + 1,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "id" = ANY(question_ids);
END;
$$;

CREATE OR REPLACE FUNCTION guard_question_children_after_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM enforce_question_child_mutations(
        ARRAY(SELECT DISTINCT "question_id" FROM new_rows ORDER BY "question_id")
    );
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION guard_question_children_after_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM enforce_question_child_mutations(
        ARRAY(
            SELECT DISTINCT "question_id"
            FROM (
                SELECT old_row."question_id"
                FROM old_rows old_row
                JOIN new_rows new_row USING ("id")
                WHERE to_jsonb(old_row) IS DISTINCT FROM to_jsonb(new_row)
                UNION
                SELECT new_row."question_id"
                FROM old_rows old_row
                JOIN new_rows new_row USING ("id")
                WHERE to_jsonb(old_row) IS DISTINCT FROM to_jsonb(new_row)
            ) affected_rows
            ORDER BY "question_id"
        )
    );
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION guard_question_children_after_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM enforce_question_child_mutations(
        ARRAY(SELECT DISTINCT "question_id" FROM old_rows ORDER BY "question_id")
    );
    RETURN NULL;
END;
$$;

CREATE TRIGGER question_key_points_integrity_after_insert
AFTER INSERT ON "question_key_points"
REFERENCING NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_insert();
CREATE TRIGGER question_key_points_integrity_after_update
AFTER UPDATE ON "question_key_points"
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_update();
CREATE TRIGGER question_key_points_integrity_after_delete
AFTER DELETE ON "question_key_points"
REFERENCING OLD TABLE AS old_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_delete();

CREATE TRIGGER question_sources_integrity_after_insert
AFTER INSERT ON "question_sources"
REFERENCING NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_insert();
CREATE TRIGGER question_sources_integrity_after_update
AFTER UPDATE ON "question_sources"
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_update();
CREATE TRIGGER question_sources_integrity_after_delete
AFTER DELETE ON "question_sources"
REFERENCING OLD TABLE AS old_rows
FOR EACH STATEMENT EXECUTE FUNCTION guard_question_children_after_delete();
