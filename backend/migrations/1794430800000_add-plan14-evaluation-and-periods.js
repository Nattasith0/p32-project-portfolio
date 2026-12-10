// PLAN-14: ผลประเมินทำต่อและข้อยกเว้นของที่ปรึกษา (FR-06.03–05) รุ่นเช็กลิสต์เล่มก่อนบันทึก (FR-12.02)
// กรอบแก้หลังสอบปกติ 14 วันจากวันประกาศผลจริง และวันเริ่ม/ครบกำหนดคำร้อง I ตามเอกสารอนุมัติ (FR-14.03–04)
// ไม่สร้างผลหรือวันที่ย้อนหลังให้ข้อมูลเดิม ไม่เปลี่ยนสถานะคำขอ และไม่ขยายตัวช่วยสิทธิ์ร่วม continuation_projects
// ฟังก์ชันเดิมที่ต้องต่อเติมถูกเปลี่ยนชื่อเป็น *_before_plan14 และถอนสิทธิ์ runtime เพื่อให้ down คืนของเดิมได้ตรงตัว

// [ชื่อ, ชนิดพารามิเตอร์, แอปเรียกได้หรือไม่]
const REPLACED = [
  ['list_continuation_requests', 'UUID, TEXT, UUID, UUID', true],
  ['get_thesis', 'UUID, TEXT, UUID, INTEGER', true],
  ['get_exam_corrections', 'UUID, TEXT, UUID, INTEGER', true],
  ['list_special_cases', 'UUID, UUID, UUID', true],
  ['record_special_case_decision', 'UUID, UUID, TEXT, TEXT, TEXT, BYTEA', true],
  ['project_document_rows', 'UUID, TEXT, UUID', false],
]

const TABLES = 'p32.continuation_assessments, p32.continuation_exceptions, p32.exam_result_announcements, p32.special_case_incomplete_periods'

const INTERNAL = [
  'p32.can_read_continuation_assessments(UUID, TEXT, UUID)',
  'p32.continuation_assessment_list(UUID)',
  'p32.lock_assigned_advisor(UUID, UUID)',
  'p32.thesis_checklist_revision()',
  'p32.exam_correction_window(TEXT, UUID)',
  'p32.project_document_rows(UUID, TEXT, UUID)',
].join(', ')

const RUNTIME = [
  'p32.list_continuation_requests(UUID, TEXT, UUID, UUID)',
  'p32.list_advisor_continuation_requests(UUID, UUID)',
  'p32.record_continuation_assessment(UUID, UUID, INTEGER, NUMERIC, BOOLEAN, BOOLEAN, BOOLEAN, BYTEA)',
  'p32.record_continuation_exception(UUID, UUID, INTEGER, TEXT, TEXT, BYTEA)',
  'p32.get_continuation_assessment_file(UUID, TEXT, UUID, INTEGER, TEXT)',
  'p32.get_advisor_continuation_form(UUID, UUID)',
  'p32.get_thesis(UUID, TEXT, UUID, INTEGER)',
  'p32.review_thesis_for_revision(UUID, UUID, INTEGER, JSONB, TEXT)',
  'p32.get_exam_corrections(UUID, TEXT, UUID, INTEGER)',
  'p32.record_exam_result_announcement(UUID, UUID, INTEGER, DATE, TEXT, BYTEA)',
  'p32.get_exam_result_announcement_pdf(UUID, UUID, INTEGER)',
  'p32.list_special_cases(UUID, UUID, UUID)',
  'p32.record_special_case_decision(UUID, UUID, TEXT, TEXT, TEXT, BYTEA, DATE, DATE)',
].join(', ')

const PDF_COLUMN = (name) => `${name} BYTEA NOT NULL CHECK (octet_length(${name}) BETWEEN 9 AND 5242880
        AND substring(${name} FROM 1 FOR 5) = decode('255044462d', 'hex'))`

