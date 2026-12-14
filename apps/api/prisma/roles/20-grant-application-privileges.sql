\set ON_ERROR_STOP on

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO interviewly_runtime, interviewly_importer, interviewly_reviewer;

-- UserRole is deliberately absent from INSERT/UPDATE grants.
GRANT SELECT, DELETE ON TABLE public.users TO interviewly_runtime;
GRANT INSERT (id, email, password_hash, full_name, avatar_url,
    email_verified_at, onboarding_completed_at, status, created_at, updated_at,
    deleted_at) ON public.users TO interviewly_runtime;
GRANT UPDATE (email, password_hash, full_name, avatar_url,
    email_verified_at, onboarding_completed_at, status, updated_at, deleted_at)
    ON public.users TO interviewly_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.oauth_accounts, public.sessions, public.password_reset_tokens,
    public.user_preferences, public.user_settings, public.skills,
    public.user_skills, public.email_verifications, public.cvs,
    public.cv_versions, public.cv_analyses, public.job_descriptions,
    public.jd_analyses, public.cv_jd_matches, public.interviews,
    public.interview_plans, public.interview_sessions,
    public.interview_evaluations, public.interview_turns
TO interviewly_runtime;

GRANT SELECT ON TABLE
    public.questions, public.question_topics, public.question_key_points,
    public.question_sources, public.question_revisions,
    public.question_review_events
TO interviewly_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.question_bookmarks, public.practice_attempts
TO interviewly_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.questions, public.question_topics, public.question_key_points,
    public.question_sources
TO interviewly_importer;
GRANT SELECT ON TABLE public.question_revisions, public.question_review_events
TO interviewly_importer;
GRANT EXECUTE ON FUNCTION public.enforce_question_child_mutations(uuid[])
TO interviewly_importer;
GRANT EXECUTE ON FUNCTION public.question_rubric_is_ready(jsonb, integer)
TO interviewly_importer;

GRANT SELECT ON TABLE public.users, public.questions, public.question_topics,
    public.question_key_points, public.question_sources,
    public.question_revisions, public.question_review_events
TO interviewly_reviewer;
GRANT INSERT ON TABLE public.question_review_events TO interviewly_reviewer;
GRANT UPDATE (review_status, publication_status, reviewed_at,
    approved_content_version, approved_rubric_version, updated_at)
ON public.questions TO interviewly_reviewer;
GRANT UPDATE (revision_status, approved_revision_version, reviewed_at,
    updated_by_user_id, updated_at)
ON public.question_revisions TO interviewly_reviewer;
GRANT EXECUTE ON FUNCTION public.question_rubric_is_ready(jsonb, integer)
TO interviewly_reviewer;
GRANT EXECUTE ON FUNCTION public.question_revision_actor_is_active_admin(uuid)
TO interviewly_reviewer;

-- Future objects remain private until a migration grants them deliberately.
ALTER DEFAULT PRIVILEGES FOR ROLE interviewly_owner IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE interviewly_owner IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE interviewly_owner IN SCHEMA public
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
