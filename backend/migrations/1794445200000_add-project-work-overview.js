// สถานะงานต่อกลุ่มสำหรับคิว "รอคุณ" และหน้า "ทุกกลุ่มในรายวิชา" อ่านอย่างเดียว ไม่สร้างหรือแก้ตาราง
// ผู้ดูแลรายวิชา: ครบ 9 ขั้น โดยคิดจากข้อเท็จจริงที่หน้าเดิมของผู้ดูแลเปิดได้เท่านั้น (ไม่บอกว่ามีรายงานหรือเล่มที่ยังไม่ผ่านที่ปรึกษา)
// ที่ปรึกษา: เฉพาะขั้นที่รอที่ปรึกษาคนนั้นของโครงงานที่ยังได้รับมอบหมาย จึงไม่เพิ่มข้อมูลที่เห็น
// ถ้าแก้กติกาว่าใครต้องทำขั้นใด ต้องทวนฟังก์ชันของไฟล์นี้ด้วย

export function up(pgm) {
  pgm.sql(`
    -- เซลล์หนึ่งช่อง state: you = รอบทบาทนี้, waiting = รอคนอื่น, done = ผ่านแล้ว, failed = ไม่ผ่าน, none = ยังไม่มีข้อมูลที่บทบาทนี้เห็น
    CREATE FUNCTION p32.work_cell(p_state TEXT, p_since TIMESTAMPTZ DEFAULT NULL)
      RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog, pg_temp
    AS $cell$
      SELECT jsonb_build_object('state', p_state)
        || CASE WHEN p_state = 'you' AND p_since IS NOT NULL THEN jsonb_build_object('since', p_since) ELSE '{}'::JSONB END;
    $cell$;

    CREATE FUNCTION p32.course_manager_report_cell(p_actor UUID, p_project UUID, p_round SMALLINT)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $report$
      SELECT COALESCE((
        SELECT CASE WHEN review.project_id IS NULL THEN p32.work_cell('you', signed.approved_at) ELSE p32.work_cell('done') END
        FROM p32.signed_reports_for_course_manager(p_actor, p_project, p_round, NULL) AS signed
        LEFT JOIN p32.report_reviews AS review
          ON review.project_id = signed.project_id AND review.round_number = p_round
          AND review.version_number = signed.version_number AND review.review_stage = 'course_manager'
      ), p32.work_cell('none'));
    $report$;

    CREATE FUNCTION p32.course_manager_work_stages(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $stages$
      WITH continuation AS (
        SELECT CASE
            WHEN decision.request_id IS NULL THEN p32.work_cell('you', req.submitted_at)
            WHEN decision.outcome = 'approved' THEN p32.work_cell('done')
            WHEN decision.outcome = 'changes_requested' THEN p32.work_cell('waiting')
            ELSE p32.work_cell('failed') END AS cell
        FROM p32.continuation_requests AS req
        LEFT JOIN p32.continuation_decisions AS decision ON decision.request_id = req.request_id
        WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1
      ), exam_request AS (
        -- ฉบับล่าสุดที่ผู้ดูแลมองเห็น
        SELECT req.request_id, p32.exam_request_status(req.request_id) AS status,
          advisor.outcome AS advisor_outcome, advisor.reviewed_at AS certified_at,
          documents.recorded_at AS documents_at, eligibility.recorded_at AS eligible_at
        FROM p32.exam_requests AS req
        LEFT JOIN p32.exam_advisor_reviews AS advisor USING (request_id)
        LEFT JOIN p32.exam_document_reviews AS documents USING (request_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE req.project_id = p_project AND p32.exam_request_visible('course_manager', req.request_id)
        ORDER BY req.version_number DESC LIMIT 1
      ), exam AS (
        SELECT chosen.request_id, chosen.eligible_at, schedule.revision, schedule.exam_date,
          result.outcome, result.recorded_at AS result_at,
          EXISTS (SELECT 1 FROM p32.exam_result_delegations AS delegation
            WHERE delegation.request_id = chosen.request_id AND delegation.schedule_revision = schedule.revision) AS delegated
        FROM exam_request AS chosen
        LEFT JOIN LATERAL (
          SELECT revision, exam_date FROM p32.exam_schedule_revisions
          WHERE request_id = chosen.request_id ORDER BY revision DESC LIMIT 1
        ) AS schedule ON TRUE
        LEFT JOIN p32.exam_results AS result ON result.request_id = chosen.request_id
        WHERE chosen.status = 'eligible'
      ), correction AS (
        SELECT exam.*, COALESCE(latest.accepted, FALSE) AS accepted,
          EXISTS (SELECT 1 FROM p32.exam_result_announcements AS a WHERE a.request_id = exam.request_id) AS announced,
          EXISTS (SELECT 1 FROM p32.exam_correction_items AS item WHERE item.request_id = exam.request_id) AS listed
        FROM exam
        LEFT JOIN LATERAL (
          SELECT review.accepted FROM p32.exam_correction_versions AS v
          LEFT JOIN p32.exam_correction_reviews AS review ON review.request_id = v.request_id AND review.version = v.version
          WHERE v.request_id = exam.request_id ORDER BY v.version DESC LIMIT 1
        ) AS latest ON TRUE
      ), thesis AS (
        SELECT correction.request_id,
          correction.outcome = 'passed' OR (correction.outcome = 'passed_with_revisions' AND correction.accepted) AS open,
          EXISTS (SELECT 1 FROM p32.thesis_binding_decisions AS d
            WHERE d.request_id = correction.request_id AND d.outcome = 'approved') AS approved,
          (SELECT review.reviewed_at FROM p32.thesis_versions AS v
            JOIN p32.thesis_reviews AS review ON review.request_id = v.request_id AND review.version = v.version AND review.endorsed
            LEFT JOIN p32.thesis_binding_decisions AS d ON d.request_id = v.request_id AND d.version = v.version
            WHERE v.request_id = correction.request_id AND d.request_id IS NULL
              AND v.version = (SELECT max(version) FROM p32.thesis_versions WHERE request_id = correction.request_id)) AS endorsed_at
        FROM correction
      ), receipt AS (
        SELECT p32.thesis_receipt_status(thesis.request_id) AS status,
          (SELECT max(submitted_at) FROM p32.thesis_receipt_submissions AS s WHERE s.request_id = thesis.request_id) AS submitted_at
        FROM thesis
      )
      SELECT jsonb_build_object(
        'report1', p32.course_manager_report_cell(p_actor, p_project, 1::SMALLINT),
        'report2', p32.course_manager_report_cell(p_actor, p_project, 2::SMALLINT),
        'continuation', COALESCE((SELECT cell FROM continuation), p32.work_cell('none')),
        'report3', p32.course_manager_report_cell(p_actor, p_project, 3::SMALLINT),
        'examRequest', COALESCE((SELECT CASE
            WHEN status = 'advisor_certified' THEN p32.work_cell('you', certified_at)
            -- เอกสารครบแล้วรอผลสิทธิ์สอบ คำขอเดิมที่ยังไม่มีการรับรองต้องรอที่ปรึกษาก่อน
            WHEN status = 'documents_complete' AND advisor_outcome = 'certified' THEN p32.work_cell('you', documents_at)
            WHEN status = 'eligible' THEN p32.work_cell('done')
            WHEN status = 'ineligible' THEN p32.work_cell('failed')
            ELSE p32.work_cell('waiting') END FROM exam_request), p32.work_cell('none')),
        'exam', COALESCE((SELECT CASE
            WHEN outcome = 'failed' THEN p32.work_cell('failed')
            WHEN outcome IS NOT NULL THEN p32.work_cell('done')
            WHEN revision IS NULL THEN p32.work_cell('you', eligible_at)
            -- พ้นวันสอบแล้วและไม่ได้มอบหมายกรรมการบันทึกผล ผู้ดูแลเป็นผู้บันทึก
            WHEN NOT delegated AND exam_date < (clock_timestamp() AT TIME ZONE 'Asia/Bangkok')::DATE
              THEN p32.work_cell('you', exam_date::TIMESTAMP AT TIME ZONE 'Asia/Bangkok')
            ELSE p32.work_cell('waiting') END FROM exam), p32.work_cell('none')),
        'correction', COALESCE((SELECT CASE
            WHEN outcome = 'passed' OR (outcome = 'passed_with_revisions' AND accepted) THEN p32.work_cell('done')
            WHEN outcome = 'passed_with_revisions' AND (NOT announced OR (NOT listed AND NOT delegated))
              THEN p32.work_cell('you', result_at)
            WHEN outcome = 'passed_with_revisions' THEN p32.work_cell('waiting')
            ELSE p32.work_cell('none') END FROM correction), p32.work_cell('none')),
        'thesis', COALESCE((SELECT CASE
            WHEN NOT COALESCE(open, FALSE) THEN p32.work_cell('none')
            WHEN approved THEN p32.work_cell('done')
            WHEN endorsed_at IS NOT NULL THEN p32.work_cell('you', endorsed_at)
            ELSE p32.work_cell('waiting') END FROM thesis), p32.work_cell('none')),
        'receipt', COALESCE((SELECT CASE
            WHEN status = 'pending' THEN p32.work_cell('you', submitted_at)
            WHEN status = 'accepted' THEN p32.work_cell('done')
            WHEN status IN ('waiting', 'returned') THEN p32.work_cell('waiting')
            ELSE p32.work_cell('none') END FROM receipt), p32.work_cell('none'))
      );
    $stages$;

    -- คืนเฉพาะขั้นที่รอที่ปรึกษา ผู้เรียกตรวจการมอบหมายก่อนแล้ว
    CREATE FUNCTION p32.advisor_work_stages(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $stages$
      WITH tasks (stage, since) AS (
        SELECT CASE r.round WHEN 1 THEN 'report1' WHEN 2 THEN 'report2' ELSE 'report3' END, pending.submitted_at
        FROM generate_series(1, 3) AS r(round)
        JOIN LATERAL p32.pending_advisor_reports(p_actor, p_project, r.round::SMALLINT, NULL) AS pending ON TRUE
        UNION ALL
        SELECT 'continuation', req.submitted_at
        FROM p32.continuation_requests AS req
        WHERE req.project_id = p_project
          AND req.version_number = (SELECT max(version_number) FROM p32.continuation_requests WHERE project_id = p_project)
          AND NOT EXISTS (SELECT 1 FROM p32.continuation_decisions AS d WHERE d.request_id = req.request_id)
          AND NOT EXISTS (SELECT 1 FROM p32.continuation_assessments AS a WHERE a.request_id = req.request_id)
        UNION ALL
        SELECT 'examRequest', req.submitted_at
        FROM p32.exam_requests AS req
        WHERE req.project_id = p_project AND p32.exam_request_awaits_advisor(req.request_id)
        UNION ALL
        SELECT 'correction', v.submitted_at
        FROM p32.exam_requests AS req
        JOIN p32.exam_correction_versions AS v ON v.request_id = req.request_id
          AND v.version = (SELECT max(version) FROM p32.exam_correction_versions WHERE request_id = req.request_id)
        WHERE req.project_id = p_project AND p32.can_access_exam_corrections(p_actor, 'advisor', req.request_id)
          AND NOT EXISTS (SELECT 1 FROM p32.exam_correction_reviews AS r WHERE r.request_id = v.request_id AND r.version = v.version)
        UNION ALL
        SELECT 'thesis', v.submitted_at
        FROM p32.exam_requests AS req
        JOIN p32.thesis_versions AS v ON v.request_id = req.request_id
          AND v.version = (SELECT max(version) FROM p32.thesis_versions WHERE request_id = req.request_id)
        WHERE req.project_id = p_project AND p32.can_access_thesis(p_actor, 'advisor', req.request_id)
          AND NOT EXISTS (SELECT 1 FROM p32.thesis_reviews AS r WHERE r.request_id = v.request_id AND r.version = v.version)
      )
      SELECT COALESCE(jsonb_object_agg(stage, p32.work_cell('you', since)), '{}'::JSONB)
      FROM (SELECT stage, min(since) AS since FROM tasks GROUP BY stage) AS grouped;
    $stages$;

    -- หน้าละ 20 โครงงาน เรียงตาม project_id คืน 21 รายการเพื่อให้แอปรู้ว่ามีหน้าถัดไป
    CREATE FUNCTION p32.list_work_overview(p_actor UUID, p_role TEXT, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $overview$
      WITH scope AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, 'course_manager', NULL)
        WHERE p_role = 'course_manager'
        UNION ALL
        SELECT member.project_id FROM p32.project_participants AS member
        WHERE p_role = 'advisor' AND member.user_id = p_actor AND member.relationship = 'advisor'
          AND p32.is_current_advisor(p_actor, member.project_id)
          AND p32.advisor_work_stages(p_actor, member.project_id) <> '{}'::JSONB
      ), page AS (
        SELECT project_id FROM scope WHERE p_after IS NULL OR project_id > p_after ORDER BY project_id LIMIT 21
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'projectId', project.project_id, 'groupLabel', project.group_label, 'courseCode', offering.course_code,
          'academicYear', offering.academic_year, 'termCode', offering.term_code,
          'stages', CASE p_role
            WHEN 'course_manager' THEN p32.course_manager_work_stages(p_actor, project.project_id)
            ELSE p32.advisor_work_stages(p_actor, project.project_id) END
        ) ORDER BY project.project_id), '[]'::JSONB)
      FROM page
      JOIN p32.projects AS project ON project.project_id = page.project_id
      JOIN p32.course_offerings AS offering USING (course_offering_id);
    $overview$;

    REVOKE ALL ON FUNCTION p32.work_cell(TEXT, TIMESTAMPTZ), p32.course_manager_report_cell(UUID, UUID, SMALLINT),
      p32.course_manager_work_stages(UUID, UUID), p32.advisor_work_stages(UUID, UUID),
      p32.list_work_overview(UUID, TEXT, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_work_overview(UUID, TEXT, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.list_work_overview(UUID, TEXT, UUID), p32.advisor_work_stages(UUID, UUID),
      p32.course_manager_work_stages(UUID, UUID), p32.course_manager_report_cell(UUID, UUID, SMALLINT),
      p32.work_cell(TEXT, TIMESTAMPTZ);
  `)
}
