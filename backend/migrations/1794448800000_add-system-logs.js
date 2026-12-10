// Log สำหรับผู้ดูแลระบบ: การเข้าสู่ระบบ ข้อผิดพลาดของระบบ และการเปลี่ยนบทบาท (ใช้ audit เดิม)
// แอปเขียนและอ่านผ่านฟังก์ชันเท่านั้น แก้หรือลบรายการไม่ได้ ไม่เก็บชื่อที่พิมพ์ผิด ข้อความผิดพลาด หรือเนื้อหาคำขอ
// ยังไม่มีการลบอัตโนมัติ เพราะระยะเก็บข้อมูลยังรอมหาวิทยาลัยยืนยัน (TBD-12)

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.login_events (
      event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      user_id UUID REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      outcome TEXT NOT NULL CHECK (outcome IN ('success', 'invalid_credentials')),
      request_id UUID NOT NULL
    );
    CREATE INDEX login_events_time_idx ON p32.login_events (occurred_at DESC, event_id DESC);

    CREATE TABLE p32.system_errors (
      error_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      request_id UUID NOT NULL,
      method TEXT NOT NULL CHECK (char_length(method) BETWEEN 1 AND 10),
      path TEXT NOT NULL CHECK (char_length(path) BETWEEN 1 AND 300),
      status SMALLINT NOT NULL CHECK (status BETWEEN 500 AND 599),
      error_code TEXT CHECK (char_length(error_code) <= 40),
      source TEXT CHECK (char_length(source) <= 200),
      user_id UUID
    );
    CREATE INDEX system_errors_time_idx ON p32.system_errors (occurred_at DESC, error_id DESC);
    CREATE INDEX system_errors_request_idx ON p32.system_errors (request_id);

    REVOKE ALL ON TABLE p32.login_events, p32.system_errors FROM PUBLIC, p32_app;

    -- ชื่อบัญชีใช้จับคู่กับบัญชีที่มีอยู่เท่านั้น ไม่เก็บข้อความที่ผู้ใช้พิมพ์
    CREATE FUNCTION p32.record_login_event(p_username TEXT, p_outcome TEXT, p_request UUID)
      RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $login$
      INSERT INTO p32.login_events (user_id, outcome, request_id)
      VALUES ((SELECT user_id FROM p32.users WHERE username = p_username), p_outcome, p_request);
    $login$;

    CREATE FUNCTION p32.record_system_error(
      p_request UUID, p_method TEXT, p_path TEXT, p_status INTEGER, p_code TEXT, p_source TEXT, p_user UUID
    ) RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $error$
      INSERT INTO p32.system_errors (request_id, method, path, status, error_code, source, user_id)
      VALUES (p_request, p_method, p_path, p_status, p_code, p_source, p_user);
    $error$;

    -- คืน NULL เมื่อผู้เรียกไม่ใช่ผู้ดูแลระบบที่ยังใช้งานได้
    CREATE FUNCTION p32.list_system_logs(
      p_actor UUID, p_kind TEXT, p_from DATE, p_to DATE, p_account TEXT, p_request UUID, p_before TEXT
    ) RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
    DECLARE
      v_start TIMESTAMPTZ := p_from::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
      v_end TIMESTAMPTZ := (p_to + 1)::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
      v_at TIMESTAMPTZ := NULLIF(split_part(p_before, '~', 1), '')::TIMESTAMPTZ;
      v_key TEXT := split_part(p_before, '~', 2);
      v_account TEXT := lower(p_account);
      v_rows JSONB;
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.users AS u JOIN p32.user_roles AS r ON r.user_id = u.user_id
        WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL AND r.role_code = 'system_admin'
      ) THEN
        RETURN NULL;
      END IF;

      IF p_kind = 'errors' THEN
        SELECT jsonb_agg(page.body ORDER BY page.at DESC, page.key DESC) INTO v_rows FROM (
          SELECT e.occurred_at AS at, lpad(e.error_id::TEXT, 20, '0') AS key, jsonb_build_object(
            'at', e.occurred_at, 'key', lpad(e.error_id::TEXT, 20, '0'), 'requestId', e.request_id,
            'method', e.method, 'path', e.path, 'status', e.status, 'errorCode', e.error_code,
            'source', e.source, 'username', u.username, 'displayName', u.display_name) AS body
          FROM p32.system_errors AS e LEFT JOIN p32.users AS u ON u.user_id = e.user_id
          WHERE (v_start IS NULL OR e.occurred_at >= v_start) AND (v_end IS NULL OR e.occurred_at < v_end)
            AND (p_request IS NULL OR e.request_id = p_request)
            AND (v_account IS NULL OR strpos(lower(u.username || ' ' || u.display_name), v_account) > 0)
            AND (v_at IS NULL OR (e.occurred_at, lpad(e.error_id::TEXT, 20, '0')) < (v_at, v_key))
          ORDER BY 1 DESC, 2 DESC LIMIT 51
        ) AS page;
      ELSIF p_kind = 'logins' THEN
        SELECT jsonb_agg(page.body ORDER BY page.at DESC, page.key DESC) INTO v_rows FROM (
          SELECT e.occurred_at AS at, lpad(e.event_id::TEXT, 20, '0') AS key, jsonb_build_object(
            'at', e.occurred_at, 'key', lpad(e.event_id::TEXT, 20, '0'), 'requestId', e.request_id,
            'outcome', e.outcome, 'username', u.username, 'displayName', u.display_name) AS body
          FROM p32.login_events AS e LEFT JOIN p32.users AS u ON u.user_id = e.user_id
          WHERE (v_start IS NULL OR e.occurred_at >= v_start) AND (v_end IS NULL OR e.occurred_at < v_end)
            AND (p_request IS NULL OR e.request_id = p_request)
            AND (v_account IS NULL OR strpos(lower(u.username || ' ' || u.display_name), v_account) > 0)
            AND (v_at IS NULL OR (e.occurred_at, lpad(e.event_id::TEXT, 20, '0')) < (v_at, v_key))
          ORDER BY 1 DESC, 2 DESC LIMIT 51
        ) AS page;
      ELSIF p_kind = 'roles' THEN
        SELECT jsonb_agg(page.body ORDER BY page.at DESC, page.key DESC) INTO v_rows FROM (
          SELECT a.occurred_at AS at, a.audit_id::TEXT AS key, jsonb_build_object(
            'at', a.occurred_at, 'key', a.audit_id, 'requestId', a.request_id,
            'action', a.action, 'roleCode', a.role_code, 'reason', a.reason,
            'username', target.username, 'displayName', target.display_name,
            'actorUsername', actor.username, 'actorDisplayName', actor.display_name) AS body
          FROM p32.user_role_audit AS a
          JOIN p32.users AS target ON target.user_id = a.target_user_id
          JOIN p32.users AS actor ON actor.user_id = a.actor_user_id
          WHERE (v_start IS NULL OR a.occurred_at >= v_start) AND (v_end IS NULL OR a.occurred_at < v_end)
            AND (p_request IS NULL OR a.request_id = p_request)
            AND (v_account IS NULL OR strpos(lower(target.username || ' ' || target.display_name || ' '
              || actor.username || ' ' || actor.display_name), v_account) > 0)
            AND (v_at IS NULL OR (a.occurred_at, a.audit_id::TEXT) < (v_at, v_key))
          ORDER BY 1 DESC, 2 DESC LIMIT 51
        ) AS page;
      ELSE
        RAISE EXCEPTION 'Unknown log kind';
      END IF;

      v_rows := COALESCE(v_rows, '[]'::JSONB);
      IF jsonb_array_length(v_rows) > 50 THEN
        v_rows := v_rows - 50;
        RETURN jsonb_build_object('items', v_rows,
          'nextCursor', (v_rows -> 49 ->> 'at') || '~' || (v_rows -> 49 ->> 'key'));
      END IF;
      RETURN jsonb_build_object('items', v_rows, 'nextCursor', NULL);
    END;
    $list$;

    REVOKE ALL ON FUNCTION p32.record_login_event(TEXT, TEXT, UUID),
      p32.record_system_error(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID),
      p32.list_system_logs(UUID, TEXT, DATE, DATE, TEXT, UUID, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.record_login_event(TEXT, TEXT, UUID),
      p32.record_system_error(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID),
      p32.list_system_logs(UUID, TEXT, DATE, DATE, TEXT, UUID, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  // ย้อนกลับได้เมื่อยังไม่มีรายการ เพื่อไม่ลบ log ที่บันทึกแล้วโดยเผลอ
  pgm.sql(`
    LOCK TABLE p32.login_events, p32.system_errors IN ACCESS EXCLUSIVE MODE;

    DO $migration$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.login_events) OR EXISTS (SELECT 1 FROM p32.system_errors) THEN
        RAISE EXCEPTION 'Refusing to drop non-empty system logs';
      END IF;
    END;
    $migration$;

    DROP FUNCTION p32.list_system_logs(UUID, TEXT, DATE, DATE, TEXT, UUID, TEXT),
      p32.record_system_error(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID),
      p32.record_login_event(TEXT, TEXT, UUID);
    DROP TABLE p32.system_errors, p32.login_events RESTRICT;
  `)
}
