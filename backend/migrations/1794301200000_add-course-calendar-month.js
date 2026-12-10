export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.get_course_calendar_month(
      p_actor UUID, p_offering UUID, p_month DATE, p_day DATE, p_after UUID
    )
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $month$
      WITH bounds AS (
        SELECT p_month AS first_day, (p_month + INTERVAL '1 month')::DATE AS next_month
      ),
      visible_events AS MATERIALIZED (
        SELECT event_id, kind, title, details, starts_on, ends_on
        FROM p32.course_schedule_events, bounds
        WHERE course_offering_id = p_offering AND NOT cancelled
          AND starts_on < next_month AND COALESCE(ends_on, starts_on) >= first_day
      )
      SELECT jsonb_build_object(
        'days', COALESCE((
          SELECT jsonb_agg(to_jsonb(marker) ORDER BY marker.date)
          FROM (
            SELECT (first_day + offset_day)::DATE AS date, count(*)::INTEGER AS count
            FROM generate_series(0, next_month - first_day - 1) AS offset_day
            JOIN visible_events AS entry ON first_day + offset_day BETWEEN entry.starts_on AND COALESCE(entry.ends_on, entry.starts_on)
            GROUP BY first_day + offset_day
          ) AS marker
        ), '[]'::jsonb),
        'events', COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item."eventId")
          FROM (
            SELECT event_id AS "eventId", kind, title, details, starts_on AS "startsOn", ends_on AS "endsOn"
            FROM visible_events
            WHERE p_day BETWEEN starts_on AND COALESCE(ends_on, starts_on)
              AND (p_after IS NULL OR event_id > p_after)
            ORDER BY event_id LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      CROSS JOIN bounds
      WHERE scope.course_offering_id = p_offering
        AND EXTRACT(DAY FROM p_month) = 1
        AND p_month BETWEEN DATE '2000-01-01' AND DATE '2199-12-01'
        AND (p_day IS NULL OR (p_day >= first_day AND p_day < next_month));
    $month$;

    REVOKE ALL ON FUNCTION p32.get_course_calendar_month(UUID, UUID, DATE, DATE, UUID) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.get_course_calendar_month(UUID, UUID, DATE, DATE, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.get_course_calendar_month(UUID, UUID, DATE, DATE, UUID);')
}
