// PLAN-19 / HIST-04 / FR-18.03–04: หน้ารวมเอกสารย้อนหลังข้ามโมดูล
// อ่านเฉพาะ metadata จากตารางต้นทาง ไม่คัดลอกเอกสาร ไม่สร้างตารางใหม่ และไม่มีเส้นทางไฟล์ใหม่ ดาวน์โหลดใช้ API ของโมดูลเดิม
// สิทธิ์ของแต่ละประเภทเรียกตัวช่วยเดียวกับที่โมดูลนั้นใช้ตรวจตอนเปิดไฟล์ ถ้าแก้กติกาโมดูลใด ต้องทวนส่วนของประเภทนั้นด้วย
// ไม่รวมเอกสารประเมินผลสอบและกรณีพิเศษ ซึ่งจำกัดบทบาทภายในและยังเปิดจากหน้าของโมดูลเดิม
// down ลบเฉพาะฟังก์ชันของไฟล์นี้ ไม่แตะข้อมูลหรือหลักฐาน

export function up(pgm) {
  pgm.sql(`
    -- โครงงานที่บทบาทนั้นมีความเกี่ยวข้องอยู่ในปัจจุบัน ใช้ทั้งตัวเลือกโครงงานและตัดสินว่าเปิดโครงงานได้หรือไม่
    CREATE FUNCTION p32.document_projects(p_actor UUID, p_role TEXT)
      RETURNS TABLE (project_id UUID)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $projects$
      SELECT scope.project_id FROM p32.continuation_projects(p_actor, p_role, NULL) AS scope
      WHERE p_role IN ('student', 'course_manager')
      UNION
      SELECT member.project_id
      FROM p32.project_participants AS member
      JOIN p32.users AS account ON account.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'advisor'
      WHERE p_role = 'advisor' AND member.user_id = p_actor AND member.relationship = 'advisor'
        AND account.is_active AND account.email_verified_at IS NOT NULL
      UNION
      SELECT req.project_id
      FROM p32.exam_requests AS req
      JOIN LATERAL (
        SELECT revision FROM p32.exam_schedule_revisions WHERE request_id = req.request_id ORDER BY revision DESC LIMIT 1
      ) AS latest ON TRUE
      WHERE p_role = 'examiner' AND p32.can_read_exam_schedule(p_actor, 'examiner', req.request_id, latest.revision);
    $projects$;

    -- หนึ่งแถวต่อหนึ่งฉบับเอกสารที่บทบาทนั้นเปิดได้ในโครงงาน ไฟล์ที่ bytes เป็น null คือฉบับนั้นยังไม่มีไฟล์ชนิดนั้น
    -- คีย์ submittedByName หรือ byName ที่ไม่มีอยู่ หมายถึงหน้าของโมดูลเดิมไม่เปิดเผยชื่อให้บทบาทนั้น
    CREATE FUNCTION p32.project_document_rows(p_actor UUID, p_role TEXT, p_project UUID)
      RETURNS TABLE (doc_key TEXT, occurred_at TIMESTAMPTZ, item JSONB)
      LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $rows$
      -- รายงานของนักศึกษาสมาชิก: ทุกฉบับทั้งสามรอบ ต้นฉบับและฉบับรับรอง พร้อมผู้ส่งและผลตรวจที่ปรึกษา
      SELECT format('report:%s:%s', v.round_number, lpad(v.version_number::TEXT, 10, '0')), v.submitted_at,
        jsonb_build_object('type', 'report', 'round', v.round_number, 'version', v.version_number,
          'status', CASE review.decision WHEN 'approved' THEN 'advisor_approved' WHEN 'changes_requested' THEN 'changes_requested' ELSE 'awaiting_advisor' END,
          'submittedByName', submitter.display_name,
          'review', CASE WHEN review.reviewed_at IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'advisor', 'byName', reviewer.display_name, 'at', review.reviewed_at) END,
          'files', jsonb_build_array(
            jsonb_build_object('kind', 'original', 'bytes', octet_length(v.document_pdf)),
            jsonb_build_object('kind', 'signed', 'bytes', octet_length(evidence.signed_pdf))))
      FROM p32.report_versions AS v
      LEFT JOIN p32.users AS submitter ON submitter.user_id = v.submitted_by
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = v.project_id AND review.round_number = v.round_number
        AND review.version_number = v.version_number AND review.review_stage = 'advisor'
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by
      LEFT JOIN p32.report_approval_documents AS evidence
        ON review.decision = 'approved' AND evidence.project_id = v.project_id
        AND evidence.round_number = v.round_number AND evidence.version_number = v.version_number
      WHERE p_role = 'student' AND v.project_id = p_project AND v.round_number BETWEEN 1 AND 3
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project))

      UNION ALL
      -- ที่ปรึกษา: เฉพาะต้นฉบับรุ่นล่าสุดที่รอตรวจ ตามคิวเดิม
      SELECT format('report:%s:%s', r.round, lpad(pending.version_number::TEXT, 10, '0')), pending.submitted_at,
        jsonb_build_object('type', 'report', 'round', r.round, 'version', pending.version_number, 'status', 'awaiting_advisor', 'review', NULL,
          'files', jsonb_build_array(jsonb_build_object('kind', 'original', 'bytes', octet_length(v.document_pdf))))
      FROM generate_series(1, 3) AS r(round)
      JOIN LATERAL p32.pending_advisor_reports(p_actor, p_project, r.round::SMALLINT, NULL) AS pending ON TRUE
      JOIN p32.report_versions AS v ON v.project_id = pending.project_id AND v.round_number = r.round AND v.version_number = pending.version_number
      WHERE p_role = 'advisor'

      UNION ALL
      -- ผู้ดูแลรายวิชา: เฉพาะฉบับรับรองของรุ่นล่าสุดในรายวิชาและภาคเรียนที่ดูแล ตามหน้าตรวจเดิม
      SELECT format('report:%s:%s', r.round, lpad(signed.version_number::TEXT, 10, '0')), v.submitted_at,
        jsonb_build_object('type', 'report', 'round', r.round, 'version', signed.version_number, 'status', 'advisor_approved',
          'review', jsonb_build_object('byRole', 'advisor', 'at', signed.approved_at),
          'files', jsonb_build_array(jsonb_build_object('kind', 'signed', 'bytes', octet_length(evidence.signed_pdf))))
      FROM generate_series(1, 3) AS r(round)
      JOIN LATERAL p32.signed_reports_for_course_manager(p_actor, p_project, r.round::SMALLINT, NULL) AS signed ON TRUE
      JOIN p32.report_approval_documents AS evidence ON evidence.evidence_id = signed.evidence_id
      JOIN p32.report_versions AS v ON v.project_id = signed.project_id AND v.round_number = r.round AND v.version_number = signed.version_number
      WHERE p_role = 'course_manager'

      UNION ALL
      SELECT format('continuation:%s', req.request_id), req.submitted_at,
        jsonb_build_object('type', 'continuation', 'requestId', req.request_id, 'version', req.version_number, 'title', req.title,
          'status', COALESCE(decision.outcome, 'submitted'), 'submittedByName', submitter.display_name,
          'review', CASE WHEN decision.request_id IS NULL THEN NULL ELSE jsonb_build_object('byRole', 'course_manager', 'at', decision.recorded_at) END,
          'files', jsonb_build_array(
            jsonb_build_object('kind', 'form', 'bytes', octet_length(req.form_pdf)),
            jsonb_build_object('kind', 'evidence', 'bytes', octet_length(decision.evidence_pdf))))
      FROM p32.continuation_requests AS req
      LEFT JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by
      LEFT JOIN p32.continuation_decisions AS decision ON decision.request_id = req.request_id
      WHERE p_role IN ('student', 'course_manager') AND req.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, p_role, p_project))

      UNION ALL
      SELECT format('exam:%s', req.request_id), req.submitted_at,
        jsonb_build_object('type', 'exam', 'requestId', req.request_id, 'version', req.version_number, 'title', req.title,
          'status', COALESCE(eligibility.outcome, documents.outcome, 'submitted'), 'submittedByName', submitter.display_name,
          'review', CASE WHEN documents.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'course_manager', 'at', COALESCE(eligibility.recorded_at, documents.recorded_at)) END,
          'files', jsonb_build_array(
            jsonb_build_object('kind', 'form', 'bytes', octet_length(req.form_pdf)),
            jsonb_build_object('kind', 'manuscript', 'bytes', octet_length(req.manuscript_pdf)),
            jsonb_build_object('kind', 'supporting', 'bytes', octet_length(req.supporting_pdf)),
            jsonb_build_object('kind', 'evidence', 'bytes', octet_length(eligibility.evidence_pdf))))
      FROM p32.exam_requests AS req
      LEFT JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by
      LEFT JOIN p32.exam_document_reviews AS documents ON documents.request_id = req.request_id
      LEFT JOIN p32.exam_eligibility_decisions AS eligibility ON eligibility.request_id = req.request_id
      WHERE p_role IN ('student', 'course_manager') AND req.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, p_role, p_project))

      UNION ALL
      -- หลักฐานแต่งตั้ง: นักศึกษาสมาชิกเปิดได้ทุกฉบับ บทบาทอื่นเฉพาะฉบับปัจจุบัน ที่ปรึกษาเปิดได้เมื่ออยู่ในกรรมการเหมือนหน้ากำหนดสอบ
      SELECT format('appointment:%s:%s', schedule.request_id, lpad(schedule.revision::TEXT, 10, '0')), schedule.recorded_at,
        jsonb_build_object('type', 'appointment', 'requestId', schedule.request_id, 'version', schedule.revision, 'title', req.title,
          'status', CASE WHEN schedule.revision = latest.revision THEN 'current' ELSE 'superseded' END, 'review', NULL,
          'files', jsonb_build_array(jsonb_build_object('kind', 'appointment', 'bytes', octet_length(schedule.appointment_pdf))))
      FROM p32.exam_requests AS req
      JOIN p32.exam_schedule_revisions AS schedule ON schedule.request_id = req.request_id
      JOIN LATERAL (
        SELECT max(revision) AS revision FROM p32.exam_schedule_revisions WHERE request_id = req.request_id
      ) AS latest ON TRUE
      WHERE req.project_id = p_project AND (p_role = 'student' OR schedule.revision = latest.revision)
        AND p32.can_read_exam_schedule(p_actor, CASE WHEN p_role = 'advisor' THEN 'examiner' ELSE p_role END, req.request_id, schedule.revision)

      UNION ALL
      SELECT format('correction:%s:%s', v.request_id, lpad(v.version::TEXT, 10, '0')), v.submitted_at,
        jsonb_build_object('type', 'correction', 'requestId', v.request_id, 'version', v.version, 'title', req.title,
          'status', CASE WHEN review.accepted THEN 'accepted' WHEN review.accepted = FALSE THEN 'changes_required' ELSE 'pending' END,
          'submittedByName', submitter.display_name,
          'review', CASE WHEN review.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'advisor', 'byName', reviewer.display_name, 'at', review.reviewed_at) END,
          'files', jsonb_build_array(jsonb_build_object('kind', 'pdf', 'bytes', octet_length(v.pdf))))
      FROM p32.exam_requests AS req
      JOIN p32.exam_correction_versions AS v ON v.request_id = req.request_id
      LEFT JOIN p32.users AS submitter ON submitter.user_id = v.submitted_by
      LEFT JOIN p32.exam_correction_reviews AS review ON review.request_id = v.request_id AND review.version = v.version
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by
      WHERE req.project_id = p_project AND p32.can_access_exam_corrections(p_actor, p_role, req.request_id)

      UNION ALL
      -- เล่ม: นักศึกษาและที่ปรึกษาทุกฉบับ ผู้ดูแลรายวิชาเฉพาะฉบับที่ที่ปรึกษารับรอง
      SELECT format('thesis:%s:%s', v.request_id, lpad(v.version::TEXT, 10, '0')), v.submitted_at,
        jsonb_build_object('type', 'thesis', 'requestId', v.request_id, 'version', v.version, 'title', req.title,
          'status', CASE WHEN review.endorsed THEN 'endorsed' WHEN review.endorsed = FALSE THEN 'changes_required' ELSE 'pending' END,
          'submittedByName', submitter.display_name,
          'review', CASE WHEN review.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'byRole', 'advisor', 'byName', reviewer.display_name, 'at', review.reviewed_at) END,
          'binding', CASE WHEN binding.request_id IS NULL THEN NULL ELSE jsonb_build_object(
            'outcome', binding.outcome, 'byRole', 'course_manager', 'byName', decider.display_name, 'at', binding.decided_at) END,
          'files', jsonb_build_array(jsonb_build_object('kind', 'pdf', 'bytes', octet_length(v.pdf))))
      FROM p32.exam_requests AS req
      JOIN p32.thesis_versions AS v ON v.request_id = req.request_id
      LEFT JOIN p32.users AS submitter ON submitter.user_id = v.submitted_by
      LEFT JOIN p32.thesis_reviews AS review ON review.request_id = v.request_id AND review.version = v.version
      LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by
      LEFT JOIN p32.thesis_binding_decisions AS binding ON binding.request_id = v.request_id AND binding.version = v.version
      LEFT JOIN p32.users AS decider ON decider.user_id = binding.decided_by
      WHERE req.project_id = p_project AND CASE
        WHEN p_role IN ('student', 'advisor') THEN p32.can_access_thesis(p_actor, p_role, req.request_id)
        WHEN p_role = 'course_manager' THEN p32.can_manage_thesis(p_actor, req.request_id) AND COALESCE(review.endorsed, FALSE)
        ELSE FALSE
      END;
    $rows$;

    CREATE FUNCTION p32.list_document_projects(p_actor UUID, p_role TEXT, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "projectId"), '[]'::JSONB)
      FROM (
        SELECT project.project_id AS "projectId", project.group_label AS "groupLabel", offering.course_code AS "courseCode",
          offering.academic_year AS "academicYear", offering.term_code AS "termCode"
        FROM p32.document_projects(p_actor, p_role) AS scope
        JOIN p32.projects AS project ON project.project_id = scope.project_id
        JOIN p32.course_offerings AS offering ON offering.course_offering_id = project.course_offering_id
        WHERE p_after IS NULL OR project.project_id > p_after
        ORDER BY project.project_id LIMIT 21
      ) AS page;
    $list$;

    -- คืน NULL เมื่อเปิดโครงงานไม่ได้ และ {"changed": true} เมื่อรายการก่อน cursor ไม่ตรงกับตอนออก cursor
    -- cursor มีลายนิ้วมือของทุกรายการจนถึงตำแหน่งนั้น การถอนสิทธิ์บางส่วนหรือข้อมูลใหม่จึงไม่ปล่อยให้หน้าจอค้างหรือข้ามรายการ
    CREATE FUNCTION p32.list_project_documents(p_actor UUID, p_role TEXT, p_project UUID, p_type TEXT, p_after TEXT, p_seen TEXT)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH ordered AS (
        SELECT doc_key, item || jsonb_build_object('key', doc_key, 'projectId', p_project, 'occurredAt', occurred_at) AS item,
          row_number() OVER (ORDER BY occurred_at DESC, doc_key COLLATE "C" DESC) AS position
        FROM p32.project_document_rows(p_actor, p_role, p_project)
        WHERE p_type IS NULL OR item->>'type' = p_type
      ), boundary AS (
        SELECT COALESCE((SELECT position FROM ordered WHERE doc_key = p_after), 0) AS position
      ), page AS (
        SELECT ordered.* FROM ordered, boundary
        WHERE ordered.position > boundary.position ORDER BY ordered.position LIMIT 20
      ), last AS (
        SELECT max(position) AS position FROM page
      )
      SELECT CASE
        WHEN NOT EXISTS (SELECT 1 FROM p32.document_projects(p_actor, p_role) AS scope WHERE scope.project_id = p_project) THEN NULL
        WHEN p_after IS NOT NULL AND p_seen IS DISTINCT FROM (
          SELECT md5(string_agg(ordered.item::TEXT, ',' ORDER BY ordered.position)) FROM ordered, boundary
          WHERE ordered.position <= boundary.position
        ) THEN jsonb_build_object('changed', TRUE)
        ELSE jsonb_build_object(
          'documents', COALESCE((SELECT jsonb_agg(page.item ORDER BY page.position) FROM page), '[]'::JSONB),
          'next', (
            SELECT jsonb_build_object('key', (SELECT doc_key FROM page ORDER BY position DESC LIMIT 1),
              'seen', md5(string_agg(ordered.item::TEXT, ',' ORDER BY ordered.position)))
            FROM ordered, last
            WHERE ordered.position <= last.position AND EXISTS (SELECT 1 FROM ordered AS more WHERE more.position > last.position)
            HAVING count(*) > 0
          ))
      END;
    $list$;

    REVOKE ALL ON FUNCTION p32.document_projects(UUID, TEXT), p32.project_document_rows(UUID, TEXT, UUID),
      p32.list_document_projects(UUID, TEXT, UUID), p32.list_project_documents(UUID, TEXT, UUID, TEXT, TEXT, TEXT)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_document_projects(UUID, TEXT, UUID),
      p32.list_project_documents(UUID, TEXT, UUID, TEXT, TEXT, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.list_project_documents(UUID, TEXT, UUID, TEXT, TEXT, TEXT);
    DROP FUNCTION p32.list_document_projects(UUID, TEXT, UUID);
    DROP FUNCTION p32.project_document_rows(UUID, TEXT, UUID);
    DROP FUNCTION p32.document_projects(UUID, TEXT);
  `)
}
