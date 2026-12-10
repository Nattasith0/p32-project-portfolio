// HIST-01/04 การแก้หลังสอบ: เพิ่มผู้ส่งและขนาดไฟล์ในประวัติฉบับแก้ไข
// ใช้ข้อมูลที่ตารางเดิมเก็บอยู่แล้ว ไม่เปลี่ยน schema กฎส่ง/ตรวจ หรือสิทธิ์ ซึ่งยังผ่าน p32.can_access_exam_corrections
// ฟังก์ชันฉบับก่อนหน้าอยู่ใน 1794337200000_create-exam-corrections.js ซึ่ง down ของไฟล์นี้คืนให้ตรงตามนั้น

function getFunction(withFileDetails) {
  const fileColumns = withFileDetails ? `,
              submitter.display_name AS "submittedByName", octet_length(v.pdf) AS "pdfBytes"` : ''
  const submitterJoin = withFileDetails ? `
            JOIN p32.users AS submitter ON submitter.user_id = v.submitted_by` : ''

  return `
    CREATE OR REPLACE FUNCTION p32.get_exam_corrections(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'canSetItems', p_role = 'course_manager' OR (p_role = 'examiner' AND EXISTS (
          SELECT 1 FROM p32.exam_result_delegations AS delegation
          WHERE delegation.request_id = result.request_id AND delegation.schedule_revision = result.schedule_revision
            AND delegation.user_id = p_actor
        )),
        'items', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('itemNumber', item.item_number, 'instruction', item.instruction)
            ORDER BY item.item_number)
          FROM p32.exam_correction_items AS item WHERE item.request_id = result.request_id
        ), '[]'::JSONB),
        'versions', COALESCE((
          SELECT jsonb_agg(to_jsonb(page) ORDER BY version DESC) FROM (
            SELECT v.version, v.note, v.submitted_at AS "submittedAt",
              CASE WHEN review.accepted THEN 'accepted' WHEN review.accepted = FALSE THEN 'changes_required'
                ELSE 'pending' END AS status,
              review.reviewed_at AS "reviewedAt", account.display_name AS reviewer,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('itemNumber', checked.item_number, 'outcome', checked.outcome, 'note', checked.note)
                  ORDER BY checked.item_number)
                FROM p32.exam_correction_review_items AS checked
                WHERE checked.request_id = v.request_id AND checked.version = v.version
              ), '[]'::JSONB) AS checks${fileColumns}
            FROM p32.exam_correction_versions AS v${submitterJoin}
            LEFT JOIN p32.exam_correction_reviews AS review USING (request_id, version)
            LEFT JOIN p32.users AS account ON account.user_id = review.reviewed_by
            WHERE v.request_id = result.request_id AND (p_before IS NULL OR v.version < p_before)
            ORDER BY v.version DESC LIMIT 11
          ) AS page
        ), '[]'::JSONB)
      )
      FROM p32.exam_results AS result
      WHERE result.request_id = p_request AND p32.can_access_exam_corrections(p_actor, p_role, p_request);
    $get$;
  `
}

export function up(pgm) {
  pgm.sql(getFunction(true))
}

export function down(pgm) {
  pgm.sql(getFunction(false))
}
