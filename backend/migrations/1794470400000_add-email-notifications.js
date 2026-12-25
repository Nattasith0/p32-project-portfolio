// CFR-09.01 และ 09.03–09.09: แจ้งเตือนรายงานความก้าวหน้าทางอีเมลแก่ผู้ที่เปิดรับ
// trigger เข้าคิวใน transaction เดียวกับงานหลัก ส่วนการส่งจริงทำภายหลังโดย Backend งานหลักจึงไม่รอและไม่ล้มตามอีเมล
// คิวเก็บเฉพาะผู้รับและเหตุการณ์ ไม่เก็บที่อยู่อีเมลหรือข้อความ ที่อยู่และสิทธิ์อ่านใหม่ทุกครั้งก่อนส่ง
// ประกาศฉบับร่าง 0.3 บอกว่าอีเมลส่งผ่านบริการของ Google ทุกบัญชีจึงต้องรับทราบใหม่
export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.notification_settings (
      user_id UUID PRIMARY KEY REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      email_enabled BOOLEAN NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    CREATE TABLE p32.email_deliveries (
      delivery_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      project_id UUID NOT NULL REFERENCES p32.projects (project_id) ON DELETE CASCADE,
      recipient_role TEXT NOT NULL CHECK (recipient_role IN ('student', 'advisor', 'course_manager')),
      event_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped', 'expired')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      UNIQUE (project_id, event_key, user_id, recipient_role)
    );
    CREATE INDEX email_deliveries_pending_idx ON p32.email_deliveries (next_attempt_at) WHERE status = 'pending';
    -- ส่งครั้งแรกและลองใหม่ไม่เกิน 3 ครั้ง ผลว่างคือระบบหยุดก่อนรู้ผล
    CREATE TABLE p32.email_delivery_attempts (
      delivery_id BIGINT NOT NULL REFERENCES p32.email_deliveries (delivery_id) ON DELETE CASCADE,
      attempt_number SMALLINT NOT NULL CHECK (attempt_number BETWEEN 1 AND 4),
      started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      finished_at TIMESTAMPTZ,
      outcome TEXT CHECK (outcome IN ('sent', 'failed')),
      error_code TEXT CHECK (error_code ~ '^[A-Za-z0-9_]{1,60}$'),
      PRIMARY KEY (delivery_id, attempt_number),
      CHECK ((outcome IS NULL) = (finished_at IS NULL)),
      CHECK (error_code IS NULL OR outcome = 'failed')
    );
    REVOKE ALL ON TABLE p32.notification_settings, p32.email_deliveries, p32.email_delivery_attempts FROM PUBLIC, p32_app;

    INSERT INTO p32.privacy_notices (version, content)
    SELECT '0.3', jsonb_set(content, '{sections}', (
        SELECT jsonb_agg(jsonb_set(part, '{body}', to_jsonb(CASE number
          WHEN 2 THEN (part ->> 'body') || E'\\nการแจ้งเตือนทางอีเมลไม่บังคับ ปิดอยู่จนกว่าคุณจะเปิดเอง และปิดได้ทุกเมื่อที่หน้าโปรไฟล์'
          WHEN 4 THEN (part ->> 'body') || E'\\nถ้าคุณเปิดรับแจ้งเตือนทางอีเมล ระบบส่งผ่าน Gmail ของ Google ซึ่งจะได้รับที่อยู่อีเมลของคุณ ข้อความบอกเพียงว่ามีรายการใหม่พร้อมลิงก์เข้าระบบ'
          ELSE part ->> 'body' END)) ORDER BY number)
        FROM jsonb_array_elements(content -> 'sections') WITH ORDINALITY AS s(part, number)
      )) || jsonb_build_object('label', 'ฉบับร่าง 0.3 · รอรับรอง')
    FROM p32.privacy_notices WHERE version = '0.2';

    -- ผู้รับที่บัญชีใช้งานได้ ยังมีบทบาทและยังเกี่ยวข้องกับโครงงาน และเปิดรับอีเมล
    CREATE FUNCTION p32.email_recipients(p_project UUID, p_role TEXT)
      RETURNS TABLE (user_id UUID, email TEXT) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $recipients$
      SELECT u.user_id, u.email
      FROM p32.users AS u
      JOIN p32.user_roles AS r ON r.user_id = u.user_id AND r.role_code = p_role
      JOIN p32.notification_settings AS s ON s.user_id = u.user_id AND s.email_enabled
      WHERE u.is_active AND u.email_verified_at IS NOT NULL AND CASE p_role
        WHEN 'course_manager' THEN EXISTS (
          SELECT 1 FROM p32.projects AS p JOIN p32.course_manager_assignments AS a ON a.course_offering_id = p.course_offering_id
          WHERE p.project_id = p_project AND a.user_id = u.user_id)
        WHEN 'student' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'student')
        WHEN 'advisor' THEN EXISTS (
          SELECT 1 FROM p32.project_participants AS m WHERE m.project_id = p_project AND m.user_id = u.user_id AND m.relationship = 'advisor')
        ELSE FALSE END;
    $recipients$;

    -- CFR-09.08: การเข้าคิวที่ผิดพลาดต้องไม่ทำให้งานหลักถูกยกเลิก
    CREATE FUNCTION p32.queue_email(p_project UUID, p_event TEXT, p_roles TEXT[])
      RETURNS VOID LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $queue$
    BEGIN
      INSERT INTO p32.email_deliveries (user_id, project_id, recipient_role, event_key)
      SELECT recipient.user_id, p_project, role.code, p_event
      FROM unnest(p_roles) AS role(code) CROSS JOIN LATERAL p32.email_recipients(p_project, role.code) AS recipient
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'P32 email queue failed: %', SQLSTATE;
    END;
    $queue$;

    CREATE FUNCTION p32.queue_report_email()
      RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $event$
    DECLARE
      report TEXT := format('report:%s:%s:', NEW.round_number, NEW.version_number);
    BEGIN
      IF TG_TABLE_NAME = 'report_versions' THEN
        PERFORM p32.queue_email(NEW.project_id, report || 'submitted', ARRAY['advisor']);
      ELSIF NEW.review_stage = 'course_manager' THEN
        PERFORM p32.queue_email(NEW.project_id, report || 'manager_reviewed', ARRAY['student']);
      ELSIF NEW.decision = 'approved' THEN
        PERFORM p32.queue_email(NEW.project_id, report || 'advisor_approved', ARRAY['student', 'course_manager']);
      ELSE
        PERFORM p32.queue_email(NEW.project_id, report || 'changes_requested', ARRAY['student']);
      END IF;
      RETURN NULL;
    END;
    $event$;
    CREATE TRIGGER queue_report_email AFTER INSERT ON p32.report_versions FOR EACH ROW EXECUTE FUNCTION p32.queue_report_email();
    CREATE TRIGGER queue_report_email AFTER INSERT ON p32.report_reviews FOR EACH ROW EXECUTE FUNCTION p32.queue_report_email();

    -- คืน NULL เมื่อบัญชีใช้งานไม่ได้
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

    -- จองรายการที่ถึงเวลา 5 นาที ถ้าระบบหยุดกลางทาง รายการจะกลับมาให้ลองใหม่
    CREATE FUNCTION p32.claim_email_deliveries(p_limit INTEGER)
      RETURNS TABLE (delivery_id BIGINT, attempt_number SMALLINT, email TEXT, recipient_role TEXT)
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
        SELECT r.email INTO email FROM p32.email_recipients(item.project_id, item.recipient_role) AS r WHERE r.user_id = item.user_id;
        IF tried >= 4 OR item.created_at < clock_timestamp() - INTERVAL '24 hours' OR email IS NULL THEN
          UPDATE p32.email_deliveries AS d
          SET status = CASE WHEN tried >= 4 THEN 'failed' WHEN email IS NULL THEN 'skipped' ELSE 'expired' END
          WHERE d.delivery_id = item.delivery_id;
          CONTINUE;
        END IF;
        delivery_id := item.delivery_id;
        attempt_number := tried + 1;
        recipient_role := item.recipient_role;
        INSERT INTO p32.email_delivery_attempts (delivery_id, attempt_number) VALUES (item.delivery_id, tried + 1);
        UPDATE p32.email_deliveries AS d SET next_attempt_at = clock_timestamp() + INTERVAL '5 minutes' WHERE d.delivery_id = item.delivery_id;
        RETURN NEXT;
      END LOOP;
    END;
    $claim$;

    -- p_error เป็น NULL เมื่อบริการอีเมลรับข้อความแล้ว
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
    $record$;

    REVOKE ALL ON FUNCTION p32.email_recipients(UUID, TEXT), p32.queue_email(UUID, TEXT, TEXT[]), p32.queue_report_email(),
      p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_email_deliveries(INTEGER), p32.record_email_attempt(BIGINT, SMALLINT, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_my_notification_settings(UUID), p32.set_my_email_notifications(UUID, BOOLEAN),
      p32.claim_email_deliveries(INTEGER), p32.record_email_attempt(BIGINT, SMALLINT, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.notification_settings, p32.email_deliveries, p32.privacy_acknowledgements, p32.consent_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.notification_settings) OR EXISTS (SELECT 1 FROM p32.email_deliveries)
        OR EXISTS (SELECT 1 FROM p32.consent_events WHERE version = '0.3')
        OR EXISTS (SELECT 1 FROM p32.privacy_acknowledgements WHERE version = '0.3') THEN
        RAISE EXCEPTION 'Email notification records or records that refer to privacy notice 0.3 exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP TRIGGER queue_report_email ON p32.report_reviews;
    DROP TRIGGER queue_report_email ON p32.report_versions;
    DROP FUNCTION p32.record_email_attempt(BIGINT, SMALLINT, TEXT), p32.claim_email_deliveries(INTEGER),
      p32.set_my_email_notifications(UUID, BOOLEAN), p32.get_my_notification_settings(UUID),
      p32.queue_report_email(), p32.queue_email(UUID, TEXT, TEXT[]), p32.email_recipients(UUID, TEXT);
    DELETE FROM p32.privacy_notices WHERE version = '0.3';
    DROP TABLE p32.email_delivery_attempts, p32.email_deliveries, p32.notification_settings RESTRICT;
  `)
}
