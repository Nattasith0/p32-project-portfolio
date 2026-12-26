// CFR-09.02 และช่องทาง LINE ของ CFR-09.03–09.21: ใช้คิว กติกาผู้รับ และการลองใหม่ชุดเดียวกับอีเมล
// ตาราง email_deliveries เก็บทั้งสองช่องทาง แยกด้วยคอลัมน์ channel ชื่อตารางคงเดิมเพื่อไม่ย้ายประวัติการส่ง
// ผูกบัญชีด้วยรหัสใช้ครั้งเดียว ฐานข้อมูลเก็บ hash ของรหัส และเก็บรหัสผู้ใช้ LINE เฉพาะระหว่างที่ผูกอยู่
const NEW_FUNCTIONS = `
    -- บัญชีใช้งานได้ ยังมีบทบาท และยังเกี่ยวข้องกับโครงงาน ยังไม่ดูว่าเปิดรับช่องทางใด
    CREATE FUNCTION p32.work_recipients(p_project UUID, p_role TEXT, p_event TEXT)
      RETURNS TABLE (user_id UUID) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $recipients$
      SELECT u.user_id
      FROM p32.users AS u
      WHERE u.is_active AND u.email_verified_at IS NOT NULL AND CASE p_role
        -- ผู้ที่อยู่ในกำหนดสอบฉบับล่าสุดของคำขอนี้และยังเปิดดูได้ ทั้งประธาน กรรมการ และที่ปรึกษาในคณะกรรมการ
        WHEN 'examiner' THEN EXISTS (
          SELECT 1 FROM p32.exam_requests AS req JOIN p32.exam_schedule_members AS seat ON seat.request_id = req.request_id
          WHERE req.project_id = p_project AND req.request_id::text = split_part(p_event, ':', 2) AND seat.user_id = u.user_id
            AND seat.revision = (SELECT max(latest.revision) FROM p32.exam_schedule_revisions AS latest WHERE latest.request_id = req.request_id)
            AND p32.can_read_exam_schedule(u.user_id, 'examiner', req.request_id, seat.revision))
        ELSE EXISTS (SELECT 1 FROM p32.user_roles AS r WHERE r.user_id = u.user_id AND r.role_code = p_role)
        END AND CASE p_role
        WHEN 'examiner' THEN TRUE
        WHEN 'course_manager' THEN EXISTS (
          SELECT 1 FROM p32.projects AS p JOIN p32.course_manager_assignments AS a ON a.course_offering_id = p.course_offering_id
          WHERE p.project_id = p_project AND a.user_id = u.user_id)
        WHEN 'student' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'student')
        WHEN 'advisor' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'advisor')
        ELSE FALSE END;
    $recipients$;

    -- คืน NULL เมื่อผู้ใช้ไม่ได้เปิดรับช่องทางนั้น หรือยังไม่ผูก LINE
    CREATE FUNCTION p32.delivery_address(p_user UUID, p_channel TEXT)
      RETURNS TEXT LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $address$
      SELECT CASE p_channel
        WHEN 'email' THEN CASE WHEN s.email_enabled THEN u.email END
        WHEN 'line' THEN CASE WHEN s.line_enabled THEN l.line_user_id END END
      FROM p32.users AS u JOIN p32.notification_settings AS s USING (user_id) LEFT JOIN p32.line_links AS l USING (user_id)
      WHERE u.user_id = p_user;
    $address$;

    CREATE FUNCTION p32.queue_email(p_project UUID, p_event TEXT, p_roles TEXT[])
      RETURNS VOID LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $queue$
    BEGIN
      INSERT INTO p32.email_deliveries (user_id, project_id, recipient_role, event_key, channel)
      SELECT recipient.user_id, p_project, role.code, p_event, channel.code
      FROM unnest(p_roles) AS role(code) CROSS JOIN LATERAL p32.work_recipients(p_project, role.code, p_event) AS recipient
      CROSS JOIN (VALUES ('email'), ('line')) AS channel(code)
      WHERE p32.delivery_address(recipient.user_id, channel.code) IS NOT NULL
        -- ที่ปรึกษาที่อยู่ในคณะกรรมการได้ฉบับของกรรมการแล้ว ไม่ส่งเรื่องเดียวกันซ้ำในช่องทางเดิม
        AND (role.code <> 'advisor' OR NOT EXISTS (
          SELECT 1 FROM p32.email_deliveries AS seat WHERE seat.project_id = p_project AND seat.event_key = p_event
            AND seat.user_id = recipient.user_id AND seat.recipient_role = 'examiner' AND seat.channel = channel.code))
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'P32 notification queue failed: %', SQLSTATE;
    END;
    $queue$;

    -- จองรายการที่ถึงเวลา 5 นาที ถ้าระบบหยุดกลางทาง รายการจะกลับมาให้ลองใหม่
    CREATE FUNCTION p32.claim_deliveries(p_channel TEXT, p_limit INTEGER)
      RETURNS TABLE (delivery_id BIGINT, attempt_number SMALLINT, address TEXT, recipient_role TEXT, topic TEXT, retry_key UUID)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $claim$
    DECLARE
      item RECORD;
      tried SMALLINT;
    BEGIN
      FOR item IN
        SELECT d.* FROM p32.email_deliveries AS d
        WHERE d.status = 'pending' AND d.channel = p_channel AND d.next_attempt_at <= clock_timestamp()
        ORDER BY d.next_attempt_at, d.delivery_id LIMIT p_limit FOR UPDATE SKIP LOCKED
      LOOP
        SELECT COALESCE(max(a.attempt_number), 0) INTO tried FROM p32.email_delivery_attempts AS a WHERE a.delivery_id = item.delivery_id;
        SELECT p32.delivery_address(r.user_id, p_channel) INTO address
        FROM p32.work_recipients(item.project_id, item.recipient_role, item.event_key) AS r WHERE r.user_id = item.user_id;
        IF tried >= 4 OR item.created_at < clock_timestamp() - INTERVAL '24 hours' OR address IS NULL THEN
          UPDATE p32.email_deliveries AS d
          SET status = CASE WHEN tried >= 4 THEN 'failed' WHEN address IS NULL THEN 'skipped' ELSE 'expired' END
          WHERE d.delivery_id = item.delivery_id;
          CONTINUE;
        END IF;
        delivery_id := item.delivery_id;
        attempt_number := tried + 1;
        recipient_role := item.recipient_role;
        topic := split_part(item.event_key, ':', 1);
        retry_key := item.retry_key;
        INSERT INTO p32.email_delivery_attempts (delivery_id, attempt_number) VALUES (item.delivery_id, tried + 1);
        UPDATE p32.email_deliveries AS d SET next_attempt_at = clock_timestamp() + INTERVAL '5 minutes' WHERE d.delivery_id = item.delivery_id;
        RETURN NEXT;
      END LOOP;
    END;
    $claim$;

    -- p_error เป็น NULL เมื่อบริการรับข้อความแล้ว, p_permanent คือลองใหม่ก็ไม่สำเร็จ
    CREATE FUNCTION p32.record_delivery_attempt(p_delivery BIGINT, p_attempt SMALLINT, p_error TEXT, p_permanent BOOLEAN)
      RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $record$
    BEGIN
      UPDATE p32.email_delivery_attempts
      SET finished_at = clock_timestamp(), outcome = CASE WHEN p_error IS NULL THEN 'sent' ELSE 'failed' END, error_code = p_error
      WHERE delivery_id = p_delivery AND attempt_number = p_attempt AND outcome IS NULL;
      IF NOT FOUND THEN RETURN; END IF;
      IF p_error IS NULL THEN
        UPDATE p32.email_deliveries SET status = 'sent' WHERE delivery_id = p_delivery;
      ELSE
        UPDATE p32.email_deliveries
        SET status = CASE WHEN p_permanent OR p_attempt >= 4 THEN 'failed' ELSE status END,
          next_attempt_at = clock_timestamp() + CASE p_attempt WHEN 1 THEN INTERVAL '1 minute' WHEN 2 THEN INTERVAL '5 minutes' ELSE INTERVAL '30 minutes' END
        WHERE delivery_id = p_delivery AND status = 'pending';
      END IF;
    END;
    $record$;

    -- คืน NULL เมื่อบัญชีใช้งานไม่ได้ ไม่คืนรหัสผู้ใช้ LINE
    CREATE FUNCTION p32.get_my_notification_settings(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object(
        'email', jsonb_build_object('address', u.email, 'enabled', COALESCE(s.email_enabled, FALSE)),
        'line', jsonb_build_object('linked', l.user_id IS NOT NULL, 'enabled', COALESCE(s.line_enabled, FALSE)))
      FROM p32.users AS u LEFT JOIN p32.notification_settings AS s USING (user_id) LEFT JOIN p32.line_links AS l USING (user_id)
      WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL;
    $read$;

    CREATE FUNCTION p32.set_my_email_notifications(p_actor UUID, p_enabled BOOLEAN)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p32.get_my_notification_settings(p_actor) IS NULL THEN RETURN NULL; END IF;
      INSERT INTO p32.notification_settings (user_id, email_enabled) VALUES (p_actor, p_enabled)
      ON CONFLICT (user_id) DO UPDATE SET email_enabled = EXCLUDED.email_enabled, updated_at = clock_timestamp()
        WHERE notification_settings.email_enabled <> EXCLUDED.email_enabled;
      -- ปิดแล้วรายการที่ค้างต้องไม่ถูกส่ง แม้เปิดใหม่ภายหลัง
      IF NOT p_enabled THEN
        UPDATE p32.email_deliveries SET status = 'skipped' WHERE user_id = p_actor AND channel = 'email' AND status = 'pending';
      END IF;
      RETURN p32.get_my_notification_settings(p_actor);
    END;
    $write$;
`

