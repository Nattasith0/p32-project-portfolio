export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.special_case_delegations (
      event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      user_id UUID REFERENCES p32.users (user_id),
      assigned_by UUID NOT NULL REFERENCES p32.users (user_id),
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX special_case_delegations_project_idx ON p32.special_case_delegations (project_id, event_id DESC);
    CREATE INDEX special_case_delegations_recipient_idx ON p32.special_case_delegations (user_id, project_id);

    CREATE TABLE p32.special_cases (
      case_id UUID PRIMARY KEY,
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      kind TEXT NOT NULL CHECK (kind IN ('withdrawal', 'incomplete', 'member_change', 'topic_change', 'other')),
      reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      evidence BYTEA NOT NULL CHECK (octet_length(evidence) BETWEEN 9 AND 5242880)
    );
    CREATE INDEX special_cases_project_idx ON p32.special_cases (project_id, case_id);

    CREATE TABLE p32.special_case_decisions (
      case_id UUID PRIMARY KEY REFERENCES p32.special_cases (case_id),
      outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'declined', 'withdrawn')),
      authority TEXT NOT NULL CHECK (char_length(btrim(authority)) BETWEEN 1 AND 200),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      evidence BYTEA NOT NULL CHECK (octet_length(evidence) BETWEEN 9 AND 5242880)
    );

    REVOKE ALL ON TABLE p32.special_case_delegations, p32.special_cases, p32.special_case_decisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.special_case_recorder(p_project UUID)
      RETURNS UUID LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $recorder$
      SELECT user_id FROM p32.special_case_delegations WHERE project_id = p_project ORDER BY event_id DESC LIMIT 1;
    $recorder$;

    CREATE FUNCTION p32.can_record_special_case(p_actor UUID, p_project UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project))
        OR (
          p_actor = p32.special_case_recorder(p_project) AND EXISTS (
            SELECT 1 FROM p32.users AS account JOIN p32.user_roles AS role USING (user_id)
            WHERE account.user_id = p_actor AND account.is_active AND account.email_verified_at IS NOT NULL
              AND role.role_code IN ('advisor', 'examiner')
          )
        ) IS TRUE;
    $scope$;

    CREATE FUNCTION p32.list_special_case_projects(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $projects$
      WITH manageable AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, 'course_manager', NULL)
      ), accessible AS (
        SELECT project_id, TRUE AS "canDelegate" FROM manageable
        UNION ALL
        SELECT project_id, FALSE AS "canDelegate" FROM (
          SELECT DISTINCT project_id FROM p32.special_case_delegations WHERE user_id = p_actor
        ) AS grants
        WHERE NOT EXISTS (SELECT 1 FROM manageable WHERE manageable.project_id = grants.project_id)
          AND p32.can_record_special_case(p_actor, grants.project_id)
      )
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "projectId"), '[]'::JSONB)
      FROM (
        SELECT project.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode",
          accessible."canDelegate"
        FROM accessible JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        WHERE p_after IS NULL OR project.project_id > p_after
        ORDER BY project.project_id LIMIT 21
      ) AS page;
    $projects$;

    CREATE FUNCTION p32.list_special_cases(p_actor UUID, p_project UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT jsonb_build_object(
        'recorder', (
          SELECT username FROM p32.users WHERE user_id = p32.special_case_recorder(p_project)
            AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project))
        ),
        'cases', COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "caseId") FROM (
          SELECT item.case_id AS "caseId", item.kind, item.reason, item.recorded_at AS "recordedAt",
            author.display_name AS "recordedBy",
            CASE WHEN decision.case_id IS NOT NULL THEN jsonb_build_object(
              'outcome', decision.outcome, 'authority', decision.authority, 'note', decision.note,
              'recordedAt', decision.recorded_at, 'recordedBy', decider.display_name
            ) END AS decision
          FROM p32.special_cases AS item
          JOIN p32.users AS author ON author.user_id = item.recorded_by
          LEFT JOIN p32.special_case_decisions AS decision USING (case_id)
          LEFT JOIN p32.users AS decider ON decider.user_id = decision.recorded_by
          WHERE item.project_id = p_project AND (p_after IS NULL OR item.case_id > p_after)
          ORDER BY item.case_id LIMIT 21
        ) AS page), '[]'::JSONB)
      )
      WHERE p_project IS NOT NULL AND p32.can_record_special_case(p_actor, p_project);
    $list$;

    CREATE FUNCTION p32.set_special_case_recorder(p_actor UUID, p_project UUID, p_username TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $delegate$
    DECLARE recorder UUID;
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project)
      ) THEN RETURN 'not_found'; END IF;
      PERFORM project_id FROM p32.projects WHERE project_id = p_project FOR UPDATE;
      IF NOT EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project)) THEN RETURN 'not_found'; END IF;

      IF p_username IS NOT NULL THEN
        SELECT account.user_id INTO recorder FROM p32.users AS account
        WHERE account.username = p_username AND account.is_active AND account.email_verified_at IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code IN ('advisor', 'examiner')
          );
        IF NOT FOUND THEN RETURN 'invalid'; END IF;
      END IF;
      IF p32.special_case_recorder(p_project) IS DISTINCT FROM recorder THEN
        INSERT INTO p32.special_case_delegations (project_id, user_id, assigned_by) VALUES (p_project, recorder, p_actor);
      END IF;
      RETURN 'saved';
    END;
    $delegate$;

    CREATE FUNCTION p32.create_special_case(p_actor UUID, p_project UUID, p_case UUID, p_kind TEXT, p_reason TEXT, p_evidence BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $create$
    BEGIN
      IF p_project IS NULL OR NOT p32.can_record_special_case(p_actor, p_project) THEN RETURN 'not_found'; END IF;
      PERFORM project_id FROM p32.projects WHERE project_id = p_project FOR UPDATE;
      IF NOT p32.can_record_special_case(p_actor, p_project) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.special_cases (case_id, project_id, kind, reason, recorded_by, evidence)
      VALUES (p_case, p_project, p_kind, btrim(p_reason), p_actor, p_evidence) ON CONFLICT (case_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      IF EXISTS (
        SELECT 1 FROM p32.special_cases WHERE case_id = p_case AND project_id = p_project AND recorded_by = p_actor
          AND kind = p_kind AND reason = btrim(p_reason) AND evidence = p_evidence
      ) THEN RETURN 'replayed'; END IF;
      RETURN 'conflict';
    END;
    $create$;

    CREATE FUNCTION p32.record_special_case_decision(p_actor UUID, p_case UUID, p_outcome TEXT, p_authority TEXT, p_note TEXT, p_evidence BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $decision$
    DECLARE target_project UUID;
    BEGIN
      SELECT project_id INTO target_project FROM p32.special_cases WHERE case_id = p_case;
      IF NOT FOUND OR NOT p32.can_record_special_case(p_actor, target_project) THEN RETURN 'not_found'; END IF;
      PERFORM project_id FROM p32.projects WHERE project_id = target_project FOR UPDATE;
      IF NOT p32.can_record_special_case(p_actor, target_project) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.special_case_decisions (case_id, outcome, authority, note, recorded_by, evidence)
      VALUES (p_case, p_outcome, btrim(p_authority), btrim(p_note), p_actor, p_evidence) ON CONFLICT (case_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $decision$;

    CREATE FUNCTION p32.get_special_case_pdf(p_actor UUID, p_case UUID, p_decision BOOLEAN)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT CASE WHEN p_decision THEN decision.evidence ELSE item.evidence END
      FROM p32.special_cases AS item LEFT JOIN p32.special_case_decisions AS decision USING (case_id)
      WHERE item.case_id = p_case AND p32.can_record_special_case(p_actor, item.project_id);
    $pdf$;

    REVOKE ALL ON FUNCTION p32.special_case_recorder(UUID), p32.can_record_special_case(UUID, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.list_special_case_projects(UUID, UUID), p32.list_special_cases(UUID, UUID, UUID),
      p32.set_special_case_recorder(UUID, UUID, TEXT), p32.create_special_case(UUID, UUID, UUID, TEXT, TEXT, BYTEA),
      p32.record_special_case_decision(UUID, UUID, TEXT, TEXT, TEXT, BYTEA), p32.get_special_case_pdf(UUID, UUID, BOOLEAN)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_special_case_projects(UUID, UUID), p32.list_special_cases(UUID, UUID, UUID),
      p32.set_special_case_recorder(UUID, UUID, TEXT), p32.create_special_case(UUID, UUID, UUID, TEXT, TEXT, BYTEA),
      p32.record_special_case_decision(UUID, UUID, TEXT, TEXT, TEXT, BYTEA), p32.get_special_case_pdf(UUID, UUID, BOOLEAN) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.special_cases, p32.special_case_decisions, p32.special_case_delegations IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.special_cases) OR EXISTS (SELECT 1 FROM p32.special_case_delegations) THEN
        RAISE EXCEPTION 'Special cases or delegations exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.list_special_case_projects(UUID, UUID), p32.list_special_cases(UUID, UUID, UUID),
      p32.set_special_case_recorder(UUID, UUID, TEXT), p32.create_special_case(UUID, UUID, UUID, TEXT, TEXT, BYTEA),
      p32.record_special_case_decision(UUID, UUID, TEXT, TEXT, TEXT, BYTEA), p32.get_special_case_pdf(UUID, UUID, BOOLEAN),
      p32.can_record_special_case(UUID, UUID), p32.special_case_recorder(UUID);
    DROP TABLE p32.special_case_decisions, p32.special_cases, p32.special_case_delegations RESTRICT;
  `)
}