export function up(pgm) {
  pgm.sql(`
    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}(${args}) RENAME TO ${name}_before_plan14;`).join('\n    ')}
    REVOKE ALL ON FUNCTION ${REPLACED.filter(([, , runtime]) => runtime)
    .map(([name, args]) => `p32.${name}_before_plan14(${args})`).join(', ')} FROM p32_app;

    -- ---------------------------------------------------------------- ผลประเมินทำโครงงานต่อ (FR-06.03–05)

    CREATE TABLE p32.continuation_assessments (
      request_id UUID NOT NULL REFERENCES p32.continuation_requests (request_id),
      sequence INTEGER NOT NULL CHECK (sequence > 0),
      progress_percent NUMERIC(5, 2) NOT NULL CHECK (progress_percent BETWEEN 0 AND 100),
      chapter1_complete BOOLEAN NOT NULL,
      chapter2_complete BOOLEAN NOT NULL,
      chapter3_complete BOOLEAN NOT NULL,
      -- เกณฑ์ปกติรุ่นนี้: ความก้าวหน้าไม่น้อยกว่า 80% และครบบทที่ 1–3 (การรับรองการตีความยังติดตามตาม TBD-15)
      criteria_revision TEXT NOT NULL DEFAULT 'p32-continuation-80-ch1-3',
      meets_normal BOOLEAN NOT NULL GENERATED ALWAYS AS (
        progress_percent >= 80 AND chapter1_complete AND chapter2_complete AND chapter3_complete) STORED,
      assessed_by UUID NOT NULL REFERENCES p32.users (user_id),
      assessed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(assessed_at)),
      ${PDF_COLUMN('evidence_pdf')},
      PRIMARY KEY (request_id, sequence)
    );

    CREATE TABLE p32.continuation_exceptions (
      request_id UUID NOT NULL,
      sequence INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('granted', 'declined')),
      reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 2000),
      decided_by UUID NOT NULL REFERENCES p32.users (user_id),
      decided_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(decided_at)),
      ${PDF_COLUMN('evidence_pdf')},
      PRIMARY KEY (request_id, sequence),
      FOREIGN KEY (request_id, sequence) REFERENCES p32.continuation_assessments (request_id, sequence)
    );

    -- ผลประเมินเป็นข้อมูลภายใน: ที่ปรึกษาที่ได้รับมอบหมายปัจจุบันและผู้ดูแลรายวิชาของโครงงานเท่านั้น
    CREATE FUNCTION p32.can_read_continuation_assessments(p_actor UUID, p_role TEXT, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $access$
      SELECT EXISTS (
        SELECT 1 FROM p32.continuation_requests AS req
        WHERE req.request_id = p_request AND CASE p_role
          WHEN 'advisor' THEN p32.is_current_advisor(p_actor, req.project_id)
          WHEN 'course_manager' THEN EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', req.project_id))
          ELSE FALSE
        END
      );
    $access$;

    -- ผู้เรียกต้องตรวจ can_read_continuation_assessments ก่อน
    CREATE FUNCTION p32.continuation_assessment_list(p_request UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $assessments$
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'sequence', a.sequence, 'progressPercent', a.progress_percent,
          'chapter1Complete', a.chapter1_complete, 'chapter2Complete', a.chapter2_complete,
          'chapter3Complete', a.chapter3_complete, 'meetsNormalCriteria', a.meets_normal,
          'criteriaRevision', a.criteria_revision, 'assessedByName', assessor.display_name, 'assessedAt', a.assessed_at,
          'evidenceBytes', octet_length(a.evidence_pdf),
          'exception', CASE WHEN e.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'outcome', e.outcome, 'reason', e.reason, 'decidedByName', decider.display_name, 'decidedAt', e.decided_at,
            'evidenceBytes', octet_length(e.evidence_pdf)) END
        ) ORDER BY a.sequence DESC), '[]'::JSONB)
      FROM p32.continuation_assessments AS a
      JOIN p32.users AS assessor ON assessor.user_id = a.assessed_by
      LEFT JOIN p32.continuation_exceptions AS e ON e.request_id = a.request_id AND e.sequence = a.sequence
      LEFT JOIN p32.users AS decider ON decider.user_id = e.decided_by
      WHERE a.request_id = p_request;
    $assessments$;

    CREATE FUNCTION p32.list_continuation_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT CASE
        WHEN base.requests IS NULL OR p_role IS DISTINCT FROM 'course_manager' THEN base.requests
        ELSE COALESCE((
          SELECT jsonb_agg(entry.value || jsonb_build_object(
              'assessments', p32.continuation_assessment_list((entry.value->>'requestId')::UUID)) ORDER BY entry.position)
          FROM jsonb_array_elements(base.requests) WITH ORDINALITY AS entry(value, position)
        ), '[]'::JSONB)
      END
      FROM (SELECT p32.list_continuation_requests_before_plan14(p_actor, p_role, p_project, p_after) AS requests) AS base;
    $list$;

    CREATE FUNCTION p32.list_advisor_continuation_requests(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      WITH scoped AS (
        SELECT req.request_id, req.project_id, req.version_number, req.title, req.submitted_by, req.submitted_at,
          octet_length(req.form_pdf) AS form_bytes
        FROM p32.project_participants AS member
        JOIN p32.continuation_requests AS req ON req.project_id = member.project_id
        WHERE member.user_id = p_actor AND member.relationship = 'advisor'
          AND p32.is_current_advisor(p_actor, member.project_id)
      ), page AS (
        SELECT * FROM scoped
        WHERE p_after IS NULL OR (submitted_at, request_id) < (
          SELECT cursor.submitted_at, cursor.request_id FROM scoped AS cursor WHERE cursor.request_id = p_after)
        ORDER BY submitted_at DESC, request_id DESC LIMIT 21
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'requestId', page.request_id, 'projectId', page.project_id, 'groupLabel', project.group_label,
          'courseCode', offering.course_code, 'termCode', offering.term_code, 'academicYear', offering.academic_year,
          'versionNumber', page.version_number, 'title', page.title, 'submittedAt', page.submitted_at,
          'submittedByName', submitter.display_name, 'formPdfBytes', page.form_bytes,
          'status', COALESCE(decision.outcome, 'submitted'), 'note', decision.note, 'recordedAt', decision.recorded_at,
          'isLatest', NOT EXISTS (SELECT 1 FROM p32.continuation_requests AS newer
            WHERE newer.project_id = page.project_id AND newer.version_number > page.version_number),
          'assessments', p32.continuation_assessment_list(page.request_id)
        ) ORDER BY page.submitted_at DESC, page.request_id DESC), '[]'::JSONB)
      FROM page
      JOIN p32.projects AS project ON project.project_id = page.project_id
      JOIN p32.course_offerings AS offering USING (course_offering_id)
      JOIN p32.users AS submitter ON submitter.user_id = page.submitted_by
      LEFT JOIN p32.continuation_decisions AS decision ON decision.request_id = page.request_id;
    $queue$;

    -- ตรวจการมอบหมายพร้อมจับ lock จนจบ transaction แล้ว lock โครงงานและคำขอ
    -- ให้การประเมินเกิดตามลำดับกับการถอนที่ปรึกษา การส่งฉบับใหม่ และการบันทึกผลของผู้ดูแล
    CREATE FUNCTION p32.lock_assigned_advisor(p_actor UUID, p_request UUID)
      RETURNS BOOLEAN LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $lock$
    DECLARE target_project UUID;
    BEGIN
      SELECT project_id INTO target_project FROM p32.continuation_requests WHERE request_id = p_request;
      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS account ON account.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'advisor'
      WHERE member.project_id = target_project AND member.user_id = p_actor AND member.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF member, account, role;
      IF NOT FOUND THEN RETURN FALSE; END IF;
      PERFORM 1 FROM p32.projects WHERE project_id = target_project FOR UPDATE;
      PERFORM 1 FROM p32.continuation_requests WHERE request_id = p_request FOR UPDATE;
      RETURN TRUE;
    END;
    $lock$;

    -- p_previous คือจำนวนผลประเมินของคำขอฉบับนี้ที่ผู้บันทึกเห็นอยู่ บันทึกต่อท้ายได้เฉพาะฉบับล่าสุดที่ยังไม่มีผลพิจารณา
    CREATE FUNCTION p32.record_continuation_assessment(
      p_actor UUID, p_request UUID, p_previous INTEGER, p_progress NUMERIC,
      p_chapter1 BOOLEAN, p_chapter2 BOOLEAN, p_chapter3 BOOLEAN, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $assess$
    DECLARE recorded INTEGER;
    BEGIN
      IF NOT p32.lock_assigned_advisor(p_actor, p_request) THEN RETURN 'not_found'; END IF;
      IF p_progress IS NULL OR p_progress NOT BETWEEN 0 AND 100 OR p_progress <> round(p_progress, 2)
        OR p_chapter1 IS NULL OR p_chapter2 IS NULL OR p_chapter3 IS NULL
        OR p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex')
      THEN RETURN 'invalid'; END IF;

      IF EXISTS (SELECT 1 FROM p32.continuation_decisions WHERE request_id = p_request)
        OR EXISTS (SELECT 1 FROM p32.continuation_requests AS req
          JOIN p32.continuation_requests AS newer ON newer.project_id = req.project_id AND newer.version_number > req.version_number
          WHERE req.request_id = p_request)
      THEN RETURN 'conflict'; END IF;

      SELECT COALESCE(max(sequence), 0) INTO recorded FROM p32.continuation_assessments WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM recorded THEN RETURN 'conflict'; END IF;

      INSERT INTO p32.continuation_assessments (request_id, sequence, progress_percent,
        chapter1_complete, chapter2_complete, chapter3_complete, assessed_by, evidence_pdf)
      VALUES (p_request, recorded + 1, p_progress, p_chapter1, p_chapter2, p_chapter3, p_actor, p_pdf);
      RETURN 'saved';
    END;
    $assess$;

    -- FR-06.05: ข้อยกเว้นรายกรณีผูกกับผลประเมินล่าสุดที่ยังไม่เข้าเกณฑ์ปกติ ไม่กำหนดเปอร์เซ็นต์ขั้นต่ำ
    -- และไม่เปลี่ยนสถานะคำขอ ไม่อนุมัติ ไม่แนะนำถอน และไม่เปิดรอบส่งรายงาน
    CREATE FUNCTION p32.record_continuation_exception(
      p_actor UUID, p_request UUID, p_sequence INTEGER, p_outcome TEXT, p_reason TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $exception$
    DECLARE latest RECORD;
    BEGIN
      IF NOT p32.lock_assigned_advisor(p_actor, p_request) THEN RETURN 'not_found'; END IF;
      IF p_sequence IS NULL OR p_outcome IS NULL OR p_outcome NOT IN ('granted', 'declined')
        OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 2000
        OR p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex')
      THEN RETURN 'invalid'; END IF;

      SELECT sequence, meets_normal INTO latest FROM p32.continuation_assessments
      WHERE request_id = p_request ORDER BY sequence DESC LIMIT 1;
      IF latest.sequence IS DISTINCT FROM p_sequence
        OR EXISTS (SELECT 1 FROM p32.continuation_decisions WHERE request_id = p_request)
        OR EXISTS (SELECT 1 FROM p32.continuation_requests AS req
          JOIN p32.continuation_requests AS newer ON newer.project_id = req.project_id AND newer.version_number > req.version_number
          WHERE req.request_id = p_request)
      THEN RETURN 'conflict'; END IF;
      IF latest.meets_normal THEN RETURN 'not_applicable'; END IF;

      INSERT INTO p32.continuation_exceptions (request_id, sequence, outcome, reason, decided_by, evidence_pdf)
      VALUES (p_request, p_sequence, p_outcome, btrim(p_reason), p_actor, p_pdf)
      ON CONFLICT (request_id, sequence) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $exception$;

    CREATE FUNCTION p32.get_continuation_assessment_file(p_actor UUID, p_role TEXT, p_request UUID, p_sequence INTEGER, p_kind TEXT)
      RETURNS TABLE (project_id UUID, version_number INTEGER, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT req.project_id, req.version_number,
        CASE p_kind WHEN 'assessment' THEN a.evidence_pdf ELSE e.evidence_pdf END
      FROM p32.continuation_assessments AS a
      JOIN p32.continuation_requests AS req ON req.request_id = a.request_id
      LEFT JOIN p32.continuation_exceptions AS e ON e.request_id = a.request_id AND e.sequence = a.sequence
      WHERE a.request_id = p_request AND a.sequence = p_sequence AND p_kind IN ('assessment', 'exception')
        AND (p_kind = 'assessment' OR e.request_id IS NOT NULL)
        AND p32.can_read_continuation_assessments(p_actor, p_role, a.request_id);
    $file$;

    CREATE FUNCTION p32.get_advisor_continuation_form(p_actor UUID, p_request UUID)
      RETURNS TABLE (project_id UUID, version_number INTEGER, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $form$
      SELECT req.project_id, req.version_number, req.form_pdf
      FROM p32.continuation_requests AS req
      WHERE req.request_id = p_request AND p32.is_current_advisor(p_actor, req.project_id);
    $form$;

    -- ---------------------------------------------------------------- รุ่นเช็กลิสต์ตรวจเล่ม (FR-12.02)

    CREATE FUNCTION p32.thesis_checklist_revision()
      RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog, pg_temp
    AS $revision$ SELECT 'p32-dev-v1'::TEXT; $revision$;

    -- เพิ่มรุ่นเช็กลิสต์ที่จะใช้บันทึกครั้งถัดไป ส่วนรุ่นและรายข้อของผลเดิมอยู่ในแต่ละฉบับตามที่บันทึกไว้
    CREATE FUNCTION p32.get_thesis(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT p32.get_thesis_before_plan14(p_actor, p_role, p_request, p_before)
        || jsonb_build_object('checklistRevision', p32.thesis_checklist_revision());
    $get$;

    CREATE FUNCTION p32.review_thesis_for_revision(p_actor UUID, p_request UUID, p_version INTEGER, p_checks JSONB, p_revision TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $review$
    BEGIN
      IF NOT p32.can_access_thesis(p_actor, 'advisor', p_request) THEN RETURN 'not_found'; END IF;
      IF p_revision IS DISTINCT FROM p32.thesis_checklist_revision() THEN RETURN 'checklist_changed'; END IF;
      RETURN p32.review_thesis(p_actor, p_request, p_version, p_checks);
    END;
    $review$;

    -- ---------------------------------------------------------------- กรอบแก้หลังสอบปกติ 14 วัน (BRL-11)

    -- วันประกาศผลจริงบันทึกพร้อมหลักฐาน แก้ด้วยการบันทึกต่อท้าย ไม่ใช้วันสอบหรือเวลาบันทึกข้อมูลแทน
    CREATE TABLE p32.exam_result_announcements (
      request_id UUID NOT NULL REFERENCES p32.exam_results (request_id),
      sequence INTEGER NOT NULL CHECK (sequence > 0),
      announced_on DATE NOT NULL CHECK (announced_on BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      ${PDF_COLUMN('evidence_pdf')},
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(recorded_at)),
      PRIMARY KEY (request_id, sequence)
    );

    -- ครบกำหนด = วันประกาศผล + 14 วัน การแก้ถือว่าเสร็จเมื่อที่ปรึกษาตรวจรับฉบับล่าสุด (คู่มือคณะข้อ 1.10.9.1)
    -- สถานะใช้แจ้งผู้เกี่ยวข้อง ไม่ปิดการส่งและไม่ตัดสินผลแทนผู้มีอำนาจ ผู้เรียกต้องตรวจสิทธิ์ก่อน
    CREATE FUNCTION p32.exam_correction_window(p_role TEXT, p_request UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $window$
      SELECT jsonb_build_object(
          'daysAllowed', 14,
          'announcement', CASE WHEN latest.request_id IS NULL THEN NULL ELSE jsonb_build_object(
              'sequence', latest.sequence, 'announcedOn', latest.announced_on,
              'recordedByName', recorder.display_name, 'recordedAt', latest.recorded_at)
            || CASE WHEN p_role = 'course_manager' THEN jsonb_build_object('note', latest.note) ELSE '{}'::JSONB END END,
          'dueOn', latest.announced_on + 14,
          'status', CASE
            WHEN latest.request_id IS NULL THEN 'missing_reference'
            WHEN done.completed_on <= latest.announced_on + 14 THEN 'completed_on_time'
            WHEN done.completed_on IS NOT NULL THEN 'completed_late'
            WHEN (clock_timestamp() AT TIME ZONE 'Asia/Bangkok')::DATE <= latest.announced_on + 14 THEN 'open'
            ELSE 'overdue' END,
          'completedOn', done.completed_on)
        || CASE WHEN p_role = 'course_manager' THEN jsonb_build_object('history', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('sequence', a.sequence, 'announcedOn', a.announced_on, 'note', a.note,
                'recordedByName', author.display_name, 'recordedAt', a.recorded_at, 'evidenceBytes', octet_length(a.evidence_pdf))
              ORDER BY a.sequence DESC)
            FROM p32.exam_result_announcements AS a
            JOIN p32.users AS author ON author.user_id = a.recorded_by
            WHERE a.request_id = p_request), '[]'::JSONB)) ELSE '{}'::JSONB END
      FROM (SELECT 1) AS base
      LEFT JOIN LATERAL (
        SELECT * FROM p32.exam_result_announcements WHERE request_id = p_request ORDER BY sequence DESC LIMIT 1
      ) AS latest ON TRUE
      LEFT JOIN p32.users AS recorder ON recorder.user_id = latest.recorded_by
      LEFT JOIN LATERAL (
        SELECT (review.reviewed_at AT TIME ZONE 'Asia/Bangkok')::DATE AS completed_on
        FROM p32.exam_correction_reviews AS review
        WHERE review.request_id = p_request AND review.accepted
          AND review.version = (SELECT max(version) FROM p32.exam_correction_versions WHERE request_id = p_request)
      ) AS done ON TRUE;
    $window$;

    CREATE FUNCTION p32.get_exam_corrections(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT p32.get_exam_corrections_before_plan14(p_actor, p_role, p_request, p_before)
        || jsonb_build_object('window', p32.exam_correction_window(p_role, p_request));
    $get$;

    CREATE FUNCTION p32.record_exam_result_announcement(
      p_actor UUID, p_request UUID, p_previous INTEGER, p_announced DATE, p_note TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $announce$
    DECLARE recorded INTEGER;
    BEGIN
      IF NOT p32.can_access_exam_corrections(p_actor, 'course_manager', p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_exam_corrections(p_actor, 'course_manager', p_request) THEN RETURN 'not_found'; END IF;
      IF p_announced IS NULL OR p_announced NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'
        OR p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 1 AND 2000
        OR p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex')
      THEN RETURN 'invalid'; END IF;
      IF p_announced > (clock_timestamp() AT TIME ZONE 'Asia/Bangkok')::DATE THEN RETURN 'future'; END IF;

      SELECT COALESCE(max(sequence), 0) INTO recorded FROM p32.exam_result_announcements WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM recorded THEN RETURN 'conflict'; END IF;
      INSERT INTO p32.exam_result_announcements (request_id, sequence, announced_on, note, evidence_pdf, recorded_by)
      VALUES (p_request, recorded + 1, p_announced, btrim(p_note), p_pdf, p_actor);
      RETURN 'saved';
    END;
    $announce$;

    -- ไฟล์ประกาศอาจรวมผลหลายกลุ่ม จึงเปิดเฉพาะผู้ดูแลรายวิชา
    CREATE FUNCTION p32.get_exam_result_announcement_pdf(p_actor UUID, p_request UUID, p_sequence INTEGER)
      RETURNS TABLE (project_id UUID, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT req.project_id, a.evidence_pdf
      FROM p32.exam_result_announcements AS a
      JOIN p32.exam_requests AS req ON req.request_id = a.request_id
      WHERE a.request_id = p_request AND a.sequence = p_sequence
        AND p32.can_access_exam_corrections(p_actor, 'course_manager', a.request_id);
    $file$;

    -- ---------------------------------------------------------------- กรณี I (FR-14.03–04)

    CREATE TABLE p32.special_case_incomplete_periods (
      case_id UUID PRIMARY KEY REFERENCES p32.special_case_decisions (case_id),
      start_date DATE NOT NULL CHECK (start_date BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
      due_date DATE NOT NULL CHECK (due_date BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
      CHECK (due_date >= start_date)
    );

    -- วันของคำร้อง I มาจากเอกสารอนุมัติรายกรณีเท่านั้น ระบบไม่คำนวณระยะ 15 หรือ 60 วัน
    CREATE FUNCTION p32.record_special_case_decision(
      p_actor UUID, p_case UUID, p_outcome TEXT, p_authority TEXT, p_note TEXT, p_evidence BYTEA,
      p_start DATE DEFAULT NULL, p_due DATE DEFAULT NULL
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $decision$
    DECLARE
      target RECORD;
      needs_period BOOLEAN;
      saved TEXT;
    BEGIN
      SELECT project_id, kind INTO target FROM p32.special_cases WHERE case_id = p_case;
      IF NOT FOUND OR NOT p32.can_record_special_case(p_actor, target.project_id) THEN RETURN 'not_found'; END IF;
      needs_period := target.kind = 'incomplete' AND p_outcome IS NOT DISTINCT FROM 'approved';
      IF needs_period THEN
        IF p_start IS NULL AND p_due IS NULL THEN RETURN 'missing_period'; END IF;
        IF p_start IS NULL THEN RETURN 'missing_start'; END IF;
        IF p_due IS NULL THEN RETURN 'missing_due'; END IF;
        IF p_start NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'
          OR p_due NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN RETURN 'invalid_period'; END IF;
        IF p_due < p_start THEN RETURN 'due_before_start'; END IF;
      ELSIF p_start IS NOT NULL OR p_due IS NOT NULL THEN
        RETURN 'period_not_allowed';
      END IF;

      saved := p32.record_special_case_decision_before_plan14(p_actor, p_case, p_outcome, p_authority, p_note, p_evidence);
      IF saved = 'saved' AND needs_period THEN
        INSERT INTO p32.special_case_incomplete_periods (case_id, start_date, due_date) VALUES (p_case, p_start, p_due);
      END IF;
      RETURN saved;
    END;
    $decision$;

    CREATE FUNCTION p32.list_special_cases(p_actor UUID, p_project UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT CASE WHEN base.page IS NULL THEN NULL ELSE jsonb_set(base.page, '{cases}', COALESCE((
        SELECT jsonb_agg(CASE WHEN jsonb_typeof(entry.value->'decision') IS DISTINCT FROM 'object' THEN entry.value
          ELSE jsonb_set(entry.value, '{decision,incompletePeriod}', COALESCE((
            SELECT jsonb_build_object('startDate', period.start_date, 'dueDate', period.due_date)
            FROM p32.special_case_incomplete_periods AS period WHERE period.case_id = (entry.value->>'caseId')::UUID
          ), 'null'::JSONB)) END ORDER BY entry.position)
        FROM jsonb_array_elements(base.page->'cases') WITH ORDINALITY AS entry(value, position)
      ), '[]'::JSONB)) END
      FROM (SELECT p32.list_special_cases_before_plan14(p_actor, p_project, p_after) AS page) AS base;
    $list$;

    -- ---------------------------------------------------------------- หน้ารวมเอกสาร (FR-18.04)

    CREATE FUNCTION p32.project_document_rows(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (doc_key TEXT, occurred_at TIMESTAMPTZ, item JSONB)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rows$
      SELECT base.doc_key, base.occurred_at, base.item
      FROM p32.project_document_rows_before_plan14(p_actor, p_role, p_project) AS base

      UNION ALL
      -- ที่ปรึกษาเปิดแบบคำขอทำต่อของโครงงานที่รับผิดชอบเพื่อประเมิน ไม่รวมหลักฐานผลของผู้ดูแล
      SELECT format('continuation:%s', req.request_id), req.submitted_at,
        jsonb_build_object('type', 'continuation', 'requestId', req.request_id, 'version', req.version_number, 'title', req.title,
          'status', COALESCE(decision.outcome, 'submitted'), 'submittedByName', submitter.display_name,
          'review', CASE WHEN decision.request_id IS NULL THEN NULL ELSE jsonb_build_object('byRole', 'course_manager', 'at', decision.recorded_at) END,
          'files', jsonb_build_array(jsonb_build_object('kind', 'form', 'bytes', octet_length(req.form_pdf))))
      FROM p32.continuation_requests AS req
      LEFT JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by
      LEFT JOIN p32.continuation_decisions AS decision ON decision.request_id = req.request_id
      WHERE p_role = 'advisor' AND req.project_id = p_project AND p32.is_current_advisor(p_actor, p_project)

      UNION ALL
      SELECT format('assessment:%s:%s', a.request_id, lpad(a.sequence::TEXT, 10, '0')), a.assessed_at,
        jsonb_build_object('type', 'assessment', 'requestId', a.request_id, 'version', req.version_number,
          'sequence', a.sequence, 'title', req.title,
          'status', CASE WHEN a.meets_normal THEN 'meets_normal' ELSE 'below_normal' END,
          'review', jsonb_build_object('byRole', 'advisor', 'byName', assessor.display_name, 'at', a.assessed_at),
          'exception', CASE WHEN e.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'outcome', e.outcome, 'byRole', 'advisor', 'byName', decider.display_name, 'at', e.decided_at) END,
          'files', jsonb_build_array(
            jsonb_build_object('kind', 'assessment', 'bytes', octet_length(a.evidence_pdf)),
            jsonb_build_object('kind', 'exception', 'bytes', octet_length(e.evidence_pdf))))
      FROM p32.continuation_requests AS req
      JOIN p32.continuation_assessments AS a ON a.request_id = req.request_id
      JOIN p32.users AS assessor ON assessor.user_id = a.assessed_by
      LEFT JOIN p32.continuation_exceptions AS e ON e.request_id = a.request_id AND e.sequence = a.sequence
      LEFT JOIN p32.users AS decider ON decider.user_id = e.decided_by
      WHERE req.project_id = p_project AND p32.can_read_continuation_assessments(p_actor, p_role, req.request_id)

      UNION ALL
      SELECT format('announcement:%s:%s', a.request_id, lpad(a.sequence::TEXT, 10, '0')), a.recorded_at,
        jsonb_build_object('type', 'announcement', 'requestId', a.request_id, 'version', a.sequence, 'title', req.title,
          'status', CASE WHEN EXISTS (SELECT 1 FROM p32.exam_result_announcements AS newer
              WHERE newer.request_id = a.request_id AND newer.sequence > a.sequence) THEN 'superseded' ELSE 'current' END,
          'review', jsonb_build_object('byRole', 'course_manager', 'byName', recorder.display_name, 'at', a.recorded_at),
          'files', jsonb_build_array(jsonb_build_object('kind', 'announcement', 'bytes', octet_length(a.evidence_pdf))))
      FROM p32.exam_requests AS req
      JOIN p32.exam_result_announcements AS a ON a.request_id = req.request_id
      JOIN p32.users AS recorder ON recorder.user_id = a.recorded_by
      WHERE p_role = 'course_manager' AND req.project_id = p_project
        AND p32.can_access_exam_corrections(p_actor, 'course_manager', req.request_id);
    $rows$;

    REVOKE ALL ON TABLE ${TABLES} FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION ${INTERNAL} FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION ${RUNTIME} FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION ${RUNTIME} TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE ${TABLES} IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.continuation_assessments) OR EXISTS (SELECT 1 FROM p32.exam_result_announcements)
        OR EXISTS (SELECT 1 FROM p32.special_case_incomplete_periods) THEN
        RAISE EXCEPTION 'PLAN-14 assessments, announcements or I periods exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    DROP FUNCTION ${RUNTIME};
    DROP FUNCTION ${INTERNAL};
    DROP TABLE p32.continuation_exceptions, p32.continuation_assessments, p32.exam_result_announcements,
      p32.special_case_incomplete_periods RESTRICT;

    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}_before_plan14(${args}) RENAME TO ${name};`).join('\n    ')}
    GRANT EXECUTE ON FUNCTION ${REPLACED.filter(([, , runtime]) => runtime)
    .map(([name, args]) => `p32.${name}(${args})`).join(', ')} TO p32_app;
  `)
}
