// CFR-09.10–09.21: ขยายอีเมลแจ้งเตือนจากรายงานไปยังคำขอทำต่อ คำขอสอบ กำหนดสอบ ผลสอบ แก้หลังสอบ เล่ม หลักฐานส่งเล่ม และข้อยกเว้นรายงาน
// ใช้คิว การเปิดรับ และการลองใหม่ชุดเดิม เพิ่มผู้รับที่เป็นกรรมการสอบ และบอกตัวส่งว่าเป็นเรื่องใดเพื่อเลือกลิงก์
// กรณีพิเศษไม่แจ้ง เพราะนักศึกษาไม่มีสิทธิ์เปิดดู (ข้อยืนยันเจ้าของ 23 ธันวาคม 2569)
const TABLES = [
  'continuation_requests', 'continuation_decisions', 'exam_requests', 'exam_advisor_reviews', 'exam_document_reviews', 'exam_eligibility_decisions',
  'exam_results', 'exam_correction_versions', 'exam_correction_reviews', 'thesis_versions', 'thesis_reviews', 'thesis_binding_decisions',
  'thesis_receipt_submissions', 'thesis_receipt_reviews', 'report_late_exceptions',
]

const REPORT_ONLY = `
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
`

const ALL_WORK = `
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
`

const DROP = (event) => `
    DROP FUNCTION p32.claim_email_deliveries(INTEGER), p32.queue_email(UUID, TEXT, TEXT[]), p32.email_recipients(UUID, TEXT${event});`

const GRANTS = (event) => `
    REVOKE ALL ON FUNCTION p32.email_recipients(UUID, TEXT${event}), p32.queue_email(UUID, TEXT, TEXT[]),
      p32.claim_email_deliveries(INTEGER) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.claim_email_deliveries(INTEGER) TO p32_app;`

export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.email_deliveries DROP CONSTRAINT email_deliveries_recipient_role_check;
    ALTER TABLE p32.email_deliveries ADD CONSTRAINT email_deliveries_recipient_role_check
      CHECK (recipient_role IN ('student', 'advisor', 'course_manager', 'examiner'));
${DROP('')}
${ALL_WORK}
    CREATE FUNCTION p32.queue_work_email()
      RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $event$
    DECLARE
      project UUID;
    BEGIN
      IF TG_TABLE_NAME IN ('continuation_requests', 'exam_requests', 'report_late_exceptions') THEN
        project := NEW.project_id;
      ELSIF TG_TABLE_NAME = 'continuation_decisions' THEN
        SELECT req.project_id INTO project FROM p32.continuation_requests AS req WHERE req.request_id = NEW.request_id;
      ELSE
        SELECT req.project_id INTO project FROM p32.exam_requests AS req WHERE req.request_id = NEW.request_id;
      END IF;

      CASE TG_TABLE_NAME
        WHEN 'continuation_requests' THEN
          PERFORM p32.queue_email(project, format('continuation:%s:submitted', NEW.request_id), ARRAY['advisor', 'course_manager']);
        WHEN 'continuation_decisions' THEN
          PERFORM p32.queue_email(project, format('continuation:%s:decided', NEW.request_id), ARRAY['student']);
        WHEN 'exam_requests' THEN
          PERFORM p32.queue_email(project, format('exam_request:%s:submitted', NEW.request_id), ARRAY['advisor']);
        WHEN 'exam_advisor_reviews' THEN
          PERFORM p32.queue_email(project, format('exam_request:%s:advisor_reviewed', NEW.request_id),
            CASE NEW.outcome WHEN 'certified' THEN ARRAY['course_manager'] ELSE ARRAY['student'] END);
        WHEN 'exam_document_reviews' THEN
          PERFORM p32.queue_email(project, format('exam_request:%s:documents_reviewed', NEW.request_id), ARRAY['student']);
        WHEN 'exam_eligibility_decisions' THEN
          PERFORM p32.queue_email(project, format('exam_request:%s:eligibility_decided', NEW.request_id), ARRAY['student']);
        WHEN 'exam_schedule_revisions' THEN
          PERFORM p32.queue_email(project, format('exam_schedule:%s:%s', NEW.request_id, NEW.revision), ARRAY['examiner']);
          PERFORM p32.queue_email(project, format('exam_schedule:%s:%s', NEW.request_id, NEW.revision), ARRAY['student', 'advisor']);
        WHEN 'exam_results' THEN
          PERFORM p32.queue_email(project, format('exam_result:%s', NEW.request_id), ARRAY['examiner']);
          PERFORM p32.queue_email(project, format('exam_result:%s', NEW.request_id), ARRAY['student', 'advisor']);
        WHEN 'exam_correction_versions' THEN
          PERFORM p32.queue_email(project, format('exam_correction:%s:%s:submitted', NEW.request_id, NEW.version), ARRAY['advisor']);
        WHEN 'exam_correction_reviews' THEN
          PERFORM p32.queue_email(project, format('exam_correction:%s:%s:reviewed', NEW.request_id, NEW.version), ARRAY['student']);
        WHEN 'thesis_versions' THEN
          PERFORM p32.queue_email(project, format('thesis:%s:%s:submitted', NEW.request_id, NEW.version), ARRAY['advisor']);
        WHEN 'thesis_reviews' THEN
          PERFORM p32.queue_email(project, format('thesis:%s:%s:reviewed', NEW.request_id, NEW.version),
            CASE WHEN NEW.endorsed THEN ARRAY['student', 'course_manager'] ELSE ARRAY['student'] END);
        WHEN 'thesis_binding_decisions' THEN
          PERFORM p32.queue_email(project, format('thesis:%s:%s:binding_decided', NEW.request_id, NEW.version), ARRAY['student']);
        WHEN 'thesis_receipt_submissions' THEN
          PERFORM p32.queue_email(project, format('thesis_receipt:%s:%s:submitted', NEW.request_id, NEW.sequence), ARRAY['course_manager']);
        WHEN 'thesis_receipt_reviews' THEN
          PERFORM p32.queue_email(project, format('thesis_receipt:%s:%s:reviewed', NEW.request_id, NEW.sequence), ARRAY['student']);
        WHEN 'report_late_exceptions' THEN
          PERFORM p32.queue_email(project, format('report_exception:%s:%s', NEW.exception_id,
            CASE TG_OP WHEN 'INSERT' THEN 'granted' ELSE 'cancelled' END), ARRAY['student']);
      END CASE;
      RETURN NULL;
    END;
    $event$;