const LINE_FUNCTIONS = `
    -- ยังไม่ผูก LINE จะเปิดไม่ได้ และคืนสถานะเดิม
    CREATE FUNCTION p32.set_my_line_notifications(p_actor UUID, p_enabled BOOLEAN)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p32.get_my_notification_settings(p_actor) IS NULL THEN RETURN NULL; END IF;
      UPDATE p32.notification_settings AS s SET line_enabled = p_enabled, updated_at = clock_timestamp()
      WHERE s.user_id = p_actor AND s.line_enabled <> p_enabled
        AND (NOT p_enabled OR EXISTS (SELECT 1 FROM p32.line_links AS l WHERE l.user_id = p_actor));
      IF NOT p_enabled THEN
        UPDATE p32.email_deliveries SET status = 'skipped' WHERE user_id = p_actor AND channel = 'line' AND status = 'pending';
      END IF;
      RETURN p32.get_my_notification_settings(p_actor);
    END;
    $write$;

    -- รหัสใหม่แทนรหัสเดิม จึงมีรหัสที่ใช้ได้ครั้งละหนึ่งรหัสต่อบัญชี
    CREATE FUNCTION p32.save_line_link_code(p_actor UUID, p_hash BYTEA)
      RETURNS TIMESTAMPTZ LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $code$
    DECLARE
      expiry TIMESTAMPTZ := clock_timestamp() + INTERVAL '10 minutes';
    BEGIN
      IF p32.get_my_notification_settings(p_actor) IS NULL THEN RETURN NULL; END IF;
      DELETE FROM p32.line_link_codes WHERE expires_at <= clock_timestamp();
      INSERT INTO p32.line_link_codes (user_id, code_hash, expires_at) VALUES (p_actor, p_hash, expiry)
      ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at;
      RETURN expiry;
    END;
    $code$;

    -- เจ้าของขอรหัสเพื่อรับแจ้งเตือน การผูกสำเร็จจึงเปิดรับให้เลย
    CREATE FUNCTION p32.confirm_line_link(p_hash BYTEA, p_line_user TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $link$
    DECLARE
      owner UUID;
    BEGIN
      DELETE FROM p32.line_link_codes WHERE code_hash = p_hash AND expires_at > clock_timestamp() RETURNING user_id INTO owner;
      IF owner IS NULL OR p32.get_my_notification_settings(owner) IS NULL THEN RETURN 'invalid'; END IF;
      INSERT INTO p32.line_links (user_id, line_user_id) VALUES (owner, p_line_user)
      ON CONFLICT (user_id) DO UPDATE SET line_user_id = EXCLUDED.line_user_id, linked_at = clock_timestamp();
      INSERT INTO p32.notification_settings (user_id, email_enabled, line_enabled) VALUES (owner, FALSE, TRUE)
      ON CONFLICT (user_id) DO UPDATE SET line_enabled = TRUE, updated_at = clock_timestamp();
      RETURN 'linked';
    EXCEPTION WHEN unique_violation THEN
      -- บัญชี LINE นี้ผูกกับผู้ใช้อื่นอยู่ รหัสยังไม่ถูกใช้ จึงลองใหม่ได้หลังยกเลิกที่บัญชีนั้น
      RETURN 'in_use';
    END;
    $link$;

    CREATE FUNCTION p32.unlink_line(p_user UUID)
      RETURNS VOID LANGUAGE sql SET search_path TO pg_catalog, pg_temp
    AS $unlink$
      DELETE FROM p32.line_link_codes WHERE user_id = p_user;
      DELETE FROM p32.line_links WHERE user_id = p_user;
      UPDATE p32.notification_settings SET line_enabled = FALSE, updated_at = clock_timestamp() WHERE user_id = p_user AND line_enabled;
      UPDATE p32.email_deliveries SET status = 'skipped' WHERE user_id = p_user AND channel = 'line' AND status = 'pending';
    $unlink$;

    CREATE FUNCTION p32.unlink_my_line(p_actor UUID)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p32.get_my_notification_settings(p_actor) IS NULL THEN RETURN NULL; END IF;
      PERFORM p32.unlink_line(p_actor);
      RETURN p32.get_my_notification_settings(p_actor);
    END;
    $write$;

    -- ผู้ใช้บล็อกบัญชี LINE ของโครงงาน เหตุการณ์ที่เก่ากว่าการผูกครั้งล่าสุดไม่มีผล
    CREATE FUNCTION p32.forget_line_user(p_line_user TEXT, p_at TIMESTAMPTZ)
      RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $forget$
      SELECT p32.unlink_line(user_id) FROM p32.line_links WHERE line_user_id = p_line_user AND linked_at <= p_at;
    $forget$;
`

