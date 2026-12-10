// PLAN-10 / FR-13.02–13.04: หลักฐานว่าเข้าเล่มและส่งให้อาจารย์ อ้างเล่มรุ่นที่อนุมัติเข้าเล่ม และผลตรวจรับของผู้ดูแลรายวิชา
// หลักฐานและผลตรวจเป็นแถวเพิ่มเท่านั้น ไม่แตะเล่ม ผลรับรอง หรือผลอนุมัติเข้าเล่ม ไม่สร้างหลักฐานหรือผลย้อนหลัง และไม่มีกำหนดวันส่ง
// สิทธิ์: นักศึกษาสมาชิกปัจจุบันส่งและอ่าน ผู้ดูแลรายวิชาและภาคเรียนนั้นอ่านและตรวจรับ บทบาทอื่นไม่มีเส้นทาง
// ฟังก์ชันเดิมที่ต้องต่อเติมถูกเปลี่ยนชื่อเป็น *_before_plan10 และถอนสิทธิ์ runtime เพื่อให้ down คืนของเดิมได้ตรงตัว

// [ชื่อ, ชนิดพารามิเตอร์, แอปเรียกได้หรือไม่]
const REPLACED = [
  ['list_course_manager_theses', 'UUID, UUID', true],
  ['project_document_rows', 'UUID, TEXT, UUID', false],
]

const TABLES = 'p32.thesis_receipt_submissions, p32.thesis_receipt_reviews'

const INTERNAL = [
  'p32.can_read_thesis_receipts(UUID, TEXT, UUID)',
  'p32.thesis_receipt_status(UUID)',
  'p32.project_document_rows(UUID, TEXT, UUID)',
].join(', ')

const RUNTIME = [
  'p32.submit_thesis_receipt(UUID, UUID, INTEGER, INTEGER, BYTEA)',
  'p32.review_thesis_receipt(UUID, UUID, INTEGER, TEXT, TEXT)',
  'p32.get_thesis_receipts(UUID, TEXT, UUID, INTEGER)',
  'p32.get_thesis_receipt_pdf(UUID, TEXT, UUID, INTEGER)',
  'p32.list_course_manager_theses(UUID, UUID)',
].join(', ')

const REPLACED_RUNTIME = REPLACED.filter(([, , runtime]) => runtime)

