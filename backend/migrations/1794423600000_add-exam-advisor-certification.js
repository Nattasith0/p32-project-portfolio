// PLAN-13 / FR-07.03–06, FR-08.01–05 / BRL-06, BRL-17, BRL-24
// เพิ่มขั้นที่ปรึกษารับรอง (พร้อม PDF ลงนาม) หรือส่งกลับ ก่อนคำขอสอบเข้าคิวผู้ดูแลรายวิชา และเก็บผลตรวจความซ้ำจากภายนอกต่อฉบับ
// ข้อมูลเดิมไม่ถูกแก้และไม่สร้างการรับรองย้อนหลัง ฉบับที่ผู้ดูแลบันทึกผลไว้ก่อนมีขั้นนี้ยังเปิดและดำเนินการขั้นถัดไปได้ตามหลักฐานเดิม
// ฟังก์ชันเดิมที่ต้องเปลี่ยนกติกาถูกเปลี่ยนชื่อเป็น *_before_certification และถอนสิทธิ์ runtime เพื่อให้ down คืนของเดิมได้ตรงตัว

const REPLACED = [
  ['list_exam_requests', 'UUID, TEXT, UUID, UUID'],
  ['record_exam_document_review', 'UUID, UUID, TEXT, TEXT'],
  ['record_exam_eligibility', 'UUID, UUID, TEXT, TEXT, TEXT, BYTEA'],
  ['revise_exam_request', 'UUID, UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA'],
  ['get_exam_request_file', 'UUID, TEXT, UUID, TEXT'],
  ['project_document_rows', 'UUID, TEXT, UUID'],
]
// ฟังก์ชันอ่านรุ่นแรกที่ API ไม่ได้เรียกแล้ว และไม่ตรวจกติกาคิวใหม่ จึงถอนสิทธิ์ runtime
const RETIRED = 'p32.get_exam_request_pdf(UUID, TEXT, UUID, TEXT), p32.get_exam_eligibility_pdf(UUID, TEXT, UUID)'
// project_document_rows เป็นตัวช่วยภายในของ list_project_documents จึงไม่เคย grant ให้ runtime
const RUNTIME_REPLACED = REPLACED.filter(([name]) => name !== 'project_document_rows')

const RUNTIME = `
  p32.list_exam_requests(UUID, TEXT, UUID, UUID),
  p32.list_advisor_exam_requests(UUID, BOOLEAN, UUID),
  p32.record_exam_advisor_review(UUID, UUID, TEXT, TEXT, BYTEA),
  p32.record_exam_document_review(UUID, UUID, TEXT, TEXT),
  p32.record_exam_eligibility(UUID, UUID, TEXT, TEXT, TEXT, BYTEA),
  p32.record_exam_similarity_check(UUID, UUID, INTEGER, NUMERIC, TEXT, TEXT, TEXT, BYTEA),
  p32.revise_exam_request(UUID, UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA),
  p32.get_exam_request_file(UUID, TEXT, UUID, TEXT),
  p32.get_exam_similarity_pdf(UUID, TEXT, UUID, INTEGER)`

