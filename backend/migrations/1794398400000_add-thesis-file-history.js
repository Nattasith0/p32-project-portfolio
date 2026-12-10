// HIST-01/04 ประวัติเล่ม: เพิ่มผู้ส่งและขนาดไฟล์ในประวัติฉบับเล่ม
// ใช้ข้อมูลที่ตารางเดิมเก็บอยู่แล้ว ไม่เปลี่ยน schema ผลตรวจรายข้อ รุ่นเช็กลิสต์ การรับรอง ผลเข้าเล่ม หรือสิทธิ์
// ผู้ดูแลรายวิชายังเห็นเฉพาะฉบับที่ที่ปรึกษารับรองแล้วในรายวิชาและภาคเรียนที่ดูแล
// ฟังก์ชันฉบับก่อนหน้าอยู่ใน 1794344400000_create-thesis-binding-decisions.js ซึ่ง down ของไฟล์นี้คืนให้ตรงตามนั้น

function getFunction(withFileDetails) {
  const fileColumns = withFileDetails ? `,
            submitter.display_name AS "submittedByName", octet_length(v.pdf) AS "pdfBytes"` : ''
  const submitterJoin = withFileDetails ? `
          JOIN p32.users AS submitter ON submitter.user_id = v.submitted_by` : ''

  return `
    CREATE OR REPLACE FUNCTION p32.get_thesis(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'checklist', (SELECT jsonb_agg(jsonb_build_object('itemNumber', item_number, 'label', label)
          ORDER BY item_number) FROM p32.thesis_checklist_v1()),
        'versions', COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY version DESC) FROM (
          SELECT v.version, v.submitted_at AS "submittedAt",
            CASE WHEN review.endorsed THEN 'endorsed' WHEN review.endorsed = FALSE THEN 'changes_required' ELSE 'pending' END AS status,
            account.display_name AS reviewer, review.reviewed_at AS "reviewedAt",
            review.checklist_revision AS "checklistRevision", review.checks,
            CASE WHEN binding.version IS NOT NULL THEN jsonb_build_object(
              'outcome', binding.outcome, 'note', binding.note, 'decidedAt', binding.decided_at, 'decider', decider.display_name
            ) END AS "bindingDecision"${fileColumns}
          FROM p32.thesis_versions AS v${submitterJoin}
          LEFT JOIN p32.thesis_reviews AS review USING (request_id, version)
          LEFT JOIN p32.users AS account ON account.user_id = review.reviewed_by
          LEFT JOIN p32.thesis_binding_decisions AS binding USING (request_id, version)
          LEFT JOIN p32.users AS decider ON decider.user_id = binding.decided_by
          WHERE v.request_id = p_request AND (p_before IS NULL OR v.version < p_before) AND (p_role <> 'course_manager' OR review.endorsed)
          ORDER BY v.version DESC LIMIT 11
        ) AS page), '[]'::JSONB)
      )
      WHERE p32.can_access_thesis(p_actor, p_role, p_request) OR (p_role = 'course_manager'
        AND p32.can_manage_thesis(p_actor, p_request) AND EXISTS (
          SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND endorsed
        ));
    $get$;
  `
}

export function up(pgm) {
  pgm.sql(getFunction(true))
}

export function down(pgm) {
  pgm.sql(getFunction(false))
}