${TABLES.map((table) => `    CREATE TRIGGER queue_work_email AFTER INSERT ON p32.${table} FOR EACH ROW EXECUTE FUNCTION p32.queue_work_email();`).join('\n')}
    CREATE TRIGGER queue_cancelled_exception_email AFTER UPDATE ON p32.report_late_exceptions FOR EACH ROW
      WHEN (OLD.cancelled_at IS NULL AND NEW.cancelled_at IS NOT NULL) EXECUTE FUNCTION p32.queue_work_email();
    -- รายชื่อกรรมการบันทึกหลังแถวกำหนดสอบ จึงเข้าคิวตอน commit เมื่อรายชื่อครบแล้ว
    CREATE CONSTRAINT TRIGGER queue_work_email AFTER INSERT ON p32.exam_schedule_revisions
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION p32.queue_work_email();
    -- ล็อกโครงงานก่อนคำขอ เหมือนการประเมินของที่ปรึกษา ไม่เช่นนั้นสองงานรอกันเองแล้วอีเมลหาย
    CREATE FUNCTION p32.lock_project_before_decision()
      RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $lock$
    BEGIN
      PERFORM 1 FROM p32.projects AS project JOIN p32.continuation_requests AS req USING (project_id)
      WHERE req.request_id = NEW.request_id FOR KEY SHARE OF project;
      RETURN NEW;
    END;
    $lock$;
    CREATE TRIGGER lock_project_before_decision BEFORE INSERT ON p32.continuation_decisions
      FOR EACH ROW EXECUTE FUNCTION p32.lock_project_before_decision();
    REVOKE ALL ON FUNCTION p32.queue_work_email(), p32.lock_project_before_decision() FROM PUBLIC, p32_app;
${GRANTS(', TEXT')}
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.email_deliveries IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.email_deliveries WHERE event_key NOT LIKE 'report:%') THEN
        RAISE EXCEPTION 'Email records of requests, exams or theses exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
${[...TABLES, 'exam_schedule_revisions'].map((table) => `    DROP TRIGGER queue_work_email ON p32.${table};`).join('\n')}
    DROP TRIGGER queue_cancelled_exception_email ON p32.report_late_exceptions;
    DROP TRIGGER lock_project_before_decision ON p32.continuation_decisions;
    DROP FUNCTION p32.queue_work_email(), p32.lock_project_before_decision();
${DROP(', TEXT')}
${REPORT_ONLY}
${GRANTS('')}
    ALTER TABLE p32.email_deliveries DROP CONSTRAINT email_deliveries_recipient_role_check;
    ALTER TABLE p32.email_deliveries ADD CONSTRAINT email_deliveries_recipient_role_check
      CHECK (recipient_role IN ('student', 'advisor', 'course_manager'));
  `)
}
