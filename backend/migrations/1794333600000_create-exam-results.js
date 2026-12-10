export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_result_delegations (
      request_id UUID NOT NULL,
      schedule_revision INTEGER NOT NULL,
      user_id UUID NOT NULL REFERENCES p32.users (user_id),
      assigned_by UUID NOT NULL REFERENCES p32.users (user_id),
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (request_id, schedule_revision),
      FOREIGN KEY (request_id, schedule_revision, user_id)
        REFERENCES p32.exam_schedule_members (request_id, revision, user_id)
    );

    CREATE TABLE p32.exam_results (
      request_id UUID PRIMARY KEY,
      schedule_revision INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('passed', 'passed_with_revisions', 'failed')),
      note TEXT CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      CHECK (outcome = 'passed' OR note IS NOT NULL),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      assessment_pdf BYTEA NOT NULL CHECK (octet_length(assessment_pdf) BETWEEN 9 AND 5242880),
      FOREIGN KEY (request_id, schedule_revision) REFERENCES p32.exam_schedule_revisions (request_id, revision)
    );

    REVOKE ALL ON TABLE p32.exam_result_delegations, p32.exam_results FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.exam_result_summary(p_request UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $summary$
      SELECT jsonb_build_object('outcome', result.outcome, 'note', result.note,
        'recordedAt', result.recorded_at, 'scheduleRevision', result.schedule_revision)
      FROM p32.exam_results AS result WHERE result.request_id = p_request;
    $summary$;

    CREATE FUNCTION p32.exam_result_recorder(p_request UUID)
      RETURNS TEXT LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $recorder$
      SELECT account.username
      FROM p32.exam_result_delegations AS delegation
      JOIN p32.users AS account USING (user_id)
      WHERE delegation.request_id = p_request
        AND delegation.schedule_revision = (SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request);
    $recorder$;

    CREATE FUNCTION p32.set_exam_result_recorder(p_actor UUID, p_request UUID, p_revision INTEGER, p_username TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $delegate$
    DECLARE recorder UUID;
    BEGIN
      PERFORM req.request_id FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request FOR UPDATE OF req;
      IF NOT FOUND OR NOT p32.can_read_exam_schedule(p_actor, 'course_manager', p_request, p_revision)
        THEN RETURN 'not_found'; END IF;

      IF p_revision IS NULL OR p_revision IS DISTINCT FROM (
        SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request
      ) OR EXISTS (SELECT 1 FROM p32.exam_results WHERE request_id = p_request)
        THEN RETURN 'conflict'; END IF;

      IF p_username IS NULL THEN
        DELETE FROM p32.exam_result_delegations WHERE request_id = p_request AND schedule_revision = p_revision;
        RETURN 'saved';
      END IF;

      SELECT account.user_id INTO recorder
      FROM p32.exam_schedule_members AS member JOIN p32.users AS account USING (user_id)
      WHERE member.request_id = p_request AND member.revision = p_revision AND account.username = p_username
        AND p32.can_read_exam_schedule(account.user_id, 'examiner', p_request, p_revision);
      IF NOT FOUND THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.exam_result_delegations (request_id, schedule_revision, user_id, assigned_by)
      VALUES (p_request, p_revision, recorder, p_actor)
      ON CONFLICT (request_id, schedule_revision) DO UPDATE SET
        user_id = EXCLUDED.user_id, assigned_by = EXCLUDED.assigned_by, assigned_at = clock_timestamp();
      RETURN 'saved';
    END;
    $delegate$;

    CREATE FUNCTION p32.record_exam_result(
      p_actor UUID, p_role TEXT, p_request UUID, p_revision INTEGER, p_outcome TEXT, p_note TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $result$
    DECLARE latest_revision INTEGER;
    BEGIN
      IF p_role IS NULL OR p_role NOT IN ('course_manager', 'examiner') OR
        NOT p32.can_read_exam_schedule(p_actor, p_role, p_request, (
          SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request
        )) THEN RETURN 'not_found'; END IF;

      PERFORM request_id FROM p32.exam_requests WHERE request_id = p_request FOR UPDATE;
      IF NOT FOUND THEN RETURN 'not_found'; END IF;

      SELECT max(revision) INTO latest_revision FROM p32.exam_schedule_revisions WHERE request_id = p_request;
      IF p_role IS NULL OR p_role NOT IN ('course_manager', 'examiner') OR
        NOT p32.can_read_exam_schedule(p_actor, p_role, p_request, latest_revision) THEN RETURN 'not_found'; END IF;
      IF p_role = 'examiner' AND NOT EXISTS (
        SELECT 1 FROM p32.exam_result_delegations
        WHERE request_id = p_request AND schedule_revision = latest_revision AND user_id = p_actor
      ) THEN RETURN 'not_found'; END IF;

      IF latest_revision IS NULL OR p_revision IS DISTINCT FROM latest_revision THEN RETURN 'conflict'; END IF;
      INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf)
      VALUES (p_request, p_revision, p_outcome, p_note, p_actor, p_pdf)
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $result$;

    CREATE FUNCTION p32.get_exam_assessment_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_revision INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $assessment$
      SELECT result.assessment_pdf FROM p32.exam_results AS result
      WHERE result.request_id = p_request AND result.schedule_revision = p_revision
        AND p_role IN ('course_manager', 'examiner')
        AND p32.can_read_exam_schedule(p_actor, p_role, p_request, p_revision);
    $assessment$;

    CREATE OR REPLACE FUNCTION p32.save_exam_schedule(
      p_actor UUID, p_request UUID, p_expected INTEGER, p_date DATE, p_time TIME, p_room TEXT,
      p_committee JSONB, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $save$
    DECLARE
      target_project UUID;
      current_revision INTEGER;
      member_count INTEGER;
    BEGIN
      SELECT req.project_id INTO target_project FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request FOR UPDATE OF req;
      IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', target_project)
      ) THEN RETURN 'not_found'; END IF;

      IF NOT EXISTS (SELECT 1 FROM p32.exam_eligibility_decisions WHERE request_id = p_request AND outcome = 'eligible')
        THEN RETURN 'conflict'; END IF;

      IF EXISTS (SELECT 1 FROM p32.exam_results WHERE request_id = p_request) THEN RETURN 'conflict'; END IF;

      SELECT COALESCE(max(revision), 0) INTO current_revision
      FROM p32.exam_schedule_revisions WHERE request_id = p_request;
      IF p_expected IS DISTINCT FROM current_revision THEN RETURN 'conflict'; END IF;

      IF p_committee IS NULL OR jsonb_typeof(p_committee) <> 'array' THEN RETURN 'invalid'; END IF;
      member_count := jsonb_array_length(p_committee);
      IF member_count NOT BETWEEN 3 AND 10 OR NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(role TEXT, name TEXT)
        HAVING count(*) FILTER (WHERE role = 'chair') = 1
          AND count(*) FILTER (WHERE role = 'advisor') >= 1
          AND count(*) FILTER (WHERE role = 'member') >= 1
          AND count(DISTINCT lower(btrim(name))) = member_count
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(role TEXT, name TEXT, username TEXT)
        LEFT JOIN p32.users AS account ON account.username = lower(member.username)
          AND account.is_active AND account.email_verified_at IS NOT NULL
        LEFT JOIN p32.project_participants AS advising ON advising.project_id = target_project
          AND advising.user_id = account.user_id AND advising.relationship = 'advisor'
        WHERE member.role IS NULL OR member.role NOT IN ('chair', 'member', 'advisor')
          OR member.name IS NULL OR char_length(btrim(member.name)) NOT BETWEEN 1 AND 200
          OR (member.username IS NOT NULL AND (
            account.user_id IS NULL
            OR (member.role <> 'advisor' AND advising.user_id IS NOT NULL)
            OR (member.role = 'advisor' AND (advising.user_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code = 'advisor'
            )))
            OR (member.role <> 'advisor' AND NOT EXISTS (
              SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code = 'examiner'
            ))
          ))
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(username TEXT)
        WHERE member.username IS NOT NULL GROUP BY lower(member.username) HAVING count(*) > 1
      ) THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.exam_schedule_revisions (
        request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf
      ) VALUES (p_request, current_revision + 1, p_date, p_time, p_room, p_actor, p_pdf);

      INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id)
      SELECT p_request, current_revision + 1, member.position, member.entry->>'role', member.entry->>'name', account.user_id
      FROM jsonb_array_elements(p_committee) WITH ORDINALITY AS member(entry, position)
      LEFT JOIN p32.users AS account ON account.username = lower(member.entry->>'username');
      RETURN 'saved';
    END;
    $save$;

    CREATE OR REPLACE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(eligibility.outcome, review.outcome, 'submitted') AS status,
          CASE WHEN review.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', review.outcome, 'note', review.note, 'recordedAt', review.recorded_at
          ) END AS "documentReview",
          CASE WHEN eligibility.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', eligibility.outcome, 'note', eligibility.note, 'authority', eligibility.authority,
            'recordedAt', eligibility.recorded_at
          ) END AS "eligibility",
          p32.exam_schedule_summary(req.request_id, p_role = 'course_manager') AS schedule,
          p32.exam_result_summary(req.request_id) AS "examResult",
          CASE WHEN p_role = 'course_manager' THEN p32.exam_result_recorder(req.request_id) END AS "resultRecorder"
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        LEFT JOIN p32.exam_document_reviews AS review USING (request_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE p_after IS NULL OR (req.submitted_at, req.version_number, req.request_id) < (
          SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
          FROM p32.exam_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after
        )
        ORDER BY req.submitted_at DESC, req.version_number DESC, req.request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "submittedAt" DESC, "versionNumber" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    CREATE OR REPLACE FUNCTION p32.list_assigned_exams(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $assigned$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "requestId"), '[]'::JSONB)
      FROM (
        SELECT req.request_id AS "requestId", req.title, project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode",
          p32.exam_schedule_summary(req.request_id, FALSE) AS schedule,
          p32.exam_result_summary(req.request_id) AS "examResult",
          EXISTS (
            SELECT 1 FROM p32.exam_result_delegations AS delegation
            WHERE delegation.request_id = req.request_id AND delegation.schedule_revision = latest.revision
              AND delegation.user_id = p_actor
          ) AS "canRecordResult"
        FROM p32.exam_requests AS req
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        JOIN LATERAL (
          SELECT revision FROM p32.exam_schedule_revisions
          WHERE request_id = req.request_id ORDER BY revision DESC LIMIT 1
        ) AS latest ON TRUE
        WHERE (p_after IS NULL OR req.request_id > p_after)
          AND p32.can_read_exam_schedule(p_actor, 'examiner', req.request_id, latest.revision)
        ORDER BY req.request_id LIMIT 21
      ) AS page;
    $assigned$;

    REVOKE ALL ON FUNCTION
      p32.exam_result_summary(UUID), p32.exam_result_recorder(UUID),
      p32.set_exam_result_recorder(UUID, UUID, INTEGER, TEXT),
      p32.record_exam_result(UUID, TEXT, UUID, INTEGER, TEXT, TEXT, BYTEA),
      p32.get_exam_assessment_pdf(UUID, TEXT, UUID, INTEGER)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.set_exam_result_recorder(UUID, UUID, INTEGER, TEXT),
      p32.record_exam_result(UUID, TEXT, UUID, INTEGER, TEXT, TEXT, BYTEA),
      p32.get_exam_assessment_pdf(UUID, TEXT, UUID, INTEGER)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_results, p32.exam_result_delegations IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_results) OR EXISTS (SELECT 1 FROM p32.exam_result_delegations) THEN
        RAISE EXCEPTION 'Exam results or delegations exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    CREATE OR REPLACE FUNCTION p32.save_exam_schedule(
      p_actor UUID, p_request UUID, p_expected INTEGER, p_date DATE, p_time TIME, p_room TEXT,
      p_committee JSONB, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $save$
    DECLARE
      target_project UUID;
      current_revision INTEGER;
      member_count INTEGER;
    BEGIN
      SELECT req.project_id INTO target_project FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request FOR UPDATE OF req;
      IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', target_project)
      ) THEN RETURN 'not_found'; END IF;

      IF NOT EXISTS (SELECT 1 FROM p32.exam_eligibility_decisions WHERE request_id = p_request AND outcome = 'eligible')
        THEN RETURN 'conflict'; END IF;

      SELECT COALESCE(max(revision), 0) INTO current_revision
      FROM p32.exam_schedule_revisions WHERE request_id = p_request;
      IF p_expected IS DISTINCT FROM current_revision THEN RETURN 'conflict'; END IF;

      IF p_committee IS NULL OR jsonb_typeof(p_committee) <> 'array' THEN RETURN 'invalid'; END IF;
      member_count := jsonb_array_length(p_committee);
      IF member_count NOT BETWEEN 3 AND 10 OR NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(role TEXT, name TEXT)
        HAVING count(*) FILTER (WHERE role = 'chair') = 1
          AND count(*) FILTER (WHERE role = 'advisor') >= 1
          AND count(*) FILTER (WHERE role = 'member') >= 1
          AND count(DISTINCT lower(btrim(name))) = member_count
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(role TEXT, name TEXT, username TEXT)
        LEFT JOIN p32.users AS account ON account.username = lower(member.username)
          AND account.is_active AND account.email_verified_at IS NOT NULL
        LEFT JOIN p32.project_participants AS advising ON advising.project_id = target_project
          AND advising.user_id = account.user_id AND advising.relationship = 'advisor'
        WHERE member.role IS NULL OR member.role NOT IN ('chair', 'member', 'advisor')
          OR member.name IS NULL OR char_length(btrim(member.name)) NOT BETWEEN 1 AND 200
          OR (member.username IS NOT NULL AND (
            account.user_id IS NULL
            OR (member.role <> 'advisor' AND advising.user_id IS NOT NULL)
            OR (member.role = 'advisor' AND (advising.user_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code = 'advisor'
            )))
            OR (member.role <> 'advisor' AND NOT EXISTS (
              SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code = 'examiner'
            ))
          ))
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(username TEXT)
        WHERE member.username IS NOT NULL GROUP BY lower(member.username) HAVING count(*) > 1
      ) THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.exam_schedule_revisions (
        request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf
      ) VALUES (p_request, current_revision + 1, p_date, p_time, p_room, p_actor, p_pdf);

      INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id)
      SELECT p_request, current_revision + 1, member.position, member.entry->>'role', member.entry->>'name', account.user_id
      FROM jsonb_array_elements(p_committee) WITH ORDINALITY AS member(entry, position)
      LEFT JOIN p32.users AS account ON account.username = lower(member.entry->>'username');
      RETURN 'saved';
    END;
    $save$;

    CREATE OR REPLACE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(eligibility.outcome, review.outcome, 'submitted') AS status,
          CASE WHEN review.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', review.outcome, 'note', review.note, 'recordedAt', review.recorded_at
          ) END AS "documentReview",
          CASE WHEN eligibility.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', eligibility.outcome, 'note', eligibility.note, 'authority', eligibility.authority,
            'recordedAt', eligibility.recorded_at
          ) END AS "eligibility",
          p32.exam_schedule_summary(req.request_id, p_role = 'course_manager') AS schedule
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        LEFT JOIN p32.exam_document_reviews AS review USING (request_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE p_after IS NULL OR (req.submitted_at, req.version_number, req.request_id) < (
          SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
          FROM p32.exam_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after
        )
        ORDER BY req.submitted_at DESC, req.version_number DESC, req.request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "submittedAt" DESC, "versionNumber" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    CREATE OR REPLACE FUNCTION p32.list_assigned_exams(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $assigned$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "requestId"), '[]'::JSONB)
      FROM (
        SELECT req.request_id AS "requestId", req.title, project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode",
          p32.exam_schedule_summary(req.request_id, FALSE) AS schedule
        FROM p32.exam_requests AS req
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        JOIN LATERAL (
          SELECT revision FROM p32.exam_schedule_revisions
          WHERE request_id = req.request_id ORDER BY revision DESC LIMIT 1
        ) AS latest ON TRUE
        WHERE (p_after IS NULL OR req.request_id > p_after)
          AND p32.can_read_exam_schedule(p_actor, 'examiner', req.request_id, latest.revision)
        ORDER BY req.request_id LIMIT 21
      ) AS page;
    $assigned$;

    DROP FUNCTION p32.get_exam_assessment_pdf(UUID, TEXT, UUID, INTEGER);
    DROP FUNCTION p32.record_exam_result(UUID, TEXT, UUID, INTEGER, TEXT, TEXT, BYTEA);
    DROP FUNCTION p32.set_exam_result_recorder(UUID, UUID, INTEGER, TEXT);
    DROP FUNCTION p32.exam_result_recorder(UUID);
    DROP FUNCTION p32.exam_result_summary(UUID);
    DROP TABLE p32.exam_results, p32.exam_result_delegations RESTRICT;
  `)
}
