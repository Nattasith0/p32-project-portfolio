// HIST-04: เพิ่มผู้ส่ง ผู้ตรวจขั้นที่ปรึกษา และเวลาตรวจของแต่ละฉบับในประวัติรายงานของนักศึกษา
// ใช้ค่าที่ report_versions และ report_reviews เก็บกับฉบับนั้น ไม่เปลี่ยนตาราง กฎตรวจ หรือเงื่อนไขสมาชิก
// ผลตรวจขั้นผู้ดูแลรายวิชายังไม่เปิดให้นักศึกษาตามเดิม
// ฟังก์ชันฉบับก่อนหน้าอยู่ใน 1794384000000_add-student-report-version-files.js ซึ่ง down ของไฟล์นี้คืนให้ตรงตามนั้น

function historyFunction(withActors) {
  const actorColumns = withActors ? `,
              submitter.display_name AS "submittedByName",
              CASE WHEN review.reviewed_at IS NULL THEN NULL ELSE jsonb_build_object(
                'reviewedByName', reviewer.display_name, 'reviewedAt', review.reviewed_at
              ) END AS "advisorReview"` : ''
  const actorJoin = withActors ? `
            LEFT JOIN p32.users AS submitter ON submitter.user_id = version.submitted_by
            LEFT JOIN p32.users AS reviewer ON reviewer.user_id = review.reviewed_by` : ''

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
              ) END AS progress,
              octet_length(version.document_pdf) AS "pdfBytes",
              evidence.evidence_id IS NOT NULL AS "hasSignedPdf",
              octet_length(evidence.signed_pdf) AS "signedPdfBytes"${actorColumns}
            FROM p32.report_versions AS version
            LEFT JOIN p32.report_reviews AS review
              ON review.project_id = version.project_id AND review.round_number = version.round_number
              AND review.version_number = version.version_number AND review.review_stage = 'advisor'
            LEFT JOIN p32.report_approval_documents AS evidence
              ON review.decision = 'approved' AND evidence.project_id = review.project_id
              AND evidence.round_number = review.round_number AND evidence.version_number = review.version_number${actorJoin}
            WHERE version.project_id = p_project AND version.round_number = p_round
              AND (p_before IS NULL OR version.version_number < p_before)
            ORDER BY version.version_number DESC LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = member.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id
      LEFT JOIN p32.course_schedule_events AS deadline
        ON deadline.course_offering_id = project.course_offering_id AND deadline.report_round_number = p_round
        AND NOT deadline.cancelled
      WHERE p_round BETWEEN 1 AND 3 AND member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL;
    $history$;
  `
}

export function up(pgm) {
  pgm.sql(historyFunction(true))
}

export function down(pgm) {
  pgm.sql(historyFunction(false))
}
