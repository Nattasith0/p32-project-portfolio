// FR-17.01 ส่วนที่เหลือ: ที่ปรึกษาเห็นสถานะล่าสุดของทุกกลุ่มที่ดูแล และทั้งสองบทบาทเห็นกำหนดส่งที่บันทึกไว้
// อ่านอย่างเดียว ช่องของที่ปรึกษาจำกัดตามข้อมูลที่หน้าเดิมของที่ปรึกษาเปิดได้ จึงไม่มีช่องจัดสอบและรับเล่ม
// ถ้าแก้กติกาของโมดูลใด ต้องทวนฟังก์ชันของไฟล์นี้ร่วมกับ 1794445200000

export function up(pgm) {
  pgm.sql(`
    -- เรียกหลังตรวจแล้วว่าเป็นที่ปรึกษาปัจจุบันของโครงงาน ช่อง you มาจากกติกาคิวเดิมและทับค่าฐาน
    CREATE FUNCTION p32.advisor_status_stages(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $stages$
      WITH reports AS (
        SELECT 'report' || r.round AS stage, CASE latest.decision
            WHEN 'approved' THEN 'done'
            ELSE CASE WHEN latest.version_number IS NULL THEN 'none' ELSE 'waiting' END END AS state
        FROM generate_series(1, 3) AS r(round)
        LEFT JOIN LATERAL (
          SELECT v.version_number, review.decision FROM p32.report_versions AS v
          LEFT JOIN p32.report_reviews AS review ON review.project_id = v.project_id AND review.round_number = v.round_number
            AND review.version_number = v.version_number AND review.review_stage = 'advisor'
          WHERE v.project_id = p_project AND v.round_number = r.round
          ORDER BY v.version_number DESC LIMIT 1
        ) AS latest ON TRUE
      ), continuation AS (
        SELECT CASE decision.outcome
            WHEN 'approved' THEN 'done' WHEN 'withdrawal_recommended' THEN 'failed' ELSE 'waiting' END AS state
        FROM p32.continuation_requests AS req
        LEFT JOIN p32.continuation_decisions AS decision ON decision.request_id = req.request_id
        WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1
      ), exam_request AS (
        -- หน้าคำขอสอบของที่ปรึกษาแสดงสถานะเดียวกันนี้ โดยไม่มีรายละเอียดผลสิทธิ์สอบ
        SELECT req.request_id, CASE p32.exam_request_status(req.request_id)
            WHEN 'eligible' THEN 'done' WHEN 'ineligible' THEN 'failed' ELSE 'waiting' END AS state
        FROM p32.exam_requests AS req
        WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1
      ), after_exam AS (
        SELECT chosen.request_id,
          p32.can_access_exam_corrections(p_actor, 'advisor', chosen.request_id) AS revising,
          p32.can_access_thesis(p_actor, 'advisor', chosen.request_id) AS thesis_open
        FROM exam_request AS chosen
      ), correction AS (
        SELECT CASE
            WHEN revising THEN CASE WHEN COALESCE((
              SELECT review.accepted FROM p32.exam_correction_versions AS v
              LEFT JOIN p32.exam_correction_reviews AS review ON review.request_id = v.request_id AND review.version = v.version
              WHERE v.request_id = after_exam.request_id ORDER BY v.version DESC LIMIT 1
            ), FALSE) THEN 'done' ELSE 'waiting' END
            -- ตรวจเล่มได้โดยไม่มีฉบับแก้ คือสอบผ่านแบบไม่ต้องแก้ไข
            WHEN thesis_open THEN 'done'
            ELSE 'none' END AS state
        FROM after_exam
      ), thesis AS (
        SELECT CASE
            WHEN NOT thesis_open THEN 'none'
            WHEN EXISTS (SELECT 1 FROM p32.thesis_binding_decisions AS d
              WHERE d.request_id = after_exam.request_id AND d.outcome = 'approved') THEN 'done'
            ELSE 'waiting' END AS state
        FROM after_exam
      ), base (stage, state) AS (
        SELECT stage, state FROM reports
        UNION ALL SELECT 'continuation', COALESCE((SELECT state FROM continuation), 'none')
        UNION ALL SELECT 'examRequest', COALESCE((SELECT state FROM exam_request), 'none')
        UNION ALL SELECT 'correction', COALESCE((SELECT state FROM correction), 'none')
        UNION ALL SELECT 'thesis', COALESCE((SELECT state FROM thesis), 'none')
      )
      SELECT (SELECT jsonb_object_agg(stage, p32.work_cell(state)) FROM base)
        || p32.advisor_work_stages(p_actor, p_project);
    $stages$;

    -- เติม dueOn ให้ช่องที่บทบาทนั้นมีอยู่แล้ว: วันส่งรายงานตามปฏิทินรายวิชา และกำหนดแก้ 14 วันจากวันประกาศผลล่าสุด
    CREATE FUNCTION p32.with_work_due(p_stages JSONB, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $due$
      WITH due (stage, due_on) AS (
        SELECT 'report' || event.report_round_number, event.starts_on
        FROM p32.projects AS project
        JOIN p32.course_schedule_events AS event ON event.course_offering_id = project.course_offering_id
        WHERE project.project_id = p_project AND event.report_round_number BETWEEN 1 AND 3 AND NOT event.cancelled
        UNION ALL
        -- เฉพาะคำขอสอบฉบับล่าสุด ประกาศผลของฉบับเก่าไม่นับ
        (SELECT 'correction', announcement.announced_on + 14
        FROM (SELECT request_id FROM p32.exam_requests WHERE project_id = p_project
          ORDER BY version_number DESC LIMIT 1) AS req
        JOIN p32.exam_result_announcements AS announcement USING (request_id)
        ORDER BY announcement.sequence DESC LIMIT 1)
      )
      SELECT jsonb_object_agg(cell.key, cell.value
          || CASE WHEN due.due_on IS NULL THEN '{}'::JSONB ELSE jsonb_build_object('dueOn', due.due_on) END)
      FROM jsonb_each(p_stages) AS cell
      LEFT JOIN due ON due.stage = cell.key;
    $due$;

    ALTER FUNCTION p32.list_work_overview(UUID, TEXT, UUID) RENAME TO list_work_overview_before_status;
    REVOKE ALL ON FUNCTION p32.list_work_overview_before_status(UUID, TEXT, UUID) FROM p32_app;

    -- เหมือนเดิม ยกเว้นที่ปรึกษาได้ทุกกลุ่มที่ดูแล ไม่ใช่เฉพาะกลุ่มที่มีงานรอ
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
      ), page AS (
        SELECT project_id FROM scope WHERE p_after IS NULL OR project_id > p_after ORDER BY project_id LIMIT 21
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'projectId', project.project_id, 'groupLabel', project.group_label, 'courseCode', offering.course_code,
          'academicYear', offering.academic_year, 'termCode', offering.term_code,
          'stages', p32.with_work_due(CASE p_role
            WHEN 'course_manager' THEN p32.course_manager_work_stages(p_actor, project.project_id)
            ELSE p32.advisor_status_stages(p_actor, project.project_id) END, project.project_id)
        ) ORDER BY project.project_id), '[]'::JSONB)
      FROM page
      JOIN p32.projects AS project ON project.project_id = page.project_id
      JOIN p32.course_offerings AS offering USING (course_offering_id);
    $overview$;

    REVOKE ALL ON FUNCTION p32.advisor_status_stages(UUID, UUID), p32.with_work_due(JSONB, UUID),
      p32.list_work_overview(UUID, TEXT, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_work_overview(UUID, TEXT, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.list_work_overview(UUID, TEXT, UUID);
    ALTER FUNCTION p32.list_work_overview_before_status(UUID, TEXT, UUID) RENAME TO list_work_overview;
    GRANT EXECUTE ON FUNCTION p32.list_work_overview(UUID, TEXT, UUID) TO p32_app;
    DROP FUNCTION p32.advisor_status_stages(UUID, UUID), p32.with_work_due(JSONB, UUID);
  `)
}
