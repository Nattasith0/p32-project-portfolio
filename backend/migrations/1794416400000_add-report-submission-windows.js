// PLAN-12 / FR-02.04–05, FR-03.03, FR-04.01, FR-04.04–06 / BRL-20–21
// ช่วงรับรายงาน 3 รอบต่อรายวิชาและภาคเรียน หลักฐานช่วงรับของแต่ละฉบับ และข้อยกเว้นหลังปิดรับรอบ 3
// รับเมื่อ เวลาเปิด <= เวลาที่ฐานรับงาน < เวลาปิด งานค้างหรือฉบับแก้ใช้ช่วงของรอบหลังที่เปิดอยู่ได้ โดยคงรอบต้นทาง
// ฉบับที่ส่งก่อน migration นี้ไม่มีแถวใน report_version_receipts และไม่เติมย้อนหลังจากกำหนดการใด
// ฟังก์ชันส่งรายงานรุ่นเก่าสามตัวข้ามกฎช่วงรับได้ จึงถอนสิทธิ์ p32_app
// down คืนฟังก์ชันส่งเดิมจาก 1794312000000 และสิทธิ์เดิม เฉพาะเมื่อยังไม่มีข้อมูลช่วงรับหรือข้อยกเว้น

const SUBMIT_SIGNATURE = 'p32.submit_report_for_round(UUID, UUID, SMALLINT, INTEGER, BYTEA, TEXT, TEXT)'
const LEGACY_SUBMIT = `
  p32.submit_first_report(UUID, UUID, BYTEA),
  p32.submit_report_revision(UUID, UUID, INTEGER, BYTEA),
  p32.submit_report_with_progress(UUID, UUID, INTEGER, BYTEA, TEXT, TEXT)`

const NEW_FUNCTIONS = `
  p32.write_report_window(UUID, UUID, SMALLINT, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ),
  p32.list_report_windows(UUID, UUID),
  p32.get_student_report_receiving(UUID, UUID, SMALLINT),
  p32.list_report_receipts(UUID, TEXT, UUID[]),
  p32.record_report_exception(UUID, UUID, SMALLINT, INTEGER, TEXT, TEXT),
  p32.list_advisor_report_exceptions(UUID, UUID)`

const INTERNAL_FUNCTIONS = `
  p32.report_clock(),
  p32.record_report_window_revision(),
  p32.is_current_project_advisor(UUID, UUID),
  p32.report_window_rounds(UUID, TIMESTAMPTZ),
  p32.report_exception_detail(UUID),
  p32.report_acceptance(UUID, SMALLINT, INTEGER, TIMESTAMPTZ)`

const previousSubmit = `
    CREATE OR REPLACE FUNCTION p32.submit_report_for_round(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_previous_version INTEGER, p_pdf BYTEA,
      p_progress_summary TEXT, p_next_steps TEXT
    )
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $submit$
    DECLARE
      latest_version INTEGER;
      advisor_available BOOLEAN;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 THEN
        RETURN 'not_found';
      END IF;

      IF p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
      END IF;

      IF (p_progress_summary IS NOT NULL OR p_next_steps IS NOT NULL) AND (
        p_progress_summary IS NULL OR p_next_steps IS NULL
        OR char_length(p_progress_summary) NOT BETWEEN 1 AND 2000
        OR char_length(p_next_steps) NOT BETWEEN 1 AND 2000
        OR p_progress_summary !~ '[^[:space:]]' OR p_next_steps !~ '[^[:space:]]'
      ) THEN
        RETURN 'invalid_progress';
      END IF;

      -- Keep the membership and active roles stable until the submission commits.
      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role ON student_role.user_id = student.user_id
      WHERE member.project_id = p_project AND member.relationship = 'student'
        AND member.user_id = p_actor AND student_role.role_code = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
      FOR SHARE OF member, student, student_role;

      IF NOT FOUND THEN
        RETURN CASE WHEN p_previous_version = 0 THEN 'forbidden' ELSE 'not_found' END;
      END IF;

      PERFORM 1
      FROM p32.project_participants AS assignment
      JOIN p32.users AS advisor ON advisor.user_id = assignment.user_id
      JOIN p32.user_roles AS advisor_role ON advisor_role.user_id = advisor.user_id
      WHERE assignment.project_id = p_project AND assignment.relationship = 'advisor'
        AND advisor_role.role_code = 'advisor'
        AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
      ORDER BY advisor.user_id
      LIMIT 1
      FOR SHARE OF assignment, advisor, advisor_role;

      advisor_available := FOUND;

      IF p_previous_version = 0 THEN
        IF NOT advisor_available THEN
          RETURN 'advisor_unavailable';
        END IF;

        INSERT INTO p32.report_rounds (project_id, round_number)
        VALUES (p_project, p_round)
        ON CONFLICT (project_id, round_number) DO NOTHING;

        INSERT INTO p32.report_versions (
          project_id, round_number, version_number, submitted_by, document_pdf, progress_summary, next_steps
        )
        VALUES (p_project, p_round, 1, p_actor, p_pdf, p_progress_summary, p_next_steps)
        ON CONFLICT (project_id, round_number, version_number) DO NOTHING;

        RETURN CASE WHEN FOUND THEN 'submitted' ELSE 'already_submitted' END;
      END IF;

      -- The advisor uses the same round lock when saving a review.
      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = p_round
      FOR UPDATE;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      SELECT max(version_number) INTO latest_version FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round;

      IF latest_version IS NULL THEN
        RETURN 'not_found';
      END IF;

      IF p_previous_version IS DISTINCT FROM latest_version OR latest_version = 2147483647
        OR NOT EXISTS (
          SELECT 1 FROM p32.report_reviews AS review
          WHERE review.project_id = p_project AND review.round_number = p_round
            AND review.version_number = latest_version AND review.review_stage = 'advisor'
            AND review.decision = 'changes_requested'
        ) THEN
        RETURN 'not_revisable';
      END IF;

      IF NOT advisor_available THEN
        RETURN 'advisor_unavailable';
      END IF;

      INSERT INTO p32.report_versions (
        project_id, round_number, version_number, submitted_by, document_pdf, progress_summary, next_steps
      )
      VALUES (p_project, p_round, latest_version + 1, p_actor, p_pdf, p_progress_summary, p_next_steps);

      RETURN 'submitted';
    END;
    $submit$;
`

