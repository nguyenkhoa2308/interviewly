ALTER TABLE "practice_attempts" ADD COLUMN "question_snapshot" JSONB;

CREATE FUNCTION prevent_practice_snapshot_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.question_snapshot IS DISTINCT FROM OLD.question_snapshot
       OR (OLD.question_snapshot IS NOT NULL AND
           ROW(NEW.user_id, NEW.question_id, NEW.question_revision_id,
               NEW.question_content_version, NEW.question_rubric_version, NEW.answer_text)
           IS DISTINCT FROM
           ROW(OLD.user_id, OLD.question_id, OLD.question_revision_id,
               OLD.question_content_version, OLD.question_rubric_version, OLD.answer_text)) THEN
        RAISE EXCEPTION 'Practice question snapshot and its provenance are immutable'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER practice_attempt_snapshot_immutable
BEFORE UPDATE ON "practice_attempts"
FOR EACH ROW EXECUTE FUNCTION prevent_practice_snapshot_update();