const INTERNAL = `
  p32.is_current_advisor(UUID, UUID),
  p32.exam_projects(UUID, TEXT, UUID),
  p32.exam_request_visible(TEXT, UUID),
  p32.exam_request_awaits_advisor(UUID),
  p32.exam_request_status(UUID),
  p32.exam_request_item(TEXT, UUID),
  p32.project_document_rows(UUID, TEXT, UUID)`

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_advisor_reviews (
      request_id UUID PRIMARY KEY REFERENCES p32.exam_requests (request_id),
      outcome TEXT NOT NULL CHECK (outcome IN ('certified', 'changes_requested')),
      note TEXT NOT NULL CHECK (char_length(note) <= 2000),
      reviewed_by UUID NOT NULL REFERENCES p32.users (user_id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(reviewed_at)),
      signed_pdf BYTEA CHECK (octet_length(signed_pdf) BETWEEN 9 AND 5242880),
      signed_pdf_sha256 BYTEA GENERATED ALWAYS AS (sha256(signed_pdf)) STORED,
      CHECK ((outcome = 'certified') = (signed_pdf IS NOT NULL)),
      CHECK (outcome = 'certified' OR char_length(btrim(note)) > 0)
    );

    CREATE TABLE p32.exam_similarity_checks (
      request_id UUID NOT NULL REFERENCES p32.exam_requests (request_id),
      sequence INTEGER NOT NULL CHECK (sequence > 0),
      similarity_percent NUMERIC(5, 2) NOT NULL CHECK (similarity_percent BETWEEN 0 AND 100),
      outcome TEXT NOT NULL CHECK (outcome IN ('acceptable', 'revision_required')),
      considered_by TEXT NOT NULL CHECK (char_length(btrim(considered_by)) BETWEEN 1 AND 200),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(recorded_at)),
      report_pdf BYTEA NOT NULL CHECK (octet_length(report_pdf) BETWEEN 9 AND 5242880),
      manuscript_sha256 BYTEA NOT NULL CHECK (octet_length(manuscript_sha256) = 32),
      PRIMARY KEY (request_id, sequence)
    );
    REVOKE ALL ON TABLE p32.exam_advisor_reviews, p32.exam_similarity_checks FROM PUBLIC, p32_app;

    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}(${args}) RENAME TO ${name}_before_certification;`).join('\n    ')}
    REVOKE ALL ON FUNCTION ${RUNTIME_REPLACED.map(([name, args]) => `p32.${name}_before_certification(${args})`).join(', ')} FROM p32_app;
    REVOKE ALL ON FUNCTION ${RETIRED} FROM p32_app;

    CREATE FUNCTION p32.is_current_advisor(p_actor UUID, p_project UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $advisor$
      SELECT EXISTS (
        SELECT 1 FROM p32.project_participants AS member
        JOIN p32.users AS account ON account.user_id = member.user_id
        JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'advisor'
        WHERE member.project_id = p_project AND member.user_id = p_actor AND member.relationship = 'advisor'
          AND account.is_active AND account.email_verified_at IS NOT NULL
      );
    $advisor$;

    -- โครงงานคำขอสอบที่บทบาทนั้นเกี่ยวข้องอยู่ในปัจจุบัน: สมาชิก ผู้ดูแลรายวิชา หรือที่ปรึกษาที่ได้รับมอบหมาย
    CREATE FUNCTION p32.exam_projects(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (project_id UUID) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT scope.project_id FROM p32.continuation_projects(p_actor, p_role, p_project) AS scope
      WHERE p_role IN ('student', 'course_manager')
      UNION ALL
      SELECT member.project_id FROM p32.project_participants AS member
      WHERE p_role = 'advisor' AND member.user_id = p_actor AND member.relationship = 'advisor'
        AND (p_project IS NULL OR member.project_id = p_project)
        AND p32.is_current_advisor(p_actor, member.project_id);
    $scope$;

    -- BRL-06: ผู้ดูแลรายวิชาเห็นฉบับที่ที่ปรึกษารับรองพร้อมเอกสารลงนามแล้ว
    -- รวมฉบับที่ผู้ดูแลบันทึกผลไว้ก่อนมีขั้นรับรอง เพื่อรักษาหลักฐานและขั้นตอนที่ดำเนินไปแล้ว
    CREATE FUNCTION p32.exam_request_visible(p_role TEXT, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $visible$
      SELECT p_role IS DISTINCT FROM 'course_manager'
        OR EXISTS (SELECT 1 FROM p32.exam_advisor_reviews AS a WHERE a.request_id = p_request AND a.outcome = 'certified')
        OR EXISTS (SELECT 1 FROM p32.exam_document_reviews AS d WHERE d.request_id = p_request);
    $visible$;

    -- ฉบับที่ที่ปรึกษายังต้องพิจารณา รวมคำขอเดิมที่ผู้ดูแลบันทึกเอกสารครบไว้ก่อนมีขั้นรับรองแต่ยังไม่ลงผลสิทธิ์สอบ
    -- ให้รับรองฉบับเดิมเพิ่มโดยคงผลตรวจเอกสารไว้ (เจ้าของยืนยัน 3 ธันวาคม 2569)
    CREATE FUNCTION p32.exam_request_awaits_advisor(p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $awaits$
      SELECT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        WHERE req.request_id = p_request
          AND NOT EXISTS (SELECT 1 FROM p32.exam_requests AS newer
            WHERE newer.project_id = req.project_id AND newer.version_number > req.version_number)
          AND NOT EXISTS (SELECT 1 FROM p32.exam_advisor_reviews AS a WHERE a.request_id = req.request_id)
          AND NOT EXISTS (SELECT 1 FROM p32.exam_document_reviews AS d
            WHERE d.request_id = req.request_id AND d.outcome = 'changes_requested')
          AND NOT EXISTS (SELECT 1 FROM p32.exam_eligibility_decisions AS e WHERE e.request_id = req.request_id)
      );
    $awaits$;

    -- submitted = รอที่ปรึกษา, advisor_certified = รอผู้ดูแลตรวจเอกสาร ส่วนค่าอื่นคงความหมายเดิม
    CREATE FUNCTION p32.exam_request_status(p_request UUID)
      RETURNS TEXT LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $status$
      SELECT COALESCE(
        eligibility.outcome,
        CASE WHEN advisor.outcome = 'changes_requested' THEN 'changes_requested' END,
        documents.outcome,
        CASE WHEN advisor.outcome = 'certified' THEN 'advisor_certified' END,
        'submitted')
      FROM p32.exam_requests AS req
      LEFT JOIN p32.exam_advisor_reviews AS advisor USING (request_id)
      LEFT JOIN p32.exam_document_reviews AS documents USING (request_id)
      LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
      WHERE req.request_id = p_request;
    $status$;

    -- รายการคำขอหนึ่งฉบับตามบทบาท ผู้เรียกต้องตรวจขอบเขตโครงงานและ exam_request_visible ก่อน
    CREATE FUNCTION p32.exam_request_item(p_role TEXT, p_request UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $item$
      SELECT jsonb_build_object(
          'requestId', req.request_id, 'projectId', req.project_id, 'groupLabel', project.group_label,
          'courseCode', offering.course_code, 'termCode', offering.term_code, 'academicYear', offering.academic_year,
          'versionNumber', req.version_number, 'title', req.title, 'submittedAt', req.submitted_at,
          'submittedByName', submitter.display_name,
          'status', p32.exam_request_status(req.request_id),
          'advisorReview', CASE WHEN advisor.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', advisor.outcome, 'note', advisor.note, 'recordedAt', advisor.reviewed_at,
            'reviewerName', reviewer.display_name) END,
          'documentReview', CASE WHEN documents.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', documents.outcome, 'note', documents.note, 'recordedAt', documents.recorded_at) END,
          'eligibility', CASE WHEN p_role <> 'advisor' AND eligibility.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', eligibility.outcome, 'note', eligibility.note, 'authority', eligibility.authority,
            'recordedAt', eligibility.recorded_at) END,
          'schedule', CASE WHEN p_role <> 'advisor'
            THEN p32.exam_schedule_summary(req.request_id, p_role = 'course_manager') END,
          'examResult', CASE WHEN p_role <> 'advisor' THEN p32.exam_result_summary(req.request_id) END,
          'resultRecorder', CASE WHEN p_role = 'course_manager' THEN p32.exam_result_recorder(req.request_id) END,
          'fileBytes', jsonb_build_object(
            'form', octet_length(req.form_pdf), 'manuscript', octet_length(req.manuscript_pdf),
            'supporting', octet_length(req.supporting_pdf), 'certification', octet_length(advisor.signed_pdf),
            'evidence', CASE WHEN p_role <> 'advisor' THEN octet_length(eligibility.evidence_pdf) END)
        )
        -- BRL-24: ผลตรวจความซ้ำเปิดเฉพาะผู้ดูแลรายวิชา พร้อมบอกฉบับล่าสุดของโครงงานที่มีผลตรวจ
        || CASE WHEN p_role = 'course_manager' THEN jsonb_build_object(
          'similarityChecks', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'sequence', c.sequence, 'similarityPercent', c.similarity_percent, 'outcome', c.outcome,
              'considerer', c.considered_by, 'note', c.note, 'recordedAt', c.recorded_at,
              'recordedByName', recorder.display_name, 'reportBytes', octet_length(c.report_pdf)) ORDER BY c.sequence)
            FROM p32.exam_similarity_checks AS c
            JOIN p32.users AS recorder ON recorder.user_id = c.recorded_by
            WHERE c.request_id = req.request_id), '[]'::JSONB),
          'latestCheckedVersion', (
            SELECT max(other.version_number) FROM p32.exam_requests AS other
            JOIN p32.exam_similarity_checks AS c ON c.request_id = other.request_id
            WHERE other.project_id = req.project_id)
        ) ELSE '{}'::JSONB END
      FROM p32.exam_requests AS req
      JOIN p32.projects AS project ON project.project_id = req.project_id
      JOIN p32.course_offerings AS offering USING (course_offering_id)
      JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by
      LEFT JOIN p32.exam_advisor_reviews AS advisor ON advisor.request_id = req.request_id
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = advisor.reviewed_by
      LEFT JOIN p32.exam_document_reviews AS documents ON documents.request_id = req.request_id
      LEFT JOIN p32.exam_eligibility_decisions AS eligibility ON eligibility.request_id = req.request_id
      WHERE req.request_id = p_request;
    $item$;

    CREATE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), visible AS (
        SELECT req.request_id, req.submitted_at, req.version_number
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        WHERE p32.exam_request_visible(p_role, req.request_id)
      ), page AS (
        SELECT * FROM visible
        WHERE p_after IS NULL OR (submitted_at, version_number, request_id) < (
          SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
          FROM visible AS cursor WHERE cursor.request_id = p_after)
        ORDER BY submitted_at DESC, version_number DESC, request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(p32.exam_request_item(p_role, page.request_id)
          ORDER BY page.submitted_at DESC, page.version_number DESC, page.request_id DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    -- p_pending TRUE คือคิวรอพิจารณา FALSE คือทุกฉบับของโครงงานที่ได้รับมอบหมายปัจจุบัน
    -- ตัวชี้หน้าเทียบกับทุกฉบับในขอบเขต รายการที่เพิ่งพิจารณาแล้วจึงยังใช้เป็นตัวชี้หน้าได้
    CREATE FUNCTION p32.list_advisor_exam_requests(p_actor UUID, p_pending BOOLEAN, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      WITH scoped AS (
        SELECT req.request_id, req.submitted_at, req.version_number
        FROM p32.exam_projects(p_actor, 'advisor', NULL) AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
      ), page AS (
        SELECT * FROM scoped
        WHERE (NOT p_pending OR p32.exam_request_awaits_advisor(request_id))
          AND (p_after IS NULL OR (submitted_at, version_number, request_id) < (
            SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
            FROM scoped AS cursor WHERE cursor.request_id = p_after))
        ORDER BY submitted_at DESC, version_number DESC, request_id DESC LIMIT 21
      )
      SELECT COALESCE((SELECT jsonb_agg(p32.exam_request_item('advisor', page.request_id)
        ORDER BY page.submitted_at DESC, page.version_number DESC, page.request_id DESC) FROM page), '[]'::JSONB);
    $queue$;

    -- ผลของที่ปรึกษาบันทึกได้ครั้งเดียวต่อฉบับล่าสุด ตรวจการมอบหมายซ้ำและ lock ไว้จนจบ transaction
    CREATE FUNCTION p32.record_exam_advisor_review(p_actor UUID, p_request UUID, p_outcome TEXT, p_note TEXT, p_pdf BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $certify$
    DECLARE
      target_project UUID;
    BEGIN
      IF p_outcome IS NULL OR p_outcome NOT IN ('certified', 'changes_requested') OR p_note IS NULL
        OR char_length(p_note) > 2000 OR (p_outcome = 'changes_requested' AND btrim(p_note) = '')
        OR (p_outcome = 'certified') IS DISTINCT FROM (p_pdf IS NOT NULL)
        OR (p_pdf IS NOT NULL AND (octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
          OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex')))
      THEN RETURN 'invalid'; END IF;

      SELECT project_id INTO target_project FROM p32.exam_requests WHERE request_id = p_request;
      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS account ON account.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'advisor'
      WHERE member.project_id = target_project AND member.user_id = p_actor AND member.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      FOR SHARE OF member, account, role;
      IF NOT FOUND THEN RETURN 'not_found'; END IF;

      -- lock โครงงานเดียวกับ revise_exam_request ให้การพิจารณากับการส่งฉบับใหม่เกิดตามลำดับ
      PERFORM 1 FROM p32.projects WHERE project_id = target_project FOR UPDATE;
      IF NOT p32.exam_request_awaits_advisor(p_request) THEN RETURN 'conflict'; END IF;

      -- เอกสารลงนามของฉบับอื่นในโครงงานเดียวกันใช้รับรองฉบับนี้ไม่ได้
      IF p_pdf IS NOT NULL AND EXISTS (
        SELECT 1 FROM p32.exam_advisor_reviews AS earlier
        JOIN p32.exam_requests AS req USING (request_id)
        WHERE req.project_id = target_project AND earlier.signed_pdf_sha256 = sha256(p_pdf)
      ) THEN RETURN 'reused_document'; END IF;

      INSERT INTO p32.exam_advisor_reviews (request_id, outcome, note, reviewed_by, signed_pdf)
      VALUES (p_request, p_outcome, p_note, p_actor, p_pdf)
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $certify$;

    CREATE FUNCTION p32.record_exam_document_review(p_actor UUID, p_request UUID, p_outcome TEXT, p_note TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $review$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request AND p32.exam_request_visible('course_manager', req.request_id)
      ) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      SELECT advisor.request_id, p_outcome, p_note, p_actor
      FROM p32.exam_advisor_reviews AS advisor
      WHERE advisor.request_id = p_request AND advisor.outcome = 'certified'
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $review$;

    -- FR-08.01: ยอมรับเฉพาะฉบับที่ที่ปรึกษารับรองแล้วและเอกสารครบ
    CREATE FUNCTION p32.record_exam_eligibility(
      p_actor UUID, p_request UUID, p_outcome TEXT, p_authority TEXT, p_note TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $decision$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request AND p32.exam_request_visible('course_manager', req.request_id)
      ) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      SELECT documents.request_id, p_outcome, p_authority, p_note, p_actor, p_pdf
      FROM p32.exam_document_reviews AS documents
      JOIN p32.exam_advisor_reviews AS advisor
        ON advisor.request_id = documents.request_id AND advisor.outcome = 'certified'
      WHERE documents.request_id = p_request AND documents.outcome = 'documents_complete'
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $decision$;

    -- บันทึกต่อท้ายผลตรวจของฉบับล่าสุดที่รับรองแล้วและยังไม่ลงผลสิทธิ์สอบ p_previous คือจำนวนผลที่ผู้บันทึกเห็นอยู่
    -- ผลนี้ไม่เปลี่ยนสถานะคำขอและไม่ตัดสินสิทธิ์สอบ
    CREATE FUNCTION p32.record_exam_similarity_check(
      p_actor UUID, p_request UUID, p_previous INTEGER, p_percent NUMERIC, p_outcome TEXT, p_considerer TEXT,
      p_note TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $similarity$
    DECLARE
      target_project UUID;
      recorded INTEGER;
    BEGIN
      SELECT req.project_id INTO target_project FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request AND p32.exam_request_visible('course_manager', req.request_id);
      IF NOT FOUND THEN RETURN 'not_found'; END IF;

      PERFORM 1 FROM p32.projects WHERE project_id = target_project FOR UPDATE;
      IF NOT EXISTS (SELECT 1 FROM p32.exam_advisor_reviews WHERE request_id = p_request AND outcome = 'certified')
        OR EXISTS (SELECT 1 FROM p32.exam_eligibility_decisions WHERE request_id = p_request)
        OR EXISTS (
          SELECT 1 FROM p32.exam_requests AS req
          JOIN p32.exam_requests AS newer ON newer.project_id = req.project_id AND newer.version_number > req.version_number
          WHERE req.request_id = p_request)
      THEN RETURN 'conflict'; END IF;

      SELECT count(*) INTO recorded FROM p32.exam_similarity_checks WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM recorded THEN RETURN 'conflict'; END IF;

      INSERT INTO p32.exam_similarity_checks (
        request_id, sequence, similarity_percent, outcome, considered_by, note, recorded_by, report_pdf, manuscript_sha256
      )
      SELECT req.request_id, recorded + 1, p_percent, p_outcome, p_considerer, p_note, p_actor, p_pdf, sha256(req.manuscript_pdf)
      FROM p32.exam_requests AS req WHERE req.request_id = p_request;
      RETURN 'saved';
    END;
    $similarity$;

    -- BRL-17: ฉบับใหม่สร้างได้จากฉบับล่าสุดที่ที่ปรึกษาหรือผู้ดูแลส่งกลับเท่านั้น
    CREATE FUNCTION p32.revise_exam_request(
      p_actor UUID, p_project UUID, p_previous UUID, p_title TEXT, p_form BYTEA, p_manuscript BYTEA, p_supporting BYTEA
    )
      RETURNS TABLE (outcome TEXT, saved_id UUID, saved_version INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $revision$
    DECLARE
      latest RECORD;
      new_id UUID;
      new_version INTEGER;
    BEGIN
      PERFORM project.project_id FROM p32.projects AS project
      JOIN p32.continuation_projects(p_actor, 'student', p_project) AS scope USING (project_id)
      WHERE project.project_id = p_project FOR UPDATE OF project;
      IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project) AS scope
        WHERE scope.project_id = p_project
      ) THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      SELECT req.request_id, req.version_number, p32.exam_request_status(req.request_id) AS status INTO latest
      FROM p32.exam_requests AS req
      WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1;
      IF latest.request_id IS NULL OR latest.request_id IS DISTINCT FROM p_previous
        OR latest.status IS DISTINCT FROM 'changes_requested' THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      INSERT INTO p32.exam_requests AS req (
        project_id, version_number, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf
      ) VALUES (p_project, latest.version_number + 1, p_title, p_actor, p_form, p_manuscript, p_supporting)
      RETURNING req.request_id, req.version_number INTO new_id, new_version;
      RETURN QUERY SELECT 'saved'::TEXT, new_id, new_version;
    END;
    $revision$;

    CREATE FUNCTION p32.get_exam_request_file(p_actor UUID, p_role TEXT, p_request UUID, p_kind TEXT)
      RETURNS TABLE (project_id UUID, version_number INTEGER, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT file.project_id, file.version_number, file.pdf
      FROM (
        SELECT req.project_id, req.version_number,
          CASE p_kind
            WHEN 'form' THEN req.form_pdf
            WHEN 'manuscript' THEN req.manuscript_pdf
            WHEN 'supporting' THEN req.supporting_pdf
            WHEN 'certification' THEN advisor.signed_pdf
            WHEN 'evidence' THEN CASE WHEN p_role <> 'advisor' THEN eligibility.evidence_pdf END
          END AS pdf
        FROM p32.exam_requests AS req
        JOIN LATERAL p32.exam_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
        LEFT JOIN p32.exam_advisor_reviews AS advisor ON advisor.request_id = req.request_id
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility ON eligibility.request_id = req.request_id
        WHERE req.request_id = p_request AND p32.exam_request_visible(p_role, req.request_id)
      ) AS file
      WHERE file.pdf IS NOT NULL;
    $file$;

    CREATE FUNCTION p32.get_exam_similarity_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_sequence INTEGER)
      RETURNS TABLE (project_id UUID, version_number INTEGER, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $report$
      SELECT req.project_id, req.version_number, c.report_pdf
      FROM p32.exam_similarity_checks AS c
      JOIN p32.exam_requests AS req ON req.request_id = c.request_id
      JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
      WHERE p_role = 'course_manager' AND c.request_id = p_request AND c.sequence = p_sequence;
    $report$;

    -- หน้ารวมเอกสาร: ประเภทอื่นใช้ตัวช่วยเดิม แทนเฉพาะคำขอสอบ และเพิ่มหลักฐานตรวจความซ้ำของผู้ดูแลรายวิชา
    CREATE FUNCTION p32.project_document_rows(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (doc_key TEXT, occurred_at TIMESTAMPTZ, item JSONB)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rows$
      SELECT base.doc_key, base.occurred_at, base.item
      FROM p32.project_document_rows_before_certification(p_actor, p_role, p_project) AS base
      WHERE base.item->>'type' <> 'exam'

      UNION ALL
      SELECT format('exam:%s', req.request_id), req.submitted_at,
        jsonb_build_object('type', 'exam', 'requestId', req.request_id, 'version', req.version_number, 'title', req.title,
          'status', p32.exam_request_status(req.request_id), 'submittedByName', submitter.display_name,
          'review', CASE WHEN documents.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'course_manager', 'at', COALESCE(eligibility.recorded_at, documents.recorded_at)) END,
          'certification', CASE WHEN advisor.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'outcome', advisor.outcome, 'byRole', 'advisor', 'byName', reviewer.display_name, 'at', advisor.reviewed_at) END,
          'files', jsonb_build_array(
            jsonb_build_object('kind', 'form', 'bytes', octet_length(req.form_pdf)),
            jsonb_build_object('kind', 'manuscript', 'bytes', octet_length(req.manuscript_pdf)),
            jsonb_build_object('kind', 'supporting', 'bytes', octet_length(req.supporting_pdf)),
            jsonb_build_object('kind', 'certification', 'bytes', octet_length(advisor.signed_pdf)))
            || CASE WHEN p_role = 'advisor' THEN '[]'::JSONB ELSE jsonb_build_array(
              jsonb_build_object('kind', 'evidence', 'bytes', octet_length(eligibility.evidence_pdf))) END)
      FROM p32.exam_requests AS req
      LEFT JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by
      LEFT JOIN p32.exam_advisor_reviews AS advisor ON advisor.request_id = req.request_id
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = advisor.reviewed_by
      LEFT JOIN p32.exam_document_reviews AS documents ON documents.request_id = req.request_id
      LEFT JOIN p32.exam_eligibility_decisions AS eligibility ON eligibility.request_id = req.request_id
      WHERE p_role IN ('student', 'course_manager', 'advisor') AND req.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.exam_projects(p_actor, p_role, p_project))
        AND p32.exam_request_visible(p_role, req.request_id)

      UNION ALL
      SELECT format('similarity:%s:%s', c.request_id, lpad(c.sequence::TEXT, 10, '0')), c.recorded_at,
        jsonb_build_object('type', 'similarity', 'requestId', c.request_id, 'version', req.version_number,
          'sequence', c.sequence, 'title', req.title, 'status', c.outcome,
          'review', jsonb_build_object('byRole', 'course_manager', 'byName', recorder.display_name, 'at', c.recorded_at),
          'files', jsonb_build_array(jsonb_build_object('kind', 'report', 'bytes', octet_length(c.report_pdf))))
      FROM p32.exam_similarity_checks AS c
      JOIN p32.exam_requests AS req ON req.request_id = c.request_id
      JOIN p32.users AS recorder ON recorder.user_id = c.recorded_by
      WHERE p_role = 'course_manager' AND req.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project));
    $rows$;

    REVOKE ALL ON FUNCTION ${INTERNAL} FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION ${RUNTIME} FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION ${RUNTIME} TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_requests, p32.exam_advisor_reviews, p32.exam_similarity_checks IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_advisor_reviews) OR EXISTS (SELECT 1 FROM p32.exam_similarity_checks) THEN
        RAISE EXCEPTION 'Exam certifications or similarity checks exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    DROP FUNCTION ${RUNTIME};
    DROP FUNCTION ${INTERNAL};
    DROP TABLE p32.exam_similarity_checks, p32.exam_advisor_reviews RESTRICT;

    ${REPLACED.map(([name, args]) => `ALTER FUNCTION p32.${name}_before_certification(${args}) RENAME TO ${name};`).join('\n    ')}
    GRANT EXECUTE ON FUNCTION ${RUNTIME_REPLACED.map(([name, args]) => `p32.${name}(${args})`).join(', ')} TO p32_app;
    GRANT EXECUTE ON FUNCTION ${RETIRED} TO p32_app;
  `)
}
