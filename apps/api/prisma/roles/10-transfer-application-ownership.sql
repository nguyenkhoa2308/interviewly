\set ON_ERROR_STOP on

-- Run as the current schema owner. This allowlist intentionally avoids
-- REASSIGN OWNED and all system objects.
ALTER SCHEMA public OWNER TO interviewly_owner;

ALTER TABLE IF EXISTS public._prisma_migrations OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.users OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.oauth_accounts OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.sessions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.password_reset_tokens OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.user_preferences OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.user_settings OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.skills OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.user_skills OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.email_verifications OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.cvs OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.cv_versions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.cv_analyses OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.job_descriptions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.jd_analyses OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.cv_jd_matches OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.interviews OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.interview_plans OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.interview_sessions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.interview_evaluations OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.interview_turns OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.questions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_topics OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_key_points OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_sources OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_revisions OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_review_events OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.question_bookmarks OWNER TO interviewly_owner;
ALTER TABLE IF EXISTS public.practice_attempts OWNER TO interviewly_owner;

DO $ownership$
DECLARE
    object_name text;
BEGIN
    FOREACH object_name IN ARRAY ARRAY[
        'user_role_enum', 'user_status_enum', 'oauth_provider_enum',
        'experience_level_enum', 'interview_goal_enum', 'learning_style_enum',
        'content_preference_enum', 'language_enum', 'interview_type_enum',
        'difficulty_enum', 'feedback_detail_enum', 'interviewer_style_enum',
        'skill_level_enum', 'theme_enum', 'interaction_mode_enum',
        'cv_processing_status_enum', 'cv_analysis_status_enum',
        'jd_analysis_status_enum', 'cv_jd_match_status_enum',
        'interview_status_enum', 'interview_plan_status_enum',
        'interview_evaluation_status_enum', 'question_category_enum',
        'question_publication_status_enum', 'question_review_status_enum',
        'question_review_action_enum', 'question_revision_kind_enum',
        'question_revision_status_enum', 'question_review_target_enum',
        'question_revision_review_action_enum',
        'practice_attempt_status_enum',
        'evaluation_confidence_enum', 'evaluation_level_assessment_enum'
    ] LOOP
        IF to_regtype('public.' || object_name) IS NOT NULL THEN
            EXECUTE format('ALTER TYPE public.%I OWNER TO interviewly_owner', object_name);
        END IF;
    END LOOP;

    FOREACH object_name IN ARRAY ARRAY[
        'enforce_question_child_mutations(uuid[])',
        'enforce_question_publication_integrity()',
        'guard_question_children_after_delete()',
        'guard_question_children_after_insert()',
        'guard_question_children_after_update()',
        'question_rubric_is_ready(jsonb,integer)',
        'enforce_question_review_event_integrity()',
        'verify_question_review_event_applied()',
        'guard_immutable_question_revision_snapshots()',
        'question_revision_actor_is_active_admin(uuid)',
        'enforce_question_revision_integrity()'
    ] LOOP
        IF to_regprocedure('public.' || object_name) IS NOT NULL THEN
            EXECUTE format('ALTER FUNCTION public.%s OWNER TO interviewly_owner', object_name);
        END IF;
    END LOOP;
END
$ownership$;