const FORMER_FUNCTIONS = `
    CREATE FUNCTION p32.email_recipients(p_project UUID, p_role TEXT, p_event TEXT)
      RETURNS TABLE (user_id UUID, email TEXT) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $recipients$
      SELECT u.user_id, u.email
      FROM p32.users AS u
      JOIN p32.notification_settings AS s ON s.user_id = u.user_id AND s.email_enabled
      WHERE u.is_active AND u.email_verified_at IS NOT NULL AND CASE p_role
        -- ผู้ที่อยู่ในกำหนดสอบฉบับล่าสุดของคำขอนี้และยังเปิดดูได้ ทั้งประธาน กรรมการ และที่ปรึกษาในคณะกรรมการ
        WHEN 'examiner' THEN EXISTS (
          SELECT 1 FROM p32.exam_requests AS req JOIN p32.exam_schedule_members AS seat ON seat.request_id = req.request_id
          WHERE req.project_id = p_project AND req.request_id::text = split_part(p_event, ':', 2) AND seat.user_id = u.user_id
            AND seat.revision = (SELECT max(latest.revision) FROM p32.exam_schedule_revisions AS latest WHERE latest.request_id = req.request_id)
            AND p32.can_read_exam_schedule(u.user_id, 'examiner', req.request_id, seat.revision))
        ELSE EXISTS (SELECT 1 FROM p32.user_roles AS r WHERE r.user_id = u.user_id AND r.role_code = p_role)
        END AND CASE p_role
        WHEN 'examiner' THEN TRUE
        WHEN 'course_manager' THEN EXISTS (
          SELECT 1 FROM p32.projects AS p JOIN p32.course_manager_assignments AS a ON a.course_offering_id = p.course_offering_id
          WHERE p.project_id = p_project AND a.user_id = u.user_id)
        WHEN 'student' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'student')
        WHEN 'advisor' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'advisor')
        ELSE FALSE END;
    $recipients$;

    CREATE FUNCTION p32.queue_email(p_project UUID, p_event TEXT, p_roles TEXT[])
      RETURNS VOID LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $queue$
    BEGIN
      INSERT INTO p32.email_deliveries (user_id, project_id, recipient_role, event_key)
      SELECT recipient.user_id, p_project, role.code, p_event
      FROM unnest(p_roles) AS role(code) CROSS JOIN LATERAL p32.email_recipients(p_project, role.code, p_event) AS recipient
      -- ที่ปรึกษาที่อยู่ในคณะกรรมการได้ฉบับของกรรมการแล้ว ไม่ส่งเรื่องเดียวกันซ้ำ
      WHERE role.code <> 'advisor' OR NOT EXISTS (
        SELECT 1 FROM p32.email_deliveries AS seat WHERE seat.project_id = p_project AND seat.event_key = p_event
          AND seat.user_id = recipient.user_id AND seat.recipient_role = 'examiner')
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'P32 email queue failed: %', SQLSTATE;
    END;
    $queue$;

    CREATE FUNCTION p32.claim_email_deliveries(p_limit INTEGER)
      RETURNS TABLE (delivery_id BIGINT, attempt_number SMALLINT, email TEXT, recipient_role TEXT, topic TEXT)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $claim$
    DECLARE
      item RECORD;
      tried SMALLINT;
    BEGIN
      FOR item IN
        SELECT d.* FROM p32.email_deliveries AS d
        WHERE d.status = 'pending' AND d.next_attempt_at <= clock_timestamp()
        ORDER BY d.next_attempt_at, d.delivery_id LIMIT p_limit FOR UPDATE SKIP LOCKED
      LOOP
        SELECT COALESCE(max(a.attempt_number), 0) INTO tried FROM p32.email_delivery_attempts AS a WHERE a.delivery_id = item.delivery_id;
        SELECT r.email INTO email FROM p32.email_recipients(item.project_id, item.recipient_role, item.event_key) AS r WHERE r.user_id = item.user_id;
        IF tried >= 4 OR item.created_at < clock_timestamp() - INTERVAL '24 hours' OR email IS NULL THEN
          UPDATE p32.email_deliveries AS d
          SET status = CASE WHEN tried >= 4 THEN 'failed' WHEN email IS NULL THEN 'skipped' ELSE 'expired' END
          WHERE d.delivery_id = item.delivery_id;
          CONTINUE;
        END IF;
        delivery_id := item.delivery_id;
        attempt_number := tried + 1;
        recipient_role := item.recipient_role;
        topic := split_part(item.event_key, ':', 1);
        INSERT INTO p32.email_delivery_attempts (delivery_id, attempt_number) VALUES (item.delivery_id, tried + 1);
        UPDATE p32.email_deliveries AS d SET next_attempt_at = clock_timestamp() + INTERVAL '5 minutes' WHERE d.delivery_id = item.delivery_id;
        RETURN NEXT;
      END LOOP;
    END;
    $claim$;

    CREATE FUNCTION p32.get_my_notification_settings(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object('address', u.email, 'enabled', COALESCE(s.email_enabled, FALSE))
      FROM p32.users AS u LEFT JOIN p32.notification_settings AS s USING (user_id)
      WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL;
    $read$;

    CREATE FUNCTION p32.set_my_email_notifications(p_actor UUID, p_enabled BOOLEAN)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p32.get_my_notification_settings(p_actor) IS NULL THEN RETURN NULL; END IF;
      INSERT INTO p32.notification_settings (user_id, email_enabled) VALUES (p_actor, p_enabled)
      ON CONFLICT (user_id) DO UPDATE SET email_enabled = EXCLUDED.email_enabled, updated_at = clock_timestamp()
        WHERE notification_settings.email_enabled <> EXCLUDED.email_enabled;
      -- ปิดแล้วรายการที่ค้างต้องไม่ถูกส่ง แม้เปิดใหม่ภายหลัง
      IF NOT p_enabled THEN
        UPDATE p32.email_deliveries SET status = 'skipped' WHERE user_id = p_actor AND status = 'pending';
      END IF;
      RETURN p32.get_my_notification_settings(p_actor);
    END;
    $write$;

    CREATE FUNCTION p32.record_email_attempt(p_delivery BIGINT, p_attempt SMALLINT, p_error TEXT)
      RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $record$
    BEGIN
      UPDATE p32.email_delivery_attempts
      SET finished_at = clock_timestamp(), outcome = CASE WHEN p_error IS NULL THEN 'sent' ELSE 'failed' END, error_code = p_error
      WHERE delivery_id = p_delivery AND attempt_number = p_attempt AND outcome IS NULL;
      IF NOT FOUND THEN RETURN; END IF;
      IF p_error IS NULL THEN
        UPDATE p32.email_deliveries SET status = 'sent' WHERE delivery_id = p_delivery;
      ELSE
        UPDATE p32.email_deliveries
        SET status = CASE WHEN p_attempt >= 4 THEN 'failed' ELSE status END,
          next_attempt_at = clock_timestamp() + CASE p_attempt WHEN 1 THEN INTERVAL '1 minute' WHEN 2 THEN INTERVAL '5 minutes' ELSE INTERVAL '30 minutes' END
        WHERE delivery_id = p_delivery AND status = 'pending';
      END IF;
    END;
    $record$;`