export function up(pgm) {
  pgm.sql(`
    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}(${args}) RENAME TO ${name}_before_plan10;`).join('\n    ')}
    REVOKE ALL ON FUNCTION ${REPLACED_RUNTIME.map(([name, args]) => `p32.${name}_before_plan10(${args})`).join(', ')} FROM p32_app;

    -- อ้างผลอนุมัติเข้าเล่มของรุ่นนั้นโดยตรง ฟังก์ชันส่งตรวจซ้ำว่าผลเป็นอนุมัติ ไม่เก็บสำเนาไฟล์เล่ม
    CREATE TABLE p32.thesis_receipt_submissions (
      request_id UUID NOT NULL,
      sequence INTEGER NOT NULL CHECK (sequence > 0),
      thesis_version INTEGER NOT NULL,
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(submitted_at)),
      pdf BYTEA NOT NULL CHECK (octet_length(pdf) BETWEEN 9 AND 5242880
        AND substring(pdf FROM 1 FOR 5) = decode('255044462d', 'hex')),
      PRIMARY KEY (request_id, sequence),
      FOREIGN KEY (request_id, thesis_version) REFERENCES p32.thesis_binding_decisions (request_id, version)
    );

    CREATE TABLE p32.thesis_receipt_reviews (
      request_id UUID NOT NULL,
      sequence INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'returned')),
      reason TEXT CHECK (char_length(btrim(reason)) BETWEEN 1 AND 2000),
      CHECK (outcome = 'accepted' OR reason IS NOT NULL),
      reviewed_by UUID NOT NULL REFERENCES p32.users (user_id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(reviewed_at)),
      PRIMARY KEY (request_id, sequence),
      FOREIGN KEY (request_id, sequence) REFERENCES p32.thesis_receipt_submissions (request_id, sequence)
    );

    CREATE FUNCTION p32.can_read_thesis_receipts(p_actor UUID, p_role TEXT, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT COALESCE(CASE p_role
        WHEN 'student' THEN p32.can_access_thesis(p_actor, 'student', p_request)
        WHEN 'course_manager' THEN p32.can_manage_thesis(p_actor, p_request)
      END, FALSE);
    $scope$;

    -- NULL คือยังไม่มีเล่มที่อนุมัติเข้าเล่ม waiting คืออนุมัติแล้วแต่ยังไม่มีหลักฐาน
    CREATE FUNCTION p32.thesis_receipt_status(p_request UUID)
      RETURNS TEXT LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $status$
      SELECT CASE WHEN EXISTS (
        SELECT 1 FROM p32.thesis_binding_decisions WHERE request_id = p_request AND outcome = 'approved'
      ) THEN COALESCE((
        SELECT COALESCE(review.outcome, 'pending')
        FROM p32.thesis_receipt_submissions AS submission
        LEFT JOIN p32.thesis_receipt_reviews AS review USING (request_id, sequence)
        WHERE submission.request_id = p_request ORDER BY submission.sequence DESC LIMIT 1
      ), 'waiting') END;
    $status$;

    CREATE FUNCTION p32.submit_thesis_receipt(p_actor UUID, p_request UUID, p_thesis_version INTEGER, p_previous INTEGER, p_pdf BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $submit$
    DECLARE latest INTEGER;
    BEGIN
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN 'not_found'; END IF;

      IF NOT EXISTS (
        SELECT 1 FROM p32.thesis_binding_decisions
        WHERE request_id = p_request AND version = p_thesis_version AND outcome = 'approved'
      ) THEN RETURN 'not_approved'; END IF;
      SELECT COALESCE(max(sequence), 0) INTO latest FROM p32.thesis_receipt_submissions WHERE request_id = p_request;
      -- ส่งได้เมื่อยังไม่มีหลักฐาน หรือฉบับล่าสุดถูกส่งกลับ และหน้าที่ใช้ส่งเห็นฉบับล่าสุดจริง
      IF p_previous IS DISTINCT FROM latest OR (latest > 0 AND NOT EXISTS (
        SELECT 1 FROM p32.thesis_receipt_reviews WHERE request_id = p_request AND sequence = latest AND outcome = 'returned'
      )) THEN RETURN 'conflict'; END IF;

      INSERT INTO p32.thesis_receipt_submissions (request_id, sequence, thesis_version, submitted_by, pdf)
      VALUES (p_request, latest + 1, p_thesis_version, p_actor, p_pdf);
      RETURN 'saved';
    END;
    $submit$;

    CREATE FUNCTION p32.review_thesis_receipt(p_actor UUID, p_request UUID, p_sequence INTEGER, p_outcome TEXT, p_reason TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $review$
    BEGIN
      IF NOT p32.can_manage_thesis(p_actor, p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT FOUND THEN RETURN 'not_found'; END IF;
      IF NOT p32.can_manage_thesis(p_actor, p_request) THEN RETURN 'not_found'; END IF;

      IF p_outcome IS NULL OR p_outcome NOT IN ('accepted', 'returned')
        OR (p_reason IS NOT NULL AND char_length(btrim(p_reason)) NOT BETWEEN 1 AND 2000)
        OR (p_outcome = 'returned' AND p_reason IS NULL) THEN RETURN 'invalid'; END IF;
      IF p_sequence IS NULL OR p_sequence IS DISTINCT FROM (
        SELECT max(sequence) FROM p32.thesis_receipt_submissions WHERE request_id = p_request
      ) THEN RETURN 'conflict'; END IF;

      INSERT INTO p32.thesis_receipt_reviews (request_id, sequence, outcome, reason, reviewed_by)
      VALUES (p_request, p_sequence, p_outcome, btrim(p_reason), p_actor)
      ON CONFLICT (request_id, sequence) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $review$;

    CREATE FUNCTION p32.get_thesis_receipts(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'approved', COALESCE((SELECT jsonb_agg(jsonb_build_object(
            'version', decision.version, 'decidedAt', decision.decided_at, 'pdfBytes', octet_length(thesis.pdf)
          ) ORDER BY decision.version DESC)
          FROM p32.thesis_binding_decisions AS decision
          JOIN p32.thesis_versions AS thesis USING (request_id, version)
          WHERE decision.request_id = p_request AND decision.outcome = 'approved'), '[]'::JSONB),
        'submissions', COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY sequence DESC) FROM (
          SELECT s.sequence, s.thesis_version AS "thesisVersion", s.submitted_at AS "submittedAt",
            submitter.display_name AS "submittedByName", octet_length(s.pdf) AS "pdfBytes",
            COALESCE(review.outcome, 'pending') AS status,
            CASE WHEN review.request_id IS NOT NULL THEN jsonb_build_object(
              'outcome', review.outcome, 'reason', review.reason, 'reviewer', reviewer.display_name, 'reviewedAt', review.reviewed_at
            ) END AS review
          FROM p32.thesis_receipt_submissions AS s
          JOIN p32.users AS submitter ON submitter.user_id = s.submitted_by
          LEFT JOIN p32.thesis_receipt_reviews AS review USING (request_id, sequence)
          LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by
          WHERE s.request_id = p_request AND (p_before IS NULL OR s.sequence < p_before)
          ORDER BY s.sequence DESC LIMIT 11
        ) AS page), '[]'::JSONB)
      )
      WHERE p32.can_read_thesis_receipts(p_actor, p_role, p_request);
    $get$;

    CREATE FUNCTION p32.get_thesis_receipt_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_sequence INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT s.pdf FROM p32.thesis_receipt_submissions AS s
      WHERE s.request_id = p_request AND s.sequence = p_sequence
        AND p32.can_read_thesis_receipts(p_actor, p_role, p_request);
    $pdf$;

    CREATE FUNCTION p32.list_course_manager_theses(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT COALESCE(jsonb_agg(
        entry.item || jsonb_build_object('receiptStatus', p32.thesis_receipt_status((entry.item->>'requestId')::UUID))
        ORDER BY entry.position), '[]'::JSONB)
      FROM jsonb_array_elements(p32.list_course_manager_theses_before_plan10(p_actor, p_after))
        WITH ORDINALITY AS entry(item, position);
    $queue$;

    CREATE FUNCTION p32.project_document_rows(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (doc_key TEXT, occurred_at TIMESTAMPTZ, item JSONB)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rows$
      SELECT base.doc_key, base.occurred_at, base.item
      FROM p32.project_document_rows_before_plan10(p_actor, p_role, p_project) AS base

      UNION ALL
      SELECT format('receipt:%s:%s', s.request_id, lpad(s.sequence::TEXT, 10, '0')), s.submitted_at,
        jsonb_build_object('type', 'receipt', 'requestId', s.request_id, 'version', s.sequence,
          'thesisVersion', s.thesis_version, 'title', req.title, 'status', COALESCE(review.outcome, 'pending'),
          'submittedByName', submitter.display_name,
          'review', CASE WHEN review.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'course_manager', 'byName', reviewer.display_name, 'at', review.reviewed_at) END,
          'files', jsonb_build_array(jsonb_build_object('kind', 'pdf', 'bytes', octet_length(s.pdf))))
      FROM p32.exam_requests AS req
      JOIN p32.thesis_receipt_submissions AS s ON s.request_id = req.request_id
      LEFT JOIN p32.users AS submitter ON submitter.user_id = s.submitted_by
      LEFT JOIN p32.thesis_receipt_reviews AS review ON review.request_id = s.request_id AND review.sequence = s.sequence
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by
      WHERE req.project_id = p_project AND p32.can_read_thesis_receipts(p_actor, p_role, req.request_id);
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
      IF EXISTS (SELECT 1 FROM p32.thesis_receipt_submissions) THEN
        RAISE EXCEPTION 'Thesis delivery evidence exists. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    DROP FUNCTION ${RUNTIME};
    DROP FUNCTION ${INTERNAL};
    DROP TABLE p32.thesis_receipt_reviews, p32.thesis_receipt_submissions RESTRICT;
    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}_before_plan10(${args}) RENAME TO ${name};`).join('\n    ')}
    GRANT EXECUTE ON FUNCTION ${REPLACED_RUNTIME.map(([name, args]) => `p32.${name}(${args})`).join(', ')} TO p32_app;
  `)
}
