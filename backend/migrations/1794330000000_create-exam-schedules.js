export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_schedule_revisions (
      request_id UUID NOT NULL REFERENCES p32.exam_eligibility_decisions (request_id),
      revision INTEGER NOT NULL CHECK (revision > 0),
      exam_date DATE NOT NULL CHECK (exam_date BETWEEN DATE '2000-01-01' AND DATE '2199-12-31'),
      start_time TIME(0) NOT NULL,
      room TEXT NOT NULL CHECK (char_length(btrim(room)) BETWEEN 1 AND 200),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      appointment_pdf BYTEA NOT NULL CHECK (octet_length(appointment_pdf) BETWEEN 9 AND 5242880),
      PRIMARY KEY (request_id, revision)
    );

    CREATE TABLE p32.exam_schedule_members (
      request_id UUID NOT NULL,
      revision INTEGER NOT NULL,
      position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 10),
      member_role TEXT NOT NULL CHECK (member_role IN ('chair', 'member', 'advisor')),
      display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 200),
      user_id UUID REFERENCES p32.users (user_id),
      PRIMARY KEY (request_id, revision, position),
      UNIQUE (request_id, revision, user_id),
      FOREIGN KEY (request_id, revision) REFERENCES p32.exam_schedule_revisions (request_id, revision)
    );
    CREATE INDEX exam_schedule_members_user_idx ON p32.exam_schedule_members (user_id, request_id, revision);

    REVOKE ALL ON TABLE p32.exam_schedule_revisions, p32.exam_schedule_members FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.exam_schedule_summary(p_request UUID, p_include_accounts BOOLEAN)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $summary$
      SELECT jsonb_build_object(
        'revision', schedule.revision, 'examDate', schedule.exam_date, 'startTime', to_char(schedule.start_time + DATE '2000-01-01', 'HH24:MI'),
        'room', schedule.room, 'recordedAt', schedule.recorded_at,
        'committee', (
          SELECT jsonb_agg((jsonb_build_object('role', member.member_role, 'name', member.display_name) ||
            CASE WHEN p_include_accounts THEN jsonb_build_object('username', account.username) ELSE '{}'::JSONB END) ORDER BY member.position)
          FROM p32.exam_schedule_members AS member
          LEFT JOIN p32.users AS account ON account.user_id = member.user_id
          WHERE member.request_id = schedule.request_id AND member.revision = schedule.revision
        )
      )
      FROM p32.exam_schedule_revisions AS schedule WHERE schedule.request_id = p_request
      ORDER BY schedule.revision DESC LIMIT 1;
    $summary$;

    CREATE FUNCTION p32.can_read_exam_schedule(p_actor UUID, p_role TEXT, p_request UUID, p_revision INTEGER)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request
      ) OR (p_role = 'examiner' AND EXISTS (
        SELECT 1 FROM p32.exam_schedule_members AS member
        JOIN p32.users AS actor ON actor.user_id = member.user_id
        WHERE member.user_id = p_actor AND member.request_id = p_request AND member.revision = p_revision
          AND actor.is_active AND actor.email_verified_at IS NOT NULL
          AND (
            EXISTS (SELECT 1 FROM p32.user_roles WHERE user_id = p_actor AND role_code = 'examiner')
            OR (member.member_role = 'advisor' AND EXISTS (
              SELECT 1 FROM p32.exam_requests AS req
              JOIN p32.project_participants AS participant USING (project_id)
              JOIN p32.user_roles AS role ON role.user_id = participant.user_id AND role.role_code = 'advisor'
              WHERE req.request_id = p_request AND participant.user_id = p_actor AND participant.relationship = 'advisor'
            ))
          )
      ));
    $scope$;

    CREATE FUNCTION p32.save_exam_schedule(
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

    CREATE FUNCTION p32.get_exam_appointment_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_revision INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT schedule.appointment_pdf FROM p32.exam_schedule_revisions AS schedule
      WHERE schedule.request_id = p_request AND schedule.revision = p_revision
        AND schedule.revision = (SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request)
        AND p32.can_read_exam_schedule(p_actor, p_role, p_request, p_revision);
    $pdf$;

    CREATE FUNCTION p32.list_assigned_exams(p_actor UUID, p_after UUID)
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

    REVOKE ALL ON FUNCTION
      p32.exam_schedule_summary(UUID, BOOLEAN), p32.can_read_exam_schedule(UUID, TEXT, UUID, INTEGER),
      p32.save_exam_schedule(UUID, UUID, INTEGER, DATE, TIME, TEXT, JSONB, BYTEA),
      p32.get_exam_appointment_pdf(UUID, TEXT, UUID, INTEGER), p32.list_assigned_exams(UUID, UUID)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.save_exam_schedule(UUID, UUID, INTEGER, DATE, TIME, TEXT, JSONB, BYTEA),
      p32.get_exam_appointment_pdf(UUID, TEXT, UUID, INTEGER), p32.list_assigned_exams(UUID, UUID)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_schedule_revisions, p32.exam_schedule_members IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_schedule_revisions) THEN
        RAISE EXCEPTION 'Exam schedules exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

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
          ) END AS "eligibility"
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

    DROP FUNCTION p32.list_assigned_exams(UUID, UUID);
    DROP FUNCTION p32.get_exam_appointment_pdf(UUID, TEXT, UUID, INTEGER);
    DROP FUNCTION p32.save_exam_schedule(UUID, UUID, INTEGER, DATE, TIME, TEXT, JSONB, BYTEA);
    DROP FUNCTION p32.can_read_exam_schedule(UUID, TEXT, UUID, INTEGER);
    DROP FUNCTION p32.exam_schedule_summary(UUID, BOOLEAN);
    DROP TABLE p32.exam_schedule_members, p32.exam_schedule_revisions RESTRICT;
  `)
}
