// Minimum two internal members, separate from the chair and advisors (FR-09.02 / AC-09-01).
// Existing revisions are not reclassified. Affiliation is a manager confirmation, not an HR lookup.
export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.exam_schedule_members ADD COLUMN IF NOT EXISTS affiliation TEXT
      CHECK (affiliation = 'internal_program');
    CREATE OR REPLACE FUNCTION p32.exam_schedule_summary(p_request UUID, p_include_accounts BOOLEAN)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $summary$
      SELECT jsonb_build_object(
        'revision', schedule.revision, 'examDate', schedule.exam_date, 'startTime', to_char(schedule.start_time + DATE '2000-01-01', 'HH24:MI'),
        'room', schedule.room, 'recordedAt', schedule.recorded_at,
        'committee', (
          SELECT jsonb_agg((jsonb_build_object('role', member.member_role, 'name', member.display_name) ||
            CASE WHEN p_include_accounts THEN jsonb_build_object('username', account.username) ELSE '{}'::JSONB END ||
            CASE WHEN member.affiliation IS NOT NULL THEN jsonb_build_object('affiliation', member.affiliation) ELSE '{}'::JSONB END) ORDER BY member.position)
          FROM p32.exam_schedule_members AS member
          LEFT JOIN p32.users AS account ON account.user_id = member.user_id
          WHERE member.request_id = schedule.request_id AND member.revision = schedule.revision
        )
      )
      FROM p32.exam_schedule_revisions AS schedule WHERE schedule.request_id = p_request
      ORDER BY schedule.revision DESC LIMIT 1;
    $summary$;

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
      -- Affiliation is explicitly confirmed per revision; old rows remain unknown (NULL).
      -- Validate JSON types before jsonb_to_recordset so malformed direct SQL input returns invalid.
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_committee) AS person(entry)
        WHERE jsonb_typeof(entry) IS DISTINCT FROM 'object') THEN RETURN 'invalid'; END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_committee) AS person(entry)
        WHERE entry->>'affiliation' IS DISTINCT FROM 'internal_program'
          OR jsonb_typeof(entry->'name') IS DISTINCT FROM 'string'
          OR jsonb_typeof(entry->'role') IS DISTINCT FROM 'string'
          OR (entry ? 'username' AND jsonb_typeof(entry->'username') NOT IN ('string', 'null'))
          OR EXISTS (SELECT 1 FROM jsonb_object_keys(entry) AS field(key)
            WHERE key NOT IN ('role', 'name', 'username', 'affiliation'))
      ) THEN RETURN 'invalid'; END IF;
      member_count := jsonb_array_length(p_committee);
      IF member_count NOT BETWEEN 4 AND 10 OR NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_committee) AS member(role TEXT, name TEXT)
        HAVING count(*) FILTER (WHERE role = 'chair') = 1
          AND count(*) FILTER (WHERE role = 'advisor') >= 1
          AND count(*) FILTER (WHERE role = 'member') >= 2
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

      INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id, affiliation)
      SELECT p_request, current_revision + 1, member.position, member.entry->>'role', member.entry->>'name', account.user_id, member.entry->>'affiliation'
      FROM jsonb_array_elements(p_committee) WITH ORDINALITY AS member(entry, position)
      LEFT JOIN p32.users AS account ON account.username = lower(member.entry->>'username');
      RETURN 'saved';
    END;
    $save$;
  `)
}

export function down(pgm) {
  // Retain the nullable column and its evidence on rollback. Reapplying up is safe.
  // The old application ignores this additive column; never erase confirmed affiliations.
  pgm.sql(`
    CREATE OR REPLACE FUNCTION p32.exam_schedule_summary(p_request UUID, p_include_accounts BOOLEAN)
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
  `)
}
