// HIST-01/04 คำขอทำโครงงานต่อ: เพิ่มข้อมูลผู้ส่งและขนาดไฟล์ในประวัติ และอ่านไฟล์พร้อมฉบับเพื่อตั้งชื่อดาวน์โหลด
// ใช้ข้อมูลที่ตารางเดิมเก็บอยู่แล้ว ไม่เปลี่ยน schema และไม่สร้างประวัติย้อนหลังขึ้นเอง
// สิทธิ์ยังผ่าน p32.continuation_projects ซึ่งตรวจบทบาท บัญชีใช้งานได้ ยืนยันอีเมล และสมาชิก/การมอบหมายปัจจุบัน

function listFunction(withFileDetails) {
  const fileColumns = withFileDetails ? `,
          submitter.display_name AS "submittedByName",
          octet_length(req.form_pdf) AS "formPdfBytes",
          decision.evidence_pdf IS NOT NULL AS "hasEvidencePdf",
          octet_length(decision.evidence_pdf) AS "evidencePdfBytes"` : ''
  const submitterJoin = withFileDetails ? `
        JOIN p32.users AS submitter ON submitter.user_id = req.submitted_by` : ''

  return `
    CREATE OR REPLACE FUNCTION p32.list_continuation_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(decision.outcome, 'submitted') AS status, decision.note,
          decision.recorded_at AS "recordedAt"${fileColumns}
        FROM allowed_projects AS allowed
        JOIN p32.continuation_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)${submitterJoin}
        LEFT JOIN p32.continuation_decisions AS decision USING (request_id)
        WHERE p_after IS NULL OR EXISTS (
          SELECT 1
          FROM p32.continuation_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after AND CASE WHEN p_project IS NOT NULL
            THEN req.version_number < cursor.version_number
            ELSE (req.submitted_at, req.request_id) < (cursor.submitted_at, cursor.request_id)
          END
        )
        ORDER BY CASE WHEN p_project IS NOT NULL THEN req.version_number END DESC,
          req.submitted_at DESC, req.request_id DESC
        LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY
          CASE WHEN p_project IS NOT NULL THEN "versionNumber" END DESC, "submittedAt" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;
  `
}

export function up(pgm) {
  pgm.sql(`
    ${listFunction(true)}

    -- คืนแถวเดียวเมื่อผู้ขอมีสิทธิ์และไฟล์ชนิดนั้นมีอยู่ ไม่คืนแถวเมื่อไม่มีสิทธิ์ ไม่มีคำขอ ชนิดผิด หรือยังไม่มีหลักฐานผล
    CREATE FUNCTION p32.get_continuation_file(p_actor UUID, p_role TEXT, p_request UUID, p_kind TEXT)
      RETURNS TABLE (project_id UUID, version_number INTEGER, pdf BYTEA)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT req.project_id, req.version_number,
        CASE p_kind WHEN 'form' THEN req.form_pdf WHEN 'evidence' THEN decision.evidence_pdf END
      FROM p32.continuation_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
      LEFT JOIN p32.continuation_decisions AS decision USING (request_id)
      WHERE req.request_id = p_request AND p_kind IN ('form', 'evidence')
        AND CASE p_kind WHEN 'form' THEN req.form_pdf WHEN 'evidence' THEN decision.evidence_pdf END IS NOT NULL;
    $file$;

    REVOKE ALL ON FUNCTION p32.get_continuation_file(UUID, TEXT, UUID, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_continuation_file(UUID, TEXT, UUID, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.get_continuation_file(UUID, TEXT, UUID, TEXT);
    ${listFunction(false)}
  `)
}