export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.notification_settings ADD COLUMN line_enabled BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE p32.line_links (
      user_id UUID PRIMARY KEY REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      line_user_id TEXT NOT NULL UNIQUE CHECK (line_user_id ~ '^U[0-9a-f]{32}$'),
      linked_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    CREATE TABLE p32.line_link_codes (
      user_id UUID PRIMARY KEY REFERENCES p32.users (user_id) ON DELETE CASCADE,
      code_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(code_hash) = 32),
      expires_at TIMESTAMPTZ NOT NULL
    );
    REVOKE ALL ON TABLE p32.line_links, p32.line_link_codes FROM PUBLIC, p32_app;

    ALTER TABLE p32.email_deliveries
      ADD COLUMN channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'line')),
      -- LINE ใช้กันส่งซ้ำ ต้องคงเดิมทุกครั้งที่ลองใหม่
      ADD COLUMN retry_key UUID NOT NULL DEFAULT gen_random_uuid(),
      DROP CONSTRAINT email_deliveries_project_id_event_key_user_id_recipient_rol_key,
      ADD CONSTRAINT email_deliveries_once_per_channel_key UNIQUE (project_id, event_key, user_id, recipient_role, channel);
    COMMENT ON TABLE p32.email_deliveries IS 'Notification queue for every channel (email and LINE), see column channel';

    DROP FUNCTION p32.claim_email_deliveries(INTEGER), p32.record_email_attempt(BIGINT, SMALLINT, TEXT), p32.queue_email(UUID, TEXT, TEXT[]),
      p32.email_recipients(UUID, TEXT, TEXT), p32.set_my_email_notifications(UUID, BOOLEAN), p32.get_my_notification_settings(UUID);
