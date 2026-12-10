export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.course_schedule_events (
      event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
      kind TEXT NOT NULL CHECK (kind IN ('event', 'deadline')),
      title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120 AND title ~ '[^[:space:]]'),
      details TEXT CHECK (char_length(details) BETWEEN 1 AND 500 AND details ~ '[^[:space:]]'),
      starts_on DATE NOT NULL CHECK (starts_on BETWEEN DATE '2000-01-01' AND DATE '2199-12-31'),
      ends_on DATE CHECK (ends_on IS NULL OR (ends_on > starts_on AND ends_on <= DATE '2199-12-31' AND kind = 'event')),
      cancelled BOOLEAN NOT NULL DEFAULT FALSE,
      changed_by UUID NOT NULL REFERENCES p32.users (user_id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );

    CREATE INDEX course_schedule_events_offering_date_idx
      ON p32.course_schedule_events (course_offering_id, starts_on, event_id);

    CREATE TABLE p32.course_schedule_revisions (
      event_id UUID REFERENCES p32.course_schedule_events (event_id),
      revision INTEGER,
      snapshot JSONB NOT NULL,
      PRIMARY KEY (event_id, revision)
    );

    REVOKE ALL ON TABLE p32.course_schedule_events, p32.course_schedule_revisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.record_course_schedule_revision()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      SET search_path TO pg_catalog, pg_temp
    AS $history$
    BEGIN
      INSERT INTO p32.course_schedule_revisions (event_id, revision, snapshot)
      VALUES (NEW.event_id, NEW.revision, to_jsonb(NEW));
      RETURN NULL;
    END;
    $history$;

    CREATE TRIGGER course_schedule_revision
    AFTER INSERT OR UPDATE ON p32.course_schedule_events
    FOR EACH ROW EXECUTE FUNCTION p32.record_course_schedule_revision();

    CREATE FUNCTION p32.list_course_schedule(p_actor UUID, p_offering UUID, p_all BOOLEAN, p_after UUID)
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

    CREATE FUNCTION p32.write_course_schedule(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER, p_action TEXT,
      p_kind TEXT, p_title TEXT, p_details TEXT, p_start DATE, p_end DATE
    )
      RETURNS TABLE (outcome TEXT, event_id UUID, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $write$
    DECLARE
      saved_id UUID;
      saved_revision INTEGER;
    BEGIN
      IF p_action IS NULL OR p_action NOT IN ('create', 'edit', 'cancel')
        OR (p_action = 'create' AND (p_id IS NOT NULL OR p_revision IS NOT NULL))
        OR (p_action <> 'create' AND (p_id IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 2147483646))
        OR (p_action <> 'cancel' AND (
          p_kind IS NULL OR p_kind NOT IN ('event', 'deadline')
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
          (course_offering_id, kind, title, details, starts_on, ends_on, changed_by)
        VALUES (p_offering, p_kind, p_title, p_details, p_start, p_end, p_actor)
        RETURNING entry.event_id, entry.revision INTO saved_id, saved_revision;
      ELSE
        UPDATE p32.course_schedule_events AS entry
        SET revision = entry.revision + 1, changed_by = p_actor, updated_at = clock_timestamp(),
          cancelled = (p_action = 'cancel'),
          kind = CASE WHEN p_action = 'cancel' THEN entry.kind ELSE p_kind END,
          title = CASE WHEN p_action = 'cancel' THEN entry.title ELSE p_title END,
          details = CASE WHEN p_action = 'cancel' THEN entry.details ELSE p_details END,
          starts_on = CASE WHEN p_action = 'cancel' THEN entry.starts_on ELSE p_start END,
          ends_on = CASE WHEN p_action = 'cancel' THEN entry.ends_on ELSE p_end END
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
    END;
    $write$;

    REVOKE ALL ON FUNCTION p32.record_course_schedule_revision(),
      p32.list_course_schedule(UUID, UUID, BOOLEAN, UUID),
      p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE)
      FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.list_course_schedule(UUID, UUID, BOOLEAN, UUID),
      p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.course_schedule_events, p32.course_schedule_revisions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.course_schedule_events) THEN
        RAISE EXCEPTION 'Course schedule data exists. Preserve its history before dropping these tables';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.write_course_schedule(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, DATE, DATE);
    DROP FUNCTION p32.list_course_schedule(UUID, UUID, BOOLEAN, UUID);
    DROP TABLE p32.course_schedule_revisions, p32.course_schedule_events;
    DROP FUNCTION p32.record_course_schedule_revision();
  `)
}
