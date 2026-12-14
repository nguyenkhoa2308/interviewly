\set ON_ERROR_STOP on

DO $verify$
DECLARE
    role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY[
        'interviewly_owner', 'interviewly_migrator', 'interviewly_runtime',
        'interviewly_importer', 'interviewly_reviewer'
    ] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_roles WHERE rolname = role_name
              AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
              AND NOT rolcanlogin
        ) THEN
            RAISE EXCEPTION 'Role % is missing or unsafe', role_name;
        END IF;
    END LOOP;

    IF has_schema_privilege('interviewly_runtime', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'Runtime must not create schema objects';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm', 'S')
          AND c.relname <> '_prisma_migrations'
          AND pg_get_userbyid(c.relowner) <> 'interviewly_owner'
    ) THEN
        RAISE EXCEPTION 'An application relation is not owned by interviewly_owner';
    END IF;
    IF NOT pg_has_role('interviewly_migrator', 'interviewly_owner', 'MEMBER') THEN
        RAISE EXCEPTION 'Migrator cannot assume the owner capability';
    END IF;
    IF has_column_privilege('interviewly_runtime', 'public.users', 'role', 'UPDATE')
       OR has_column_privilege('interviewly_runtime', 'public.users', 'role', 'INSERT') THEN
        RAISE EXCEPTION 'Runtime can elevate UserRole';
    END IF;
    IF has_column_privilege('interviewly_reviewer', 'public.questions', 'content', 'UPDATE')
       OR has_column_privilege('interviewly_reviewer', 'public.questions', 'evaluation_rubric', 'UPDATE')
       OR has_column_privilege('interviewly_reviewer', 'public.questions', 'verified_at', 'UPDATE') THEN
        RAISE EXCEPTION 'Reviewer can mutate catalog content';
    END IF;
    IF has_column_privilege('interviewly_reviewer', 'public.question_revisions', 'content', 'UPDATE')
       OR has_column_privilege('interviewly_reviewer', 'public.question_revisions', 'evaluation_rubric', 'UPDATE')
       OR has_column_privilege('interviewly_reviewer', 'public.question_revisions', 'kind', 'UPDATE')
       OR has_column_privilege('interviewly_reviewer', 'public.question_revisions', 'revision_number', 'UPDATE') THEN
        RAISE EXCEPTION 'Reviewer can mutate revision snapshot content or identity';
    END IF;
    IF has_table_privilege('interviewly_runtime', 'public.question_review_events', 'INSERT,UPDATE,DELETE')
       OR has_table_privilege('interviewly_reviewer', 'public.question_review_events', 'UPDATE,DELETE') THEN
        RAISE EXCEPTION 'Review event grants are not append-only';
    END IF;
    IF NOT has_table_privilege('interviewly_reviewer', 'public.question_review_events', 'INSERT')
       OR NOT has_column_privilege('interviewly_reviewer', 'public.questions', 'review_status', 'UPDATE')
       OR NOT has_column_privilege('interviewly_reviewer', 'public.question_revisions', 'revision_status', 'UPDATE') THEN
        RAISE EXCEPTION 'Reviewer workflow grants are incomplete';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL aclexplode(
            COALESCE(c.relacl, acldefault(CASE WHEN c.relkind = 'S' THEN 'S'::"char" ELSE 'r'::"char" END, c.relowner))
        ) acl
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm', 'S')
          AND acl.grantee = 0
          AND acl.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
    ) THEN
        RAISE EXCEPTION 'PUBLIC retains application data privileges';
    END IF;
END
$verify$;

SELECT 'role isolation verified' AS result;
