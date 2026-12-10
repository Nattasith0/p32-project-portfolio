export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.course_schedule_events
      ADD COLUMN report_round_number SMALLINT,
      ADD CONSTRAINT course_schedule_report_round_valid CHECK (
        report_round_number IS NULL OR (kind = 'deadline' AND report_round_number BETWEEN 1 AND 3)
      );
    CREATE UNIQUE INDEX course_schedule_one_deadline_per_report_round
      ON p32.course_schedule_events (course_offering_id, report_round_number)
      WHERE NOT cancelled AND report_round_number IS NOT NULL;

    CREATE OR REPLACE FUNCTION p32.list_course_schedule(p_actor UUID, p_offering UUID, p_all BOOLEAN, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH calendar AS (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Bangkok')::DATE AS today)
      SELECT jsonb_build_object('canManage', scope.can_manage, 'today', calendar.today, 'events', COALESCE((
        SELECT jsonb_agg((CASE WHEN item."reportRound" IS NULL THEN to_jsonb(item) - 'reportRound' ELSE to_jsonb(item) END)
          ORDER BY item."startsOn", item."eventId")
        FROM (
          SELECT entry.event_id AS "eventId", entry.revision, entry.kind, entry.title, entry.details,
            entry.starts_on AS "startsOn", entry.ends_on AS "endsOn", entry.cancelled,
            entry.report_round_number AS "reportRound"
          FROM p32.course_schedule_events AS entry
          WHERE entry.course_offering_id = p_offering
            AND (NOT entry.cancelled OR (p_all AND scope.can_manage))
            AND (p_all OR COALESCE(entry.ends_on, entry.starts_on) >= calendar.today)
            AND (p_after IS NULL OR (entry.starts_on, entry.event_id) > (
              SELECT cursor.starts_on, cursor.event_id
              FROM p32.course_schedule_events AS cursor
              WHERE cursor.event_id = p_after AND cursor.course_offering_id = p_offering
                AND (NOT cursor.cancelled OR (p_all AND scope.can_manage))
                AND (p_all OR COALESCE(cursor.ends_on, cursor.starts_on) >= calendar.today)
            ))
          ORDER BY entry.starts_on, entry.event_id LIMIT 21
        ) AS item
      ), '[]'::jsonb))
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      CROSS JOIN calendar
      WHERE scope.course_offering_id = p_offering;
    $list$;

    CREATE FUNCTION p32.write_course_schedule(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER, p_action TEXT,
      p_kind TEXT, p_title TEXT, p_details TEXT, p_start DATE, p_end DATE,
      p_report_round SMALLINT, p_set_report_round BOOLEAN
    )
      RETURNS TABLE (outcome TEXT, event_id UUID, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $write$
    DECLARE
      saved_id UUID;
      saved_revision INTEGER;
      violation_name TEXT;
    BEGIN
      IF p_action IS NULL OR p_action NOT IN ('create', 'edit', 'cancel')
        OR (p_action = 'create' AND (p_id IS NOT NULL OR p_revision IS NOT NULL))
        OR (p_action <> 'create' AND (p_id IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 2147483646))
        OR (p_action <> 'cancel' AND (
          (p_report_round IS NOT NULL AND (p_kind IS DISTINCT FROM 'deadline' OR p_report_round NOT BETWEEN 1 AND 3))
          OR p_kind IS NULL OR p_kind NOT IN ('event', 'deadline')
          OR p_title IS NULL OR char_length(p_title) NOT BETWEEN 1 AND 120 OR p_title !~ '[^[:space:]]'
          OR (p_details IS NOT NULL AND (char_length(p_details) NOT BETWEEN 1 AND 500 OR p_details !~ '[^[:space:]]'))
          OR p_start IS NULL OR p_start NOT BETWEEN DATE '2000-01-01' AND DATE '2199-12-31'
          OR (p_end IS NOT NULL AND (p_kind <> 'event' OR p_end <= p_start OR p_end > DATE '2199-12-31'))
        )) THEN
        RETURN QUERY SELECT 'invalid'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM p32.course_content_scope(p_actor, p_offering) AS scope
        WHERE scope.course_offering_id = p_offering AND scope.can_manage
      ) THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      IF p_action = 'create' THEN
        INSERT INTO p32.course_schedule_events AS entry
          (course_offering_id, kind, title, details, starts_on, ends_on, changed_by, report_round_number)
        VALUES (p_offering, p_kind, p_title, p_details, p_start, p_end, p_actor, p_report_round)
        RETURNING entry.event_id, entry.revision INTO saved_id, saved_revision;
      ELSE
        UPDATE p32.course_schedule_events AS entry
        SET revision = entry.revision + 1, changed_by = p_actor, updated_at = clock_timestamp(),
          cancelled = (p_action = 'cancel'),
          kind = CASE WHEN p_action = 'cancel' THEN entry.kind ELSE p_kind END,
          title = CASE WHEN p_action = 'cancel' THEN entry.title ELSE p_title END,
          details = CASE WHEN p_action = 'cancel' THEN entry.details ELSE p_details END,
          starts_on = CASE WHEN p_action = 'cancel' THEN entry.starts_on ELSE p_start END,
          ends_on = CASE WHEN p_action = 'cancel' THEN entry.ends_on ELSE p_end END,
          report_round_number = CASE
            WHEN p_action = 'cancel' THEN entry.report_round_number
            WHEN p_kind <> 'deadline' THEN NULL
            WHEN p_set_report_round THEN p_report_round
            ELSE entry.report_round_number
          END
        WHERE entry.course_offering_id = p_offering AND entry.event_id = p_id
          AND entry.revision = p_revision AND NOT entry.cancelled
          AND EXISTS (
            SELECT 1 FROM p32.course_content_scope(p_actor, p_offering) AS scope
            WHERE scope.course_offering_id = p_offering AND scope.can_manage
          )
        RETURNING entry.event_id, entry.revision INTO saved_id, saved_revision;

        IF NOT FOUND THEN
          IF EXISTS (
            SELECT 1 FROM p32.course_schedule_events AS entry
            JOIN p32.course_content_scope(p_actor, p_offering) AS scope USING (course_offering_id)
            WHERE entry.event_id = p_id AND scope.can_manage
          ) THEN
            RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
          ELSE
            RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
          END IF;
          RETURN;
        END IF;
      END IF;

      RETURN QUERY SELECT 'saved'::TEXT, saved_id, saved_revision;
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS violation_name = CONSTRAINT_NAME;
      IF violation_name <> 'course_schedule_one_deadline_per_report_round' THEN
        RAISE;
      END IF;
      RETURN QUERY SELECT 'round_deadline_exists'::TEXT, NULL::UUID, NULL::INTEGER;
    END;
    $write$;

    CREATE FUNCTION p32.list_student_report_round_history(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_before INTEGER
    )
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $history$
      SELECT jsonb_build_object(
        'dueOn', deadline.starts_on,
        'versions', COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item."versionNumber" DESC)
          FROM (
            SELECT version.version_number AS "versionNumber", version.submitted_at AS "submittedAt",
              CASE review.decision
                WHEN 'changes_requested' THEN 'changes_requested'
                WHEN 'approved' THEN 'advisor_approved'
                ELSE 'awaiting_advisor'
              END AS status,
              review.feedback AS "advisorFeedback",
              CASE WHEN version.progress_summary IS NULL THEN NULL ELSE jsonb_build_object(
                'progressSummary', version.progress_summary, 'nextSteps', version.next_steps
              ) END AS progress
            FROM p32.report_versions AS version
            LEFT JOIN p32.report_reviews AS review
              ON review.project_id = version.project_id AND review.round_number = version.round_number
              AND review.version_number = version.version_number AND review.review_stage = 'advisor'
            WHERE version.project_id = p_project AND version.round_number = p_round
              AND (p_before IS NULL OR version.version_number < p_before)
            ORDER BY version.version_number DESC LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id
      LEFT JOIN p32.course_schedule_events AS deadline
        ON deadline.course_offering_id = project.course_offering_id AND deadline.report_round_number = p_round
        AND NOT deadline.cancelled
      WHERE p_round BETWEEN 1 AND 3 AND member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL;
    $history$;

    REVOKE ALL ON FUNCTION
      p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE, SMALLINT, BOOLEAN),
      p32.list_student_report_round_history(UUID, UUID, SMALLINT, INTEGER)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE, SMALLINT, BOOLEAN),
      p32.list_student_report_round_history(UUID, UUID, SMALLINT, INTEGER)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.course_schedule_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.course_schedule_events WHERE report_round_number IS NOT NULL)
        OR EXISTS (SELECT 1 FROM p32.course_schedule_revisions WHERE snapshot->>'report_round_number' IS NOT NULL) THEN
        RAISE EXCEPTION 'Linked report deadlines exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.list_student_report_round_history(UUID, UUID, SMALLINT, INTEGER);
    DROP FUNCTION p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE, SMALLINT, BOOLEAN);

    CREATE OR REPLACE FUNCTION p32.list_course_schedule(p_actor UUID, p_offering UUID, p_all BOOLEAN, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH calendar AS (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Bangkok')::DATE AS today)
      SELECT jsonb_build_object('canManage', scope.can_manage, 'today', calendar.today, 'events', COALESCE((
        SELECT jsonb_agg(to_jsonb(item) ORDER BY item."startsOn", item."eventId")
        FROM (
          SELECT entry.event_id AS "eventId", entry.revision, entry.kind, entry.title, entry.details,
            entry.starts_on AS "startsOn", entry.ends_on AS "endsOn", entry.cancelled
          FROM p32.course_schedule_events AS entry
          WHERE entry.course_offering_id = p_offering
            AND (NOT entry.cancelled OR (p_all AND scope.can_manage))
            AND (p_all OR COALESCE(entry.ends_on, entry.starts_on) >= calendar.today)
            AND (p_after IS NULL OR (entry.starts_on, entry.event_id) > (
              SELECT cursor.starts_on, cursor.event_id
              FROM p32.course_schedule_events AS cursor
              WHERE cursor.event_id = p_after AND cursor.course_offering_id = p_offering
                AND (NOT cursor.cancelled OR (p_all AND scope.can_manage))
                AND (p_all OR COALESCE(cursor.ends_on, cursor.starts_on) >= calendar.today)
            ))
          ORDER BY entry.starts_on, entry.event_id LIMIT 21
        ) AS item
      ), '[]'::jsonb))
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      CROSS JOIN calendar
      WHERE scope.course_offering_id = p_offering;
    $list$;

    DROP INDEX p32.course_schedule_one_deadline_per_report_round;
    ALTER TABLE p32.course_schedule_events DROP COLUMN report_round_number;
  `)
}
