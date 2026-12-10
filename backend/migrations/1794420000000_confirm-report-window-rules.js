// PLAN-12 รอบแก้ ตามกติกาที่เจ้าของยืนยันวันที่ 3 ธันวาคม 2569 และ PLAN12-REVIEW-01
// - หลังช่วงรับรอบ 3 ปิด รับเฉพาะข้อยกเว้น แม้ข้อมูลเดิมจะมีช่วงของรอบอื่นเปิดค้าง
// - งานส่งต่อไปช่วงของรอบหลังได้เท่านั้น ย้อนไปช่วงของรอบก่อนไม่ได้
// - ช่วงรับแก้ได้ทั้งเวลาเปิดและปิดก่อนปิดรับ และต้องเรียงรอบ 1 → 2 → 3 โดยไม่ซ้อนกัน
// - ข้อยกเว้นมีวันหมดอายุ ยกเลิกก่อนใช้ได้ และใช้ได้ครั้งเดียว
// - หลักฐานช่วงรับของฉบับใหม่เก็บช่วงของรอบต้นทาง ณ เวลารับ ใช้คำนวณความล่าช้า
// ข้อมูลจาก 1794416400000 ไม่ถูกเดาเพิ่ม: ข้อยกเว้นเดิมไม่มีวันหมดอายุจนกว่าผู้พิจารณาจะกำหนด และเติมช่วงต้นทาง
// เฉพาะฉบับที่รับผ่านช่วงของรอบตัวเอง ซึ่งหลักฐานคือค่าที่เก็บกับฉบับนั้นแล้ว
import { up as firstRoundUp } from './1794416400000_add-report-submission-windows.js'

const PREVIOUS_GRANT = 'p32.record_report_exception(UUID, UUID, SMALLINT, INTEGER, TEXT, TEXT)'
const NEW_GRANT = 'p32.record_report_exception(UUID, UUID, SMALLINT, INTEGER, TEXT, TEXT, TIMESTAMPTZ)'
const CANCEL = 'p32.cancel_report_exception(UUID, UUID, SMALLINT, UUID, TEXT)'
const SET_EXPIRY = 'p32.set_report_exception_expiry(UUID, UUID, SMALLINT, UUID, TIMESTAMPTZ)'

// ฟังก์ชันที่รอบนี้แทนที่ down อ่านนิยามเดิมจาก migration รอบแรกโดยตรง จึงคืนได้ตรงตัวโดยไม่คัดลอกซ้ำ
const REPLACED = [
  'report_window_rounds', 'report_exception_detail', 'report_acceptance', 'write_report_window',
  'get_student_report_receiving', 'list_report_receipts', 'list_advisor_report_exceptions',
]

function firstRoundDefinition(name) {
  const statements = []
  firstRoundUp({ sql: (text) => statements.push(text) })
  const match = new RegExp(`CREATE (?:OR REPLACE )?FUNCTION p32\\.${name}\\([\\s\\S]*?AS (\\$\\w+\\$)[\\s\\S]*?\\1;`)
    .exec(statements.join('\n'))
  if (!match) throw new Error('Previous report function not found: ' + name)
  return match[0].replace(/^CREATE (?:OR REPLACE )?FUNCTION/, 'CREATE OR REPLACE FUNCTION')
}

