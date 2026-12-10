// HIST-03: ให้สมาชิกนักศึกษาปัจจุบันเปิดต้นฉบับและฉบับรับรองของทุกรุ่นในรอบ 1–3
// ใช้เงื่อนไขสมาชิกเดียวกับ p32.list_student_report_round_history และไม่แตะคิวตรวจของที่ปรึกษา

// เงื่อนไขผู้อ่าน: เป็นสมาชิกนักศึกษาปัจจุบันของโครงงาน มีบทบาท student บัญชีใช้งานได้และยืนยันอีเมลแล้ว
const STUDENT_MEMBER = `
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id`

const STUDENT_MEMBER_FILTER = `p_round BETWEEN 1 AND 3 AND member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL`

function historyFunction(withFiles) {
  const fileColumns = withFiles ? `,
              octet_length(version.document_pdf) AS "pdfBytes",
              evidence.evidence_id IS NOT NULL AS "hasSignedPdf",
              octet_length(evidence.signed_pdf) AS "signedPdfBytes"` : ''
  const fileJoin = withFiles ? `
            LEFT JOIN p32.report_approval_documents AS evidence
              ON review.decision = 'approved' AND evidence.project_id = review.project_id
              AND evidence.round_number = review.round_number AND evidence.version_number = review.version_number` : ''

  return `
    CREATE OR REPLACE FUNCTION p32.list_student_report_round_history(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_before INTEGER
    )
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $history$
      SELECT jsonb_build_object(
        'dueOn', deadline.starts_on,
        'versions', COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item."versionNumber" DESC)
          FROM (
            SELECT version.version_number AS "versionNumber", version.submitted_at AS "submittedAt",
              CASE review.decision
                WHEN 'changes_requested' THEN 'changes_requested'
                WHEN 'approved' THEN 'advisor_approved'
                ELSE 'awaiting_advisor'
              END AS status,
              review.feedback AS "advisorFeedback",
              CASE WHEN version.progress_summary IS NULL THEN NULL ELSE jsonb_build_object(
                'progressSummary', version.progress_summary, 'nextSteps', version.next_steps
              ) END AS progress${fileColumns}
            FROM p32.report_versions AS version
            LEFT JOIN p32.report_reviews AS review
              ON review.project_id = version.project_id AND review.round_number = version.round_number
              AND review.version_number = version.version_number AND review.review_stage = 'advisor'${fileJoin}
            WHERE version.project_id = p_project AND version.round_number = p_round
              AND (p_before IS NULL OR version.version_number < p_before)
            ORDER BY version.version_number DESC LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )${STUDENT_MEMBER}
      LEFT JOIN p32.course_schedule_events AS deadline
        ON deadline.course_offering_id = project.course_offering_id AND deadline.report_round_number = p_round
        AND NOT deadline.cancelled
      WHERE ${STUDENT_MEMBER_FILTER};
    $history$;
  `
}

export function up(pgm) {
  pgm.sql(`
    ${historyFunction(true)}

    -- คืน NULL เมื่อไม่ใช่สมาชิกที่มีสิทธิ์ ไม่มีรุ่นนั้น ชนิดไฟล์ไม่รองรับ หรือรุ่นนั้นไม่มีฉบับรับรอง
    -- ไม่จำกัดรุ่นล่าสุดหรือช่วงรับ เพื่อให้เปิดฉบับเก่าและรอบที่ปิดแล้วได้
    CREATE FUNCTION p32.get_student_report_pdf(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER, p_kind TEXT
    )
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $download$
      SELECT CASE p_kind WHEN 'original' THEN version.document_pdf WHEN 'signed' THEN evidence.signed_pdf END${STUDENT_MEMBER}
      JOIN p32.report_versions AS version
        ON version.project_id = member.project_id AND version.round_number = p_round
        AND version.version_number = p_version
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = version.project_id AND review.round_number = version.round_number
        AND review.version_number = version.version_number AND review.review_stage = 'advisor'
        AND review.decision = 'approved'
      LEFT JOIN p32.report_approval_documents AS evidence
        ON evidence.project_id = review.project_id AND evidence.round_number = review.round_number
        AND evidence.version_number = review.version_number
      WHERE ${STUDENT_MEMBER_FILTER} AND p_kind IN ('original', 'signed');
    $download$;

    REVOKE ALL ON FUNCTION p32.get_student_report_pdf(UUID, UUID, SMALLINT, INTEGER, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_student_report_pdf(UUID, UUID, SMALLINT, INTEGER, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.get_student_report_pdf(UUID, UUID, SMALLINT, INTEGER, TEXT);
    ${historyFunction(false)}
  `)
}