const windowedSubmit = `
    CREATE OR REPLACE FUNCTION p32.submit_report_for_round(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_previous_version INTEGER, p_pdf BYTEA,
      p_progress_summary TEXT, p_next_steps TEXT
    )
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $submit$
    DECLARE
      latest_version INTEGER;
      advisor_available BOOLEAN;
      accepted_at TIMESTAMPTZ;
      acceptance RECORD;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 THEN
        RETURN 'not_found';
      END IF;

      IF p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
      END IF;

      IF (p_progress_summary IS NOT NULL OR p_next_steps IS NOT NULL) AND (
        p_progress_summary IS NULL OR p_next_steps IS NULL
        OR char_length(p_progress_summary) NOT BETWEEN 1 AND 2000
        OR char_length(p_next_steps) NOT BETWEEN 1 AND 2000
        OR p_progress_summary !~ '[^[:space:]]' OR p_next_steps !~ '[^[:space:]]'
      ) THEN
        RETURN 'invalid_progress';
      END IF;

      -- Keep the membership and active roles stable until the submission commits.
      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role ON student_role.user_id = student.user_id
      WHERE member.project_id = p_project AND member.relationship = 'student'
        AND member.user_id = p_actor AND student_role.role_code = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
      FOR SHARE OF member, student, student_role;

      IF NOT FOUND THEN
        RETURN CASE WHEN p_previous_version = 0 THEN 'forbidden' ELSE 'not_found' END;
      END IF;

      PERFORM 1
      FROM p32.project_participants AS assignment
      JOIN p32.users AS advisor ON advisor.user_id = assignment.user_id
      JOIN p32.user_roles AS advisor_role ON advisor_role.user_id = advisor.user_id
      WHERE assignment.project_id = p_project AND assignment.relationship = 'advisor'
        AND advisor_role.role_code = 'advisor'
        AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
      ORDER BY advisor.user_id
      LIMIT 1
      FOR SHARE OF assignment, advisor, advisor_role;

      advisor_available := FOUND;

      IF p_previous_version = 0 THEN
        IF NOT advisor_available THEN
          RETURN 'advisor_unavailable';
        END IF;
      ELSE
        -- The advisor uses the same round lock when saving a review.
        PERFORM 1 FROM p32.report_rounds
        WHERE project_id = p_project AND round_number = p_round
        FOR UPDATE;

        IF NOT FOUND THEN
          RETURN 'not_found';
        END IF;

        SELECT max(version_number) INTO latest_version FROM p32.report_versions
        WHERE project_id = p_project AND round_number = p_round;

        IF latest_version IS NULL THEN
          RETURN 'not_found';
        END IF;

        IF p_previous_version IS DISTINCT FROM latest_version OR latest_version = 2147483647
          OR NOT EXISTS (
            SELECT 1 FROM p32.report_reviews AS review
            WHERE review.project_id = p_project AND review.round_number = p_round
              AND review.version_number = latest_version AND review.review_stage = 'advisor'
              AND review.decision = 'changes_requested'
          ) THEN
          RETURN 'not_revisable';
        END IF;

        IF NOT advisor_available THEN
          RETURN 'advisor_unavailable';
        END IF;
      END IF;

      -- ล็อกช่วงรับและข้อยกเว้นของรายการนี้ก่อนอ่านเวลา การแก้กำหนดการพร้อมกันจึงเกิดก่อนหรือหลังการรับทั้งชุด
      PERFORM 1 FROM p32.report_windows AS receiving
      JOIN p32.projects AS project ON project.course_offering_id = receiving.course_offering_id
      WHERE project.project_id = p_project
      ORDER BY receiving.round_number
      FOR SHARE OF receiving;

      PERFORM 1 FROM p32.report_late_exceptions AS permitted
      WHERE permitted.project_id = p_project AND permitted.round_number = p_round
        AND permitted.base_version = p_previous_version
      FOR UPDATE;

      IF p_previous_version = 0 AND EXISTS (
        SELECT 1 FROM p32.report_versions WHERE project_id = p_project AND round_number = p_round
      ) THEN
        RETURN 'already_submitted';
      END IF;

      accepted_at := p32.report_clock();
      SELECT * INTO acceptance FROM p32.report_acceptance(p_project, p_round, p_previous_version, accepted_at);
      IF acceptance.decision NOT IN ('window', 'exception') THEN
        RETURN acceptance.decision;
      END IF;

      IF p_previous_version = 0 THEN
        INSERT INTO p32.report_rounds (project_id, round_number)
        VALUES (p_project, p_round)
        ON CONFLICT (project_id, round_number) DO NOTHING;
      END IF;

      INSERT INTO p32.report_versions (
        project_id, round_number, version_number, submitted_by, submitted_at, document_pdf, progress_summary, next_steps
      )
      VALUES (p_project, p_round, p_previous_version + 1, p_actor, accepted_at, p_pdf, p_progress_summary, p_next_steps)
      ON CONFLICT (project_id, round_number, version_number) DO NOTHING;

      IF NOT FOUND THEN
        RETURN CASE WHEN p_previous_version = 0 THEN 'already_submitted' ELSE 'not_revisable' END;
      END IF;

      INSERT INTO p32.report_version_receipts (
        project_id, round_number, version_number, channel,
        window_round, window_revision, window_opens_at, window_closes_at, exception_id
      )
      VALUES (p_project, p_round, p_previous_version + 1, acceptance.decision,
        acceptance.window_round, acceptance.window_revision,
        CASE WHEN acceptance.decision = 'window' THEN acceptance.opens_at END,
        CASE WHEN acceptance.decision = 'window' THEN acceptance.closes_at END,
        acceptance.exception_id);

      RETURN 'submitted';
    END;
    $submit$;
`

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.report_windows (
      course_offering_id UUID REFERENCES p32.course_offerings (course_offering_id),
      round_number SMALLINT CHECK (round_number BETWEEN 1 AND 3),
      revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
      opens_at TIMESTAMPTZ NOT NULL CHECK (isfinite(opens_at)),
      closes_at TIMESTAMPTZ NOT NULL CHECK (isfinite(closes_at)),
      changed_by UUID NOT NULL REFERENCES p32.users (user_id),
      changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (course_offering_id, round_number),
      CONSTRAINT report_windows_ordered CHECK (closes_at > opens_at)
    );

    CREATE TABLE p32.report_window_revisions (
      course_offering_id UUID,
      round_number SMALLINT,
      revision INTEGER,
      opens_at TIMESTAMPTZ NOT NULL,
      closes_at TIMESTAMPTZ NOT NULL,
      changed_by UUID NOT NULL REFERENCES p32.users (user_id),
      changed_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (course_offering_id, round_number, revision),
      FOREIGN KEY (course_offering_id, round_number) REFERENCES p32.report_windows (course_offering_id, round_number)
    );

    CREATE TABLE p32.report_late_exceptions (
      exception_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      round_number SMALLINT NOT NULL CHECK (round_number BETWEEN 1 AND 3),
      base_version INTEGER NOT NULL CHECK (base_version >= 0),
      reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 2000 AND reason ~ '[^[:space:]]'),
      scope TEXT NOT NULL CHECK (char_length(scope) BETWEEN 1 AND 2000 AND scope ~ '[^[:space:]]'),
      decided_by UUID NOT NULL REFERENCES p32.users (user_id),
      decided_at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX report_late_exceptions_item_idx ON p32.report_late_exceptions (project_id, round_number, base_version);

    CREATE TABLE p32.report_version_receipts (
      project_id UUID,
      round_number SMALLINT,
      version_number INTEGER,
      channel TEXT NOT NULL CHECK (channel IN ('window', 'exception')),
      window_round SMALLINT,
      window_revision INTEGER,
      window_opens_at TIMESTAMPTZ,
      window_closes_at TIMESTAMPTZ,
      exception_id UUID UNIQUE REFERENCES p32.report_late_exceptions (exception_id),
      PRIMARY KEY (project_id, round_number, version_number),
      FOREIGN KEY (project_id, round_number, version_number)
        REFERENCES p32.report_versions (project_id, round_number, version_number),
      CONSTRAINT report_receipts_consistent CHECK (
        (channel = 'window' AND exception_id IS NULL AND window_round IS NOT NULL AND window_round BETWEEN round_number AND 3
          AND window_revision IS NOT NULL AND window_opens_at IS NOT NULL AND window_closes_at IS NOT NULL)
        OR (channel = 'exception' AND exception_id IS NOT NULL AND window_round IS NULL
          AND window_revision IS NULL AND window_opens_at IS NULL AND window_closes_at IS NULL)
      )
    );

    REVOKE ALL ON TABLE p32.report_windows, p32.report_window_revisions, p32.report_late_exceptions, p32.report_version_receipts
      FROM PUBLIC, p32_app;

    -- นาฬิกาของกฎรับงาน แยกเป็นฟังก์ชันเพื่อให้เจ้าของฐานทดสอบกำหนดเวลาได้ p32_app แทนที่ไม่ได้
    CREATE FUNCTION p32.report_clock()
      RETURNS TIMESTAMPTZ LANGUAGE sql VOLATILE SET search_path TO pg_catalog, pg_temp
    AS $clock$ SELECT clock_timestamp() $clock$;

    CREATE FUNCTION p32.record_report_window_revision()
      RETURNS TRIGGER LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $history$
    BEGIN
      INSERT INTO p32.report_window_revisions
      VALUES (NEW.course_offering_id, NEW.round_number, NEW.revision, NEW.opens_at, NEW.closes_at, NEW.changed_by, NEW.changed_at);
      RETURN NULL;
    END;
    $history$;

    CREATE TRIGGER report_window_revision
    AFTER INSERT OR UPDATE ON p32.report_windows
    FOR EACH ROW EXECUTE FUNCTION p32.record_report_window_revision();

    CREATE FUNCTION p32.is_current_project_advisor(p_project UUID, p_user UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $advisor$
      SELECT EXISTS (
        SELECT 1 FROM p32.project_participants AS assignment
        JOIN p32.users AS account ON account.user_id = assignment.user_id
        JOIN p32.user_roles AS role ON role.user_id = assignment.user_id AND role.role_code = 'advisor'
        WHERE assignment.project_id = p_project AND assignment.user_id = p_user AND assignment.relationship = 'advisor'
          AND account.is_active AND account.email_verified_at IS NOT NULL
      );
    $advisor$;

    CREATE FUNCTION p32.report_window_rounds(p_offering UUID, p_now TIMESTAMPTZ)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rounds$
      SELECT jsonb_agg(jsonb_build_object(
          'roundNumber', round.number, 'revision', COALESCE(receiving.revision, 0),
          'opensAt', receiving.opens_at, 'closesAt', receiving.closes_at,
          'state', CASE WHEN receiving.opens_at IS NULL THEN 'unset' WHEN p_now < receiving.opens_at THEN 'upcoming'
            WHEN p_now < receiving.closes_at THEN 'open' ELSE 'closed' END
        ) ORDER BY round.number)
      FROM generate_series(1, 3) AS round(number)
      LEFT JOIN p32.report_windows AS receiving
        ON receiving.course_offering_id = p_offering AND receiving.round_number = round.number;
    $rounds$;

    CREATE FUNCTION p32.report_exception_detail(p_exception UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $detail$
      SELECT jsonb_build_object('decidedByName', decider.display_name, 'decidedAt', permitted.decided_at,
        'reason', permitted.reason, 'scope', permitted.scope)
      FROM p32.report_late_exceptions AS permitted
      JOIN p32.users AS decider ON decider.user_id = permitted.decided_by
      WHERE permitted.exception_id = p_exception;
    $detail$;

    -- กฎรับงานจุดเดียว ใช้ทั้งตอนส่งจริงและตอนแสดงสถานะ
    -- 1) ช่วงของรอบต้นทางที่เปิดอยู่  2) ถ้ารอบต้นทางยังไม่ถึงเวลาเปิด ปฏิเสธ  3) ช่วงของรอบหลังที่เปิดอยู่
    -- 4) หลังช่วงรอบ 3 ปิด รับเฉพาะข้อยกเว้นที่ยังไม่ใช้ ตรงรอบและฉบับ และผู้พิจารณายังเป็นที่ปรึกษา
    CREATE FUNCTION p32.report_acceptance(p_project UUID, p_round SMALLINT, p_base INTEGER, p_now TIMESTAMPTZ)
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

      IF EXISTS (SELECT 1 FROM p32.report_windows AS item
        WHERE item.course_offering_id = offering AND item.round_number = 3 AND p_now >= item.closes_at) THEN
        SELECT item.exception_id INTO permitted FROM p32.report_late_exceptions AS item
        WHERE item.project_id = p_project AND item.round_number = p_round AND item.base_version = p_base
          AND p32.is_current_project_advisor(p_project, item.decided_by)
          AND NOT EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = item.exception_id)
        ORDER BY item.decided_at DESC LIMIT 1;
        RETURN QUERY SELECT (CASE WHEN permitted IS NULL THEN 'exception_required' ELSE 'exception' END)::TEXT,
          NULL::SMALLINT, NULL::INTEGER, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, permitted;
        RETURN;
      END IF;

      RETURN QUERY SELECT (CASE WHEN own.opens_at IS NULL THEN 'window_unset' ELSE 'window_closed' END)::TEXT,
        NULL::SMALLINT, NULL::INTEGER, own.opens_at, own.closes_at, NULL::UUID;
    END;
    $accept$;

    CREATE FUNCTION p32.list_report_windows(p_actor UUID, p_offering UUID)
      RETURNS JSONB LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH moment AS (SELECT p32.report_clock() AS now)
      SELECT jsonb_build_object('canManage', scope.can_manage,
        'rounds', p32.report_window_rounds(p_offering, moment.now))
      FROM p32.course_content_scope(p_actor, p_offering) AS scope CROSS JOIN moment
      WHERE scope.course_offering_id = p_offering;
    $list$;

    CREATE FUNCTION p32.write_report_window(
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

      SELECT * INTO existing FROM p32.report_windows AS item
      WHERE item.course_offering_id = p_offering AND item.round_number = p_round
      FOR UPDATE;
      moment := p32.report_clock();

      IF existing.course_offering_id IS NULL THEN
        IF p_revision <> 0 THEN
          RETURN QUERY SELECT 'conflict'::TEXT, NULL::INTEGER;
        ELSIF p_closes <= moment THEN
          RETURN QUERY SELECT 'close_in_past'::TEXT, NULL::INTEGER;
        ELSE
          INSERT INTO p32.report_windows AS item (course_offering_id, round_number, opens_at, closes_at, changed_by)
          VALUES (p_offering, p_round, p_opens, p_closes, p_actor)
          ON CONFLICT (course_offering_id, round_number) DO NOTHING;
          RETURN QUERY SELECT (CASE WHEN FOUND THEN 'saved' ELSE 'conflict' END)::TEXT, 1;
        END IF;
        RETURN;
      END IF;

      -- ช่วงที่ปิดแล้วไม่เปิดใหม่ เวลาเปิดที่ผ่านแล้วไม่เปลี่ยน และเวลาปิดใหม่ต้องยังมาไม่ถึง
      IF p_revision <> existing.revision THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::INTEGER;
      ELSIF moment >= existing.closes_at THEN
        RETURN QUERY SELECT 'already_closed'::TEXT, NULL::INTEGER;
      ELSIF moment >= existing.opens_at AND p_opens <> existing.opens_at THEN
        RETURN QUERY SELECT 'open_time_locked'::TEXT, NULL::INTEGER;
      ELSIF p_closes <= moment THEN
        RETURN QUERY SELECT 'close_in_past'::TEXT, NULL::INTEGER;
      ELSE
        UPDATE p32.report_windows AS item
        SET revision = item.revision + 1, opens_at = p_opens, closes_at = p_closes,
          changed_by = p_actor, changed_at = clock_timestamp()
        WHERE item.course_offering_id = p_offering AND item.round_number = p_round;
        RETURN QUERY SELECT 'saved'::TEXT, existing.revision + 1;
      END IF;
    END;
    $write$;

    CREATE FUNCTION p32.get_student_report_receiving(p_actor UUID, p_project UUID, p_round SMALLINT)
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
          'exception', p32.report_exception_detail(acceptance.exception_id));
      END IF;

      RETURN jsonb_build_object('windows', p32.report_window_rounds(offering, moment), 'next', next_item);
    END;
    $receiving$;

    -- หลักฐานช่วงรับของทุกฉบับในโครงงานที่บทบาทนั้นเกี่ยวข้องอยู่ คีย์ "โครงงาน:รอบต้นทาง:รุ่น"
    CREATE FUNCTION p32.list_report_receipts(p_actor UUID, p_role TEXT, p_projects UUID[])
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
          'exception', p32.report_exception_detail(receipt.exception_id))), '{}'::JSONB)
      FROM allowed JOIN p32.report_version_receipts AS receipt USING (project_id);
    $receipts$;

    CREATE FUNCTION p32.record_report_exception(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_base INTEGER, p_reason TEXT, p_scope TEXT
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
        OR p_scope IS NULL OR char_length(p_scope) NOT BETWEEN 1 AND 2000 OR p_scope !~ '[^[:space:]]' THEN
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

      IF EXISTS (SELECT 1 FROM p32.report_late_exceptions AS item
        WHERE item.project_id = p_project AND item.round_number = p_round AND item.base_version = p_base
          AND p32.is_current_project_advisor(p_project, item.decided_by)
          AND NOT EXISTS (SELECT 1 FROM p32.report_version_receipts AS used WHERE used.exception_id = item.exception_id)) THEN
        RETURN 'already_granted';
      END IF;

      INSERT INTO p32.report_late_exceptions (project_id, round_number, base_version, reason, scope, decided_by, decided_at)
      VALUES (p_project, p_round, p_base, p_reason, p_scope, p_actor, moment);
      RETURN 'granted';
    END;
    $grant$;

    CREATE FUNCTION p32.list_advisor_report_exceptions(p_actor UUID, p_after UUID)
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
                    'baseVersion', item.base_version, 'usedVersion', used.version_number, 'usedAt', version.submitted_at,
                    'active', used.version_number IS NULL AND p32.is_current_project_advisor(project.project_id, item.decided_by))
                  ORDER BY item.decided_at, item.base_version)
                FROM p32.report_late_exceptions AS item
                LEFT JOIN p32.report_version_receipts AS used ON used.exception_id = item.exception_id
                LEFT JOIN p32.report_versions AS version ON version.project_id = used.project_id
                  AND version.round_number = used.round_number AND version.version_number = used.version_number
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
  `)
  pgm.sql(windowedSubmit)
  pgm.sql(`
    REVOKE ALL ON FUNCTION ${INTERNAL_FUNCTIONS}, ${NEW_FUNCTIONS} FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION ${NEW_FUNCTIONS} TO p32_app;
    REVOKE EXECUTE ON FUNCTION ${LEGACY_SUBMIT} FROM p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_windows, p32.report_window_revisions, p32.report_late_exceptions, p32.report_version_receipts
      IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_windows) OR EXISTS (SELECT 1 FROM p32.report_late_exceptions)
        OR EXISTS (SELECT 1 FROM p32.report_version_receipts) THEN
        RAISE EXCEPTION 'Report window records exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
  `)
  pgm.sql(previousSubmit)
  pgm.sql(`
    GRANT EXECUTE ON FUNCTION ${SUBMIT_SIGNATURE}, ${LEGACY_SUBMIT} TO p32_app;
    DROP FUNCTION ${NEW_FUNCTIONS};
    DROP TABLE p32.report_version_receipts, p32.report_late_exceptions, p32.report_window_revisions, p32.report_windows;
    DROP FUNCTION p32.report_acceptance(UUID, SMALLINT, INTEGER, TIMESTAMPTZ);
    DROP FUNCTION p32.report_exception_detail(UUID);
    DROP FUNCTION p32.report_window_rounds(UUID, TIMESTAMPTZ);
    DROP FUNCTION p32.is_current_project_advisor(UUID, UUID);
    DROP FUNCTION p32.record_report_window_revision();
    DROP FUNCTION p32.report_clock();
  `)
}