export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.report_late_exceptions
      ADD COLUMN expires_at TIMESTAMPTZ CHECK (isfinite(expires_at)),
      ADD COLUMN expiry_set_by UUID REFERENCES p32.users (user_id),
      ADD COLUMN expiry_set_at TIMESTAMPTZ,
      ADD COLUMN cancelled_by UUID REFERENCES p32.users (user_id),
      ADD COLUMN cancelled_at TIMESTAMPTZ,
      ADD COLUMN cancel_reason TEXT CHECK (char_length(cancel_reason) BETWEEN 1 AND 2000 AND cancel_reason ~ '[^[:space:]]'),
      ADD CONSTRAINT report_exception_expiry_recorded CHECK (num_nulls(expires_at, expiry_set_by, expiry_set_at) IN (0, 3)),
      ADD CONSTRAINT report_exception_cancel_recorded CHECK (num_nulls(cancelled_by, cancelled_at, cancel_reason) IN (0, 3));

    -- source_state: set = รอบต้นทางมีช่วงรับตอนรับงาน, unset = ยังไม่เคยตั้ง, NULL = ฉบับเดิมที่ไม่ได้บันทึกไว้
    ALTER TABLE p32.report_version_receipts
      ADD COLUMN source_state TEXT CHECK (source_state IN ('set', 'unset')),
      ADD COLUMN source_opens_at TIMESTAMPTZ,
      ADD COLUMN source_closes_at TIMESTAMPTZ,
      ADD CONSTRAINT report_receipt_source_consistent CHECK (
        num_nulls(source_opens_at, source_closes_at) = CASE WHEN source_state IS NOT DISTINCT FROM 'set' THEN 0 ELSE 2 END
      );

    UPDATE p32.report_version_receipts
    SET source_state = 'set', source_opens_at = window_opens_at, source_closes_at = window_closes_at
    WHERE channel = 'window' AND window_round = round_number;

    -- ทำงานภายใน transaction การส่ง ซึ่งล็อกช่วงรับของรายวิชาไว้แล้ว
    CREATE FUNCTION p32.record_receipt_source_window()
      RETURNS TRIGGER LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $source$
    BEGIN
      SELECT receiving.opens_at, receiving.closes_at INTO NEW.source_opens_at, NEW.source_closes_at
      FROM p32.projects AS project
      JOIN p32.report_windows AS receiving
        ON receiving.course_offering_id = project.course_offering_id AND receiving.round_number = NEW.round_number
      WHERE project.project_id = NEW.project_id;
      NEW.source_state := CASE WHEN FOUND THEN 'set' ELSE 'unset' END;
      RETURN NEW;
    END;
    $source$;

    CREATE TRIGGER report_receipt_source_window
    BEFORE INSERT ON p32.report_version_receipts
    FOR EACH ROW EXECUTE FUNCTION p32.record_receipt_source_window();

    -- สถานะของข้อยกเว้นจุดเดียว pending เท่านั้นที่ใช้ส่งได้
    CREATE FUNCTION p32.report_exception_state(p_exception UUID, p_now TIMESTAMPTZ)
      RETURNS TEXT LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $state$
      SELECT CASE
        WHEN EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = item.exception_id) THEN 'used'
        WHEN item.cancelled_at IS NOT NULL THEN 'cancelled'
        WHEN NOT p32.is_current_project_advisor(item.project_id, item.decided_by) THEN 'decider_inactive'
        WHEN item.expires_at IS NULL THEN 'needs_expiry'
        WHEN p_now >= item.expires_at THEN 'expired'
        ELSE 'pending' END
      FROM p32.report_late_exceptions AS item
      WHERE item.exception_id = p_exception;
    $state$;

    CREATE OR REPLACE FUNCTION p32.report_window_rounds(p_offering UUID, p_now TIMESTAMPTZ)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rounds$
      SELECT jsonb_agg(jsonb_build_object(
          'roundNumber', round.number, 'revision', COALESCE(receiving.revision, 0),
          'opensAt', receiving.opens_at, 'closesAt', receiving.closes_at,
          'state', CASE WHEN receiving.opens_at IS NULL THEN 'unset' WHEN p_now < receiving.opens_at THEN 'upcoming'
            WHEN p_now < receiving.closes_at THEN 'open' ELSE 'closed' END,
          -- รอบที่ช่วงเวลาซ้อนหรือผิดลำดับกับรอบนี้ เกิดได้เฉพาะข้อมูลที่บันทึกก่อนมีกติกาลำดับ
          'conflictsWith', COALESCE((
            SELECT jsonb_agg(other.round_number ORDER BY other.round_number)
            FROM p32.report_windows AS other
            WHERE other.course_offering_id = p_offering
              AND ((other.round_number < round.number AND other.closes_at > receiving.opens_at)
                OR (other.round_number > round.number AND receiving.closes_at > other.opens_at))
          ), '[]'::JSONB)
        ) ORDER BY round.number)
      FROM generate_series(1, 3) AS round(number)
      LEFT JOIN p32.report_windows AS receiving
        ON receiving.course_offering_id = p_offering AND receiving.round_number = round.number;
    $rounds$;

    CREATE OR REPLACE FUNCTION p32.report_exception_detail(p_exception UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $detail$
      SELECT jsonb_build_object('decidedByName', decider.display_name, 'decidedAt', permitted.decided_at,
        'reason', permitted.reason, 'scope', permitted.scope, 'expiresAt', permitted.expires_at)
      FROM p32.report_late_exceptions AS permitted
      JOIN p32.users AS decider ON decider.user_id = permitted.decided_by
      WHERE permitted.exception_id = p_exception;
    $detail$;

    -- กฎรับงานจุดเดียว ใช้ทั้งตอนส่งจริงและตอนแสดงสถานะ
    -- 1) ช่วงรอบ 3 ปิดแล้ว: ปิดรับทั่วไป รับเฉพาะข้อยกเว้นที่ใช้ได้ ตรงรอบและฉบับ
    -- 2) รอบต้นทางยังไม่ถึงเวลาเปิด ปฏิเสธ  3) ช่วงของรอบต้นทางที่เปิดอยู่  4) ช่วงของรอบหลังที่เปิดอยู่
    CREATE OR REPLACE FUNCTION p32.report_acceptance(p_project UUID, p_round SMALLINT, p_base INTEGER, p_now TIMESTAMPTZ)
      RETURNS TABLE (decision TEXT, window_round SMALLINT, window_revision INTEGER,
        opens_at TIMESTAMPTZ, closes_at TIMESTAMPTZ, exception_id UUID)
      LANGUAGE plpgsql VOLATILE SET search_path TO pg_catalog, pg_temp
    AS $accept$
    DECLARE
      offering UUID;
      own p32.report_windows%ROWTYPE;
      later p32.report_windows%ROWTYPE;
      permitted UUID;
    BEGIN
      SELECT project.course_offering_id INTO offering FROM p32.projects AS project WHERE project.project_id = p_project;

      IF EXISTS (SELECT 1 FROM p32.report_windows AS item
        WHERE item.course_offering_id = offering AND item.round_number = 3 AND p_now >= item.closes_at) THEN
        -- ล็อกความเป็นที่ปรึกษาของผู้พิจารณาไว้จนรับงานเสร็จ การถอนสิทธิ์พร้อมกันจึงเกิดก่อนหรือหลังการรับทั้งชุด
        SELECT item.exception_id INTO permitted
        FROM p32.report_late_exceptions AS item
        JOIN p32.project_participants AS assignment ON assignment.project_id = item.project_id
          AND assignment.user_id = item.decided_by AND assignment.relationship = 'advisor'
        JOIN p32.users AS account ON account.user_id = item.decided_by
          AND account.is_active AND account.email_verified_at IS NOT NULL
        JOIN p32.user_roles AS role ON role.user_id = item.decided_by AND role.role_code = 'advisor'
        WHERE item.project_id = p_project AND item.round_number = p_round AND item.base_version = p_base
          AND item.cancelled_at IS NULL AND p_now < item.expires_at
          AND NOT EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = item.exception_id)
        ORDER BY item.decided_at DESC LIMIT 1
        FOR SHARE OF assignment, account, role;
        RETURN QUERY SELECT (CASE WHEN permitted IS NULL THEN 'exception_required' ELSE 'exception' END)::TEXT,
          NULL::SMALLINT, NULL::INTEGER, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, permitted;
        RETURN;
      END IF;

      SELECT * INTO own FROM p32.report_windows AS item WHERE item.course_offering_id = offering AND item.round_number = p_round;
      IF own.opens_at IS NOT NULL AND p_now < own.opens_at THEN
        RETURN QUERY SELECT 'window_not_open'::TEXT, NULL::SMALLINT, NULL::INTEGER, own.opens_at, own.closes_at, NULL::UUID;
        RETURN;
      END IF;
      IF own.opens_at IS NOT NULL AND p_now < own.closes_at THEN
        RETURN QUERY SELECT 'window'::TEXT, own.round_number, own.revision, own.opens_at, own.closes_at, NULL::UUID;
        RETURN;
      END IF;

      SELECT * INTO later FROM p32.report_windows AS item
      WHERE item.course_offering_id = offering AND item.round_number > p_round
        AND item.opens_at <= p_now AND p_now < item.closes_at
      ORDER BY item.round_number LIMIT 1;
      IF FOUND THEN
        RETURN QUERY SELECT 'window'::TEXT, later.round_number, later.revision, later.opens_at, later.closes_at, NULL::UUID;
        RETURN;
      END IF;

      RETURN QUERY SELECT (CASE WHEN own.opens_at IS NULL THEN 'window_unset' ELSE 'window_closed' END)::TEXT,
        NULL::SMALLINT, NULL::INTEGER, own.opens_at, own.closes_at, NULL::UUID;
    END;
    $accept$;

    CREATE OR REPLACE FUNCTION p32.write_report_window(
      p_actor UUID, p_offering UUID, p_round SMALLINT, p_revision INTEGER, p_opens TIMESTAMPTZ, p_closes TIMESTAMPTZ
    )
      RETURNS TABLE (outcome TEXT, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $write$
    DECLARE
      existing p32.report_windows%ROWTYPE;
      moment TIMESTAMPTZ;
      overlapping BOOLEAN;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 OR p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 2147483646
        OR p_opens IS NULL OR p_closes IS NULL OR NOT isfinite(p_opens) OR NOT isfinite(p_closes) THEN
        RETURN QUERY SELECT 'invalid'::TEXT, NULL::INTEGER;
        RETURN;
      END IF;
      IF p_closes <= p_opens THEN
        RETURN QUERY SELECT 'invalid_order'::TEXT, NULL::INTEGER;
        RETURN;
      END IF;

      PERFORM 1 FROM p32.course_manager_assignments AS assignment
      JOIN p32.users AS account ON account.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = assignment.user_id AND role.role_code = 'course_manager'
      WHERE assignment.course_offering_id = p_offering AND assignment.user_id = p_actor
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, account, role;
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::INTEGER;
        RETURN;
      END IF;

      -- การบันทึกช่วงรับของรายวิชาเดียวกันทำทีละคำขอ การตรวจลำดับจึงเห็นรอบอื่นที่เพิ่งบันทึก
      PERFORM 1 FROM p32.course_offerings AS offering WHERE offering.course_offering_id = p_offering FOR NO KEY UPDATE;
      SELECT * INTO existing FROM p32.report_windows AS item
      WHERE item.course_offering_id = p_offering AND item.round_number = p_round
      FOR UPDATE;
      moment := p32.report_clock();
      overlapping := EXISTS (SELECT 1 FROM p32.report_windows AS other
        WHERE other.course_offering_id = p_offering
          AND ((other.round_number < p_round AND other.closes_at > p_opens)
            OR (other.round_number > p_round AND p_closes > other.opens_at)));

      -- แก้ได้ก่อนปิดรับ ช่วงที่ปิดแล้วคงไว้ตามเดิม และเวลาปิดใหม่ต้องยังมาไม่ถึง
      IF p_revision <> COALESCE(existing.revision, 0) THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::INTEGER;
      ELSIF moment >= existing.closes_at THEN
        RETURN QUERY SELECT 'already_closed'::TEXT, NULL::INTEGER;
      ELSIF p_closes <= moment THEN
        RETURN QUERY SELECT 'close_in_past'::TEXT, NULL::INTEGER;
      ELSIF overlapping THEN
        RETURN QUERY SELECT 'sequence_conflict'::TEXT, NULL::INTEGER;
      ELSIF existing.course_offering_id IS NULL THEN
        INSERT INTO p32.report_windows AS item (course_offering_id, round_number, opens_at, closes_at, changed_by)
        VALUES (p_offering, p_round, p_opens, p_closes, p_actor);
        RETURN QUERY SELECT 'saved'::TEXT, 1;
      ELSE
        UPDATE p32.report_windows AS item
        SET revision = item.revision + 1, opens_at = p_opens, closes_at = p_closes,
          changed_by = p_actor, changed_at = clock_timestamp()
        WHERE item.course_offering_id = p_offering AND item.round_number = p_round;
        RETURN QUERY SELECT 'saved'::TEXT, existing.revision + 1;
      END IF;
    END;
    $write$;

    CREATE OR REPLACE FUNCTION p32.get_student_report_receiving(p_actor UUID, p_project UUID, p_round SMALLINT)
      RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $receiving$
    DECLARE
      offering UUID;
      moment TIMESTAMPTZ;
      latest INTEGER;
      base INTEGER;
      acceptance RECORD;
      next_item JSONB;
    BEGIN
      SELECT project.course_offering_id INTO offering
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id
      WHERE p_round BETWEEN 1 AND 3 AND member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL;
      IF NOT FOUND THEN
        RETURN NULL;
      END IF;

      moment := p32.report_clock();
      SELECT max(version_number) INTO latest FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round;
      IF latest IS NULL THEN
        base := 0;
      ELSIF EXISTS (SELECT 1 FROM p32.report_reviews WHERE project_id = p_project AND round_number = p_round
        AND version_number = latest AND review_stage = 'advisor' AND decision = 'changes_requested') THEN
        base := latest;
      END IF;

      IF base IS NOT NULL THEN
        SELECT * INTO acceptance FROM p32.report_acceptance(p_project, p_round, base, moment);
        next_item := jsonb_build_object('baseVersion', base, 'decision', acceptance.decision,
          'windowRound', acceptance.window_round, 'opensAt', acceptance.opens_at, 'closesAt', acceptance.closes_at,
          'exception', p32.report_exception_detail(acceptance.exception_id),
          'sourceState', CASE WHEN EXISTS (SELECT 1 FROM p32.report_windows AS source
            WHERE source.course_offering_id = offering AND source.round_number = p_round) THEN 'set' ELSE 'unset' END,
          -- เหตุที่ข้อยกเว้นล่าสุดของรายการนี้ใช้ไม่ได้ เพื่อบอกนักศึกษาให้ตรง
          'priorException', CASE WHEN acceptance.decision = 'exception_required' THEN (
            SELECT p32.report_exception_state(item.exception_id, moment) FROM p32.report_late_exceptions AS item
            WHERE item.project_id = p_project AND item.round_number = p_round AND item.base_version = base
            ORDER BY item.decided_at DESC, item.exception_id LIMIT 1) END);
      END IF;

      RETURN jsonb_build_object('windows', p32.report_window_rounds(offering, moment), 'next', next_item);
    END;
    $receiving$;

    -- หลักฐานช่วงรับของทุกฉบับในโครงงานที่บทบาทนั้นเกี่ยวข้องอยู่ คีย์ "โครงงาน:รอบต้นทาง:รุ่น"
    -- lateSeconds คิดจากช่วงรอบต้นทางที่เก็บกับฉบับเท่านั้น ไม่มีหลักฐานจะเป็น null
    CREATE OR REPLACE FUNCTION p32.list_report_receipts(p_actor UUID, p_role TEXT, p_projects UUID[])
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $receipts$
      WITH allowed AS (
        SELECT requested.project_id
        FROM (SELECT DISTINCT unnest(p_projects) AS project_id) AS requested
        WHERE (p_role IN ('student', 'course_manager')
            AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, p_role, requested.project_id)))
          OR (p_role = 'advisor' AND p32.is_current_project_advisor(requested.project_id, p_actor))
      )
      SELECT COALESCE(jsonb_object_agg(
        format('%s:%s:%s', receipt.project_id, receipt.round_number, receipt.version_number),
        jsonb_build_object('channel', receipt.channel, 'windowRound', receipt.window_round,
          'opensAt', receipt.window_opens_at, 'closesAt', receipt.window_closes_at,
          'exception', p32.report_exception_detail(receipt.exception_id),
          'sourceState', receipt.source_state, 'sourceClosesAt', receipt.source_closes_at,
          'lateSeconds', CASE WHEN receipt.source_state = 'set'
            THEN GREATEST(0, ceil(extract(epoch FROM version.submitted_at - receipt.source_closes_at)))::BIGINT END)), '{}'::JSONB)
      FROM allowed
      JOIN p32.report_version_receipts AS receipt USING (project_id)
      JOIN p32.report_versions AS version USING (project_id, round_number, version_number);
    $receipts$;

    DROP FUNCTION ${PREVIOUS_GRANT};
    CREATE FUNCTION p32.record_report_exception(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_base INTEGER, p_reason TEXT, p_scope TEXT, p_expires TIMESTAMPTZ
    )
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $grant$
    DECLARE
      latest INTEGER;
      moment TIMESTAMPTZ;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 OR p_base IS NULL OR p_base < 0
        OR p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 1 AND 2000 OR p_reason !~ '[^[:space:]]'
        OR p_scope IS NULL OR char_length(p_scope) NOT BETWEEN 1 AND 2000 OR p_scope !~ '[^[:space:]]'
        OR p_expires IS NULL OR NOT isfinite(p_expires) THEN
        RETURN 'invalid';
      END IF;

      PERFORM 1 FROM p32.project_participants AS assignment
      JOIN p32.users AS account ON account.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = assignment.user_id AND role.role_code = 'advisor'
      WHERE assignment.project_id = p_project AND assignment.user_id = p_actor AND assignment.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, account, role;
      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      PERFORM 1 FROM p32.projects WHERE project_id = p_project FOR NO KEY UPDATE;
      PERFORM 1 FROM p32.report_rounds WHERE project_id = p_project AND round_number = p_round FOR UPDATE;
      moment := p32.report_clock();

      IF NOT EXISTS (SELECT 1 FROM p32.report_windows AS receiving
        JOIN p32.projects AS project ON project.course_offering_id = receiving.course_offering_id
        WHERE project.project_id = p_project AND receiving.round_number = 3 AND moment >= receiving.closes_at) THEN
        RETURN 'not_available';
      END IF;

      SELECT max(version_number) INTO latest FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round;
      IF NOT ((p_base = 0 AND latest IS NULL) OR (p_base = latest AND EXISTS (
        SELECT 1 FROM p32.report_reviews WHERE project_id = p_project AND round_number = p_round
          AND version_number = latest AND review_stage = 'advisor' AND decision = 'changes_requested'))) THEN
        RETURN 'not_eligible';
      END IF;
      IF p_expires <= moment THEN
        RETURN 'expiry_in_past';
      END IF;

      IF EXISTS (SELECT 1 FROM p32.report_late_exceptions AS item
        WHERE item.project_id = p_project AND item.round_number = p_round AND item.base_version = p_base
          AND p32.report_exception_state(item.exception_id, moment) IN ('pending', 'needs_expiry')) THEN
        RETURN 'already_granted';
      END IF;

      INSERT INTO p32.report_late_exceptions (
        project_id, round_number, base_version, reason, scope, decided_by, decided_at, expires_at, expiry_set_by, expiry_set_at
      )
      VALUES (p_project, p_round, p_base, p_reason, p_scope, p_actor, moment, p_expires, p_actor, moment);
      RETURN 'granted';
    END;
    $grant$;

    -- ที่ปรึกษาปัจจุบันของโครงงานยกเลิกข้อยกเว้นที่ยังไม่ใช้และยังไม่หมดอายุ
    CREATE FUNCTION p32.cancel_report_exception(p_actor UUID, p_project UUID, p_round SMALLINT, p_exception UUID, p_reason TEXT)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $cancel$
    DECLARE
      item p32.report_late_exceptions%ROWTYPE;
      moment TIMESTAMPTZ;
    BEGIN
      IF p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 1 AND 2000 OR p_reason !~ '[^[:space:]]' THEN
        RETURN 'invalid';
      END IF;

      PERFORM 1 FROM p32.project_participants AS assignment
      JOIN p32.users AS account ON account.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = assignment.user_id AND role.role_code = 'advisor'
      WHERE assignment.project_id = p_project AND assignment.user_id = p_actor AND assignment.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, account, role;
      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      -- การส่งรายงานล็อกแถวเดียวกัน จึงได้ผลว่าใช้แล้วหรือยกเลิกแล้วอย่างใดอย่างหนึ่ง
      SELECT * INTO item FROM p32.report_late_exceptions AS target
      WHERE target.exception_id = p_exception AND target.project_id = p_project AND target.round_number = p_round
      FOR UPDATE;
      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;
      moment := p32.report_clock();

      IF EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = p_exception) THEN
        RETURN 'already_used';
      END IF;
      IF item.cancelled_at IS NOT NULL THEN
        RETURN 'already_cancelled';
      END IF;
      IF moment >= item.expires_at THEN
        RETURN 'expired';
      END IF;

      UPDATE p32.report_late_exceptions AS target
      SET cancelled_by = p_actor, cancelled_at = moment, cancel_reason = p_reason
      WHERE target.exception_id = p_exception;
      RETURN 'cancelled';
    END;
    $cancel$;

    -- ข้อยกเว้นที่บันทึกก่อนมีวันหมดอายุ: ผู้พิจารณาเดิมซึ่งยังเป็นที่ปรึกษากำหนดได้หนึ่งครั้ง
    CREATE FUNCTION p32.set_report_exception_expiry(p_actor UUID, p_project UUID, p_round SMALLINT, p_exception UUID, p_expires TIMESTAMPTZ)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $expiry$
    DECLARE
      item p32.report_late_exceptions%ROWTYPE;
      moment TIMESTAMPTZ;
    BEGIN
      IF p_expires IS NULL OR NOT isfinite(p_expires) THEN
        RETURN 'invalid';
      END IF;

      PERFORM 1 FROM p32.project_participants AS assignment
      JOIN p32.users AS account ON account.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = assignment.user_id AND role.role_code = 'advisor'
      WHERE assignment.project_id = p_project AND assignment.user_id = p_actor AND assignment.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, account, role;
      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      SELECT * INTO item FROM p32.report_late_exceptions AS target
      WHERE target.exception_id = p_exception AND target.project_id = p_project AND target.round_number = p_round
      FOR UPDATE;
      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;
      moment := p32.report_clock();

      IF EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = p_exception) THEN
        RETURN 'already_used';
      END IF;
      IF item.cancelled_at IS NOT NULL THEN
        RETURN 'already_cancelled';
      END IF;
      IF item.decided_by <> p_actor THEN
        RETURN 'not_decider';
      END IF;
      IF item.expires_at IS NOT NULL THEN
        RETURN 'already_set';
      END IF;
      IF p_expires <= moment THEN
        RETURN 'expiry_in_past';
      END IF;

      UPDATE p32.report_late_exceptions AS target
      SET expires_at = p_expires, expiry_set_by = p_actor, expiry_set_at = moment
      WHERE target.exception_id = p_exception;
      RETURN 'saved';
    END;
    $expiry$;

    CREATE OR REPLACE FUNCTION p32.list_advisor_report_exceptions(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $advised$
      WITH moment AS (SELECT p32.report_clock() AS now)
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY page."projectId"), '[]'::JSONB)
      FROM (
        SELECT project.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode",
          EXISTS (SELECT 1 FROM p32.report_windows AS third
            WHERE third.course_offering_id = project.course_offering_id AND third.round_number = 3
              AND moment.now >= third.closes_at) AS "roundThreeClosed",
          (SELECT jsonb_agg(jsonb_build_object(
              'roundNumber', round.number, 'versionNumber', latest.version_number,
              'status', CASE WHEN latest.version_number IS NULL THEN NULL
                WHEN review.decision = 'approved' THEN 'advisor_approved'
                WHEN review.decision = 'changes_requested' THEN 'changes_requested' ELSE 'awaiting_advisor' END,
              'eligibleBaseVersion', CASE WHEN latest.version_number IS NULL THEN 0
                WHEN review.decision = 'changes_requested' THEN latest.version_number END,
              'exceptions', COALESCE((
                SELECT jsonb_agg(p32.report_exception_detail(item.exception_id) || jsonb_build_object(
                    'exceptionId', item.exception_id, 'baseVersion', item.base_version,
                    'state', p32.report_exception_state(item.exception_id, moment.now),
                    'expirySetByName', setter.display_name, 'expirySetAt', item.expiry_set_at,
                    'cancelledByName', canceller.display_name, 'cancelledAt', item.cancelled_at, 'cancelReason', item.cancel_reason,
                    'usedVersion', used.version_number, 'usedAt', version.submitted_at, 'usedByName', submitter.display_name,
                    'canCancel', used.version_number IS NULL AND item.cancelled_at IS NULL
                      AND (item.expires_at IS NULL OR moment.now < item.expires_at),
                    'canSetExpiry', used.version_number IS NULL AND item.cancelled_at IS NULL
                      AND item.expires_at IS NULL AND item.decided_by = p_actor)
                  ORDER BY item.decided_at, item.base_version, item.exception_id)
                FROM p32.report_late_exceptions AS item
                LEFT JOIN p32.users AS setter ON setter.user_id = item.expiry_set_by
                LEFT JOIN p32.users AS canceller ON canceller.user_id = item.cancelled_by
                LEFT JOIN p32.report_version_receipts AS used ON used.exception_id = item.exception_id
                LEFT JOIN p32.report_versions AS version ON version.project_id = used.project_id
                  AND version.round_number = used.round_number AND version.version_number = used.version_number
                LEFT JOIN p32.users AS submitter ON submitter.user_id = version.submitted_by
                WHERE item.project_id = project.project_id AND item.round_number = round.number
              ), '[]'::JSONB)
            ) ORDER BY round.number)
            FROM generate_series(1, 3) AS round(number)
            LEFT JOIN LATERAL (
              SELECT max(v.version_number) AS version_number FROM p32.report_versions AS v
              WHERE v.project_id = project.project_id AND v.round_number = round.number
            ) AS latest ON TRUE
            LEFT JOIN p32.report_reviews AS review ON review.project_id = project.project_id
              AND review.round_number = round.number AND review.version_number = latest.version_number
              AND review.review_stage = 'advisor'
          ) AS rounds
        FROM p32.projects AS project
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        CROSS JOIN moment
        WHERE p32.is_current_project_advisor(project.project_id, p_actor)
          AND (p_after IS NULL OR project.project_id > p_after)
        ORDER BY project.project_id LIMIT 21
      ) AS page;
    $advised$;

    REVOKE ALL ON FUNCTION p32.record_receipt_source_window(), p32.report_exception_state(UUID, TIMESTAMPTZ),
      ${NEW_GRANT}, ${CANCEL}, ${SET_EXPIRY} FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION ${NEW_GRANT}, ${CANCEL}, ${SET_EXPIRY} TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_late_exceptions, p32.report_version_receipts IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_late_exceptions WHERE expires_at IS NOT NULL OR cancelled_at IS NOT NULL)
        OR EXISTS (SELECT 1 FROM p32.report_version_receipts
          WHERE source_state IS NOT NULL AND (channel <> 'window' OR window_round <> round_number)) THEN
        RAISE EXCEPTION 'Confirmed report rule records exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION ${NEW_GRANT}, ${CANCEL}, ${SET_EXPIRY};
    DROP TRIGGER report_receipt_source_window ON p32.report_version_receipts;
    DROP FUNCTION p32.record_receipt_source_window();
  `)
  for (const name of REPLACED) pgm.sql(firstRoundDefinition(name))
  pgm.sql(firstRoundDefinition('record_report_exception'))
  pgm.sql(`
    REVOKE ALL ON FUNCTION ${PREVIOUS_GRANT} FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION ${PREVIOUS_GRANT} TO p32_app;
    DROP FUNCTION p32.report_exception_state(UUID, TIMESTAMPTZ);
    ALTER TABLE p32.report_version_receipts
      DROP CONSTRAINT report_receipt_source_consistent,
      DROP COLUMN source_state, DROP COLUMN source_opens_at, DROP COLUMN source_closes_at;
    ALTER TABLE p32.report_late_exceptions
      DROP CONSTRAINT report_exception_expiry_recorded, DROP CONSTRAINT report_exception_cancel_recorded,
      DROP COLUMN expires_at, DROP COLUMN expiry_set_by, DROP COLUMN expiry_set_at,
      DROP COLUMN cancelled_by, DROP COLUMN cancelled_at, DROP COLUMN cancel_reason;
  `)
}
