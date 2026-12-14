\set ON_ERROR_STOP on

-- NOLOGIN capability roles. Login principals and secrets are provisioned
-- outside this repository and receive exactly one capability role.
DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interviewly_owner') THEN CREATE ROLE interviewly_owner NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interviewly_migrator') THEN CREATE ROLE interviewly_migrator NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interviewly_runtime') THEN CREATE ROLE interviewly_runtime NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interviewly_importer') THEN CREATE ROLE interviewly_importer NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interviewly_reviewer') THEN CREATE ROLE interviewly_reviewer NOLOGIN; END IF;
END
$roles$;

ALTER ROLE interviewly_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE interviewly_migrator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE interviewly_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE interviewly_importer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE interviewly_reviewer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

GRANT interviewly_owner TO interviewly_migrator;
