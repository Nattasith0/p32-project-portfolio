export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.continuation_requests (
      request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      version_number INTEGER NOT NULL CHECK (version_number > 0),
      title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(submitted_at)),
      form_pdf BYTEA NOT NULL CHECK (octet_length(form_pdf) BETWEEN 9 AND 5242880),
      UNIQUE (project_id, version_number)
    );

    CREATE TABLE p32.continuation_decisions (
      request_id UUID PRIMARY KEY REFERENCES p32.continuation_requests (request_id),
      outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'changes_requested', 'withdrawal_recommended')),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(recorded_at)),
      evidence_pdf BYTEA NOT NULL CHECK (octet_length(evidence_pdf) BETWEEN 9 AND 5242880)
    );

    REVOKE ALL ON TABLE p32.continuation_requests, p32.continuation_decisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.continuation_projects(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (project_id UUID)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT project.project_id
      FROM p32.projects AS project
      JOIN p32.users AS actor ON actor.user_id = p_actor
      JOIN p32.user_roles AS role ON role.user_id = p_actor AND role.role_code = p_role
      WHERE (p_project IS NULL OR project.project_id = p_project)
        AND actor.is_active AND actor.email_verified_at IS NOT NULL
        AND (
          (p_role = 'student' AND EXISTS (
            SELECT 1 FROM p32.project_participants AS member
            WHERE member.project_id = project.project_id AND member.user_id = p_actor
              AND member.relationship = 'student'
          ))
          OR (p_role = 'course_manager' AND EXISTS (
            SELECT 1 FROM p32.course_manager_assignments AS assignment
            WHERE assignment.course_offering_id = project.course_offering_id AND assignment.user_id = p_actor
          ))
        );
    $scope$;

    CREATE FUNCTION p32.list_continuation_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(decision.outcome, 'submitted') AS status, decision.note,
          decision.recorded_at AS "recordedAt"
        FROM allowed_projects AS allowed
        JOIN p32.continuation_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        LEFT JOIN p32.continuation_decisions AS decision USING (request_id)
        WHERE p_after IS NULL OR EXISTS (
          SELECT 1
          FROM p32.continuation_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after AND CASE WHEN p_project IS NOT NULL
            THEN req.version_number < cursor.version_number
            ELSE (req.submitted_at, req.request_id) < (cursor.submitted_at, cursor.request_id)
          END
        )
        ORDER BY CASE WHEN p_project IS NOT NULL THEN req.version_number END DESC,
          req.submitted_at DESC, req.request_id DESC
        LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY
          CASE WHEN p_project IS NOT NULL THEN "versionNumber" END DESC, "submittedAt" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    CREATE FUNCTION p32.get_continuation_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_evidence BOOLEAN)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT CASE WHEN p_evidence THEN decision.evidence_pdf ELSE req.form_pdf END
      FROM p32.continuation_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
      LEFT JOIN p32.continuation_decisions AS decision USING (request_id)
      WHERE req.request_id = p_request;
    $file$;

    CREATE FUNCTION p32.submit_continuation_request(p_actor UUID, p_project UUID, p_previous UUID, p_title TEXT, p_pdf BYTEA)
      RETURNS TABLE (result TEXT, saved_id UUID, saved_version INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE
      latest RECORD;
      new_id UUID;
      new_version INTEGER;
    BEGIN
      PERFORM project.project_id FROM p32.projects AS project
      JOIN p32.continuation_projects(p_actor, 'student', p_project) AS scope USING (project_id)
      WHERE project.project_id = p_project FOR UPDATE OF project;
      IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project)) THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      SELECT req.request_id, req.version_number, decision.outcome INTO latest
      FROM p32.continuation_requests AS req
      LEFT JOIN p32.continuation_decisions AS decision USING (request_id)
      WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1;

      IF (p_previous IS DISTINCT FROM latest.request_id)
        OR (latest.request_id IS NOT NULL AND latest.outcome IS DISTINCT FROM 'changes_requested') THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      INSERT INTO p32.continuation_requests AS req (project_id, version_number, title, submitted_by, form_pdf)
      VALUES (p_project, COALESCE(latest.version_number, 0) + 1, p_title, p_actor, p_pdf)
      RETURNING req.request_id, req.version_number INTO new_id, new_version;
      RETURN QUERY SELECT 'saved'::TEXT, new_id, new_version;
    END;
    $submit$;

    CREATE FUNCTION p32.record_continuation_decision(p_actor UUID, p_request UUID, p_outcome TEXT, p_note TEXT, p_pdf BYTEA)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $record$
    BEGIN
      INSERT INTO p32.continuation_decisions (request_id, outcome, note, recorded_by, evidence_pdf)
      SELECT req.request_id, p_outcome, p_note, p_actor, p_pdf
      FROM p32.continuation_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      IF EXISTS (
        SELECT 1 FROM p32.continuation_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request
      ) THEN
        RETURN 'conflict';
      END IF;
      RETURN 'not_found';
    END;
    $record$;

    REVOKE ALL ON FUNCTION p32.continuation_projects(UUID, TEXT, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION
      p32.list_continuation_requests(UUID, TEXT, UUID, UUID),
      p32.get_continuation_pdf(UUID, TEXT, UUID, BOOLEAN),
      p32.submit_continuation_request(UUID, UUID, UUID, TEXT, BYTEA),
      p32.record_continuation_decision(UUID, UUID, TEXT, TEXT, BYTEA)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.list_continuation_requests(UUID, TEXT, UUID, UUID),
      p32.get_continuation_pdf(UUID, TEXT, UUID, BOOLEAN),
      p32.submit_continuation_request(UUID, UUID, UUID, TEXT, BYTEA),
      p32.record_continuation_decision(UUID, UUID, TEXT, TEXT, BYTEA)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.continuation_requests, p32.continuation_decisions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.continuation_requests) THEN
        RAISE EXCEPTION 'Continuation requests exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.record_continuation_decision(UUID, UUID, TEXT, TEXT, BYTEA);
    DROP FUNCTION p32.submit_continuation_request(UUID, UUID, UUID, TEXT, BYTEA);
    DROP FUNCTION p32.get_continuation_pdf(UUID, TEXT, UUID, BOOLEAN);
    DROP FUNCTION p32.list_continuation_requests(UUID, TEXT, UUID, UUID);
    DROP FUNCTION p32.continuation_projects(UUID, TEXT, UUID);
    DROP TABLE p32.continuation_decisions, p32.continuation_requests RESTRICT;
  `)
}
