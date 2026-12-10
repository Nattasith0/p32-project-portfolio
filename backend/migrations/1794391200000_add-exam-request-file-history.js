// HIST-01/04 คำขอสอบ: เพิ่มผู้ยื่นและขนาดไฟล์ในประวัติ และอ่านไฟล์พร้อมฉบับเพื่อตั้งชื่อดาวน์โหลด
// ใช้ข้อมูลที่ตารางเดิมเก็บอยู่แล้ว ไม่เปลี่ยน schema และไม่สร้างผลพิจารณาหรือไฟล์ขึ้นเอง
// ฟังก์ชันประวัติฉบับก่อนหน้าอยู่ใน 1794333600000_create-exam-results.js ซึ่ง down ของไฟล์นี้คืนให้ตรงตามนั้น
// สิทธิ์ยังผ่าน p32.continuation_projects ซึ่งตรวจบทบาท บัญชีใช้งานได้ ยืนยันอีเมล และสมาชิก/การมอบหมายรายวิชาปัจจุบัน

function listFunction(withFileDetails) {
  const fileColumns = withFileDetails ? `,
          submitter.display_name AS "submittedByName",
          jsonb_build_object(
            'form', octet_length(req.form_pdf),
            'manuscript', octet_length(req.manuscript_pdf),
            'supporting', octet_length(req.supporting_pdf),
            'evidence', octet_length(eligibility.evidence_pdf)
          ) AS "fileBytes"` : ''
  const submitterJoin = withFileDetails ? `
        JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by` : ''

  return `
    CREATE OR REPLACE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(eligibility.outcome, review.outcome, 'submitted') AS status,
          CASE WHEN review.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', review.outcome, 'note', review.note, 'recordedAt', review.recorded_at
          ) END AS "documentReview",
          CASE WHEN eligibility.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', eligibility.outcome, 'note', eligibility.note, 'authority', eligibility.authority,
            'recordedAt', eligibility.recorded_at
          ) END AS "eligibility",
          p32.exam_schedule_summary(req.request_id, p_role = 'course_manager') AS schedule,
          p32.exam_result_summary(req.request_id) AS "examResult",
          CASE WHEN p_role = 'course_manager' THEN p32.exam_result_recorder(req.request_id) END AS "resultRecorder"${fileColumns}
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)${submitterJoin}
        LEFT JOIN p32.exam_document_reviews AS review USING (request_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE p_after IS NULL OR (req.submitted_at, req.version_number, req.request_id) < (
          SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
          FROM p32.exam_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after
        )
        ORDER BY req.submitted_at DESC, req.version_number DESC, req.request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "submittedAt" DESC, "versionNumber" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;
  `
}

export function up(pgm) {
  pgm.sql(`
    ${listFunction(true)}

    -- คืนแถวเดียวเมื่อผู้ขอมีสิทธิ์และไฟล์ชนิดนั้นมีอยู่ ไม่คืนแถวเมื่อไม่มีสิทธิ์ ไม่มีคำขอ ชนิดผิด หรือยังไม่มีผลพิจารณาสิทธิ์สอบ
    -- เอกสารประเมินผลสอบไม่อยู่ในฟังก์ชันนี้ และยังเปิดตามสิทธิ์เดิมของ p32.get_exam_assessment_pdf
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
            WHEN 'evidence' THEN eligibility.evidence_pdf
          END AS pdf
        FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE req.request_id = p_request AND p_kind IN ('form', 'manuscript', 'supporting', 'evidence')
      ) AS file
      WHERE file.pdf IS NOT NULL;
    $file$;

    REVOKE ALL ON FUNCTION p32.get_exam_request_file(UUID, TEXT, UUID, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_exam_request_file(UUID, TEXT, UUID, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.get_exam_request_file(UUID, TEXT, UUID, TEXT);
    ${listFunction(false)}
  `)
}