${NEW_FUNCTIONS}
${LINE_FUNCTIONS}
    REVOKE ALL ON FUNCTION p32.work_recipients(UUID, TEXT, TEXT), p32.delivery_address(UUID, TEXT), p32.queue_email(UUID, TEXT, TEXT[]),
      p32.unlink_line(UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_deliveries(TEXT, INTEGER), p32.record_delivery_attempt(BIGINT, SMALLINT, TEXT, BOOLEAN),
      p32.set_my_line_notifications(UUID, BOOLEAN), p32.save_line_link_code(UUID, BYTEA), p32.confirm_line_link(BYTEA, TEXT),
      p32.unlink_my_line(UUID), p32.forget_line_user(TEXT, TIMESTAMPTZ) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_deliveries(TEXT, INTEGER), p32.record_delivery_attempt(BIGINT, SMALLINT, TEXT, BOOLEAN),
      p32.set_my_line_notifications(UUID, BOOLEAN), p32.save_line_link_code(UUID, BYTEA), p32.confirm_line_link(BYTEA, TEXT),
      p32.unlink_my_line(UUID), p32.forget_line_user(TEXT, TIMESTAMPTZ) TO p32_app;

    INSERT INTO p32.privacy_notices (version, content)
    SELECT '0.5', jsonb_set(content, '{sections}', (
        SELECT jsonb_agg(jsonb_set(part, '{body}', to_jsonb(CASE number
          WHEN 2 THEN replace(part ->> 'body', 'การแจ้งเตือนทางอีเมลไม่บังคับ', 'การแจ้งเตือนทางอีเมลและ LINE ไม่บังคับ')
          WHEN 3 THEN replace(part ->> 'body', 'และบันทึกการเข้าสู่ระบบ ระบบใช้', 'รหัสผู้ใช้ LINE ระหว่างที่คุณเชื่อมต่อ LINE และบันทึกการเข้าสู่ระบบ ระบบใช้')
          WHEN 4 THEN (part ->> 'body') || E'\\nถ้าคุณเชื่อมต่อ LINE ระบบส่งผ่านบริการของ LINE ซึ่งจะได้รับข้อความแบบเดียวกันนี้ ยกเลิกการเชื่อมต่อหรือบล็อกบัญชี LINE ของโครงงานแล้ว ระบบลบรหัสผู้ใช้ LINE ของคุณทันที'
          ELSE part ->> 'body' END)) ORDER BY number)
        FROM jsonb_array_elements(content -> 'sections') WITH ORDINALITY AS s(part, number)
      )) || jsonb_build_object('label', 'ฉบับร่าง 0.5 · รอรับรอง')
    FROM p32.privacy_notices WHERE version = '0.4';
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.notification_settings, p32.line_links, p32.email_deliveries, p32.privacy_acknowledgements, p32.consent_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.line_links) OR EXISTS (SELECT 1 FROM p32.email_deliveries WHERE channel = 'line')
        OR EXISTS (SELECT 1 FROM p32.consent_events WHERE version = '0.5')
        OR EXISTS (SELECT 1 FROM p32.privacy_acknowledgements WHERE version = '0.5') THEN
        RAISE EXCEPTION 'LINE links, LINE delivery records or records that refer to privacy notice 0.5 exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DELETE FROM p32.privacy_notices WHERE version = '0.5';
    DROP FUNCTION p32.forget_line_user(TEXT, TIMESTAMPTZ), p32.unlink_my_line(UUID), p32.unlink_line(UUID), p32.confirm_line_link(BYTEA, TEXT),
      p32.save_line_link_code(UUID, BYTEA), p32.set_my_line_notifications(UUID, BOOLEAN), p32.record_delivery_attempt(BIGINT, SMALLINT, TEXT, BOOLEAN),
      p32.claim_deliveries(TEXT, INTEGER), p32.queue_email(UUID, TEXT, TEXT[]), p32.delivery_address(UUID, TEXT), p32.work_recipients(UUID, TEXT, TEXT),
      p32.set_my_email_notifications(UUID, BOOLEAN), p32.get_my_notification_settings(UUID);
    COMMENT ON TABLE p32.email_deliveries IS NULL;
    ALTER TABLE p32.email_deliveries
      DROP CONSTRAINT email_deliveries_once_per_channel_key,
      ADD CONSTRAINT email_deliveries_project_id_event_key_user_id_recipient_rol_key UNIQUE (project_id, event_key, user_id, recipient_role),
      DROP COLUMN channel, DROP COLUMN retry_key;
    DROP TABLE p32.line_link_codes, p32.line_links RESTRICT;
    ALTER TABLE p32.notification_settings DROP COLUMN line_enabled;
${FORMER_FUNCTIONS}
    REVOKE ALL ON FUNCTION p32.email_recipients(UUID, TEXT, TEXT), p32.queue_email(UUID, TEXT, TEXT[]),
      p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_email_deliveries(INTEGER), p32.record_email_attempt(BIGINT, SMALLINT, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_email_deliveries(INTEGER), p32.record_email_attempt(BIGINT, SMALLINT, TEXT) TO p32_app;
  `)
}
