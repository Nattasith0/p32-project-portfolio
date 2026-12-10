// เจ้าของยืนยัน 3 ธันวาคม 2569: ต้องมีผลและ PDF ตรวจภายนอกของร่างเล่มฉบับนั้น
// ก่อนบันทึก "มีสิทธิ์สอบ" ไม่ใช้ผลของฉบับอื่นและไม่ตัดสินจากค่าร้อยละแทนอาจารย์
// เก็บฟังก์ชันเดิมไว้สำหรับ rollback โดยถอนสิทธิ์ runtime ป้องกันการข้ามกฎใหม่
const SIGNATURE = '(UUID, UUID, TEXT, TEXT, TEXT, BYTEA)'

export function up(pgm) {
  pgm.sql(`
    ALTER FUNCTION p32.record_exam_eligibility${SIGNATURE} RENAME TO record_exam_eligibility_before_similarity_requirement;
    REVOKE ALL ON FUNCTION p32.record_exam_eligibility_before_similarity_requirement${SIGNATURE} FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.record_exam_eligibility(
      p_actor UUID, p_request UUID, p_outcome TEXT, p_authority TEXT, p_note TEXT, p_pdf BYTEA
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $decision$
    DECLARE
      target_project UUID;
    BEGIN
      SELECT req.project_id INTO target_project
      FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request AND p32.exam_request_visible('course_manager', req.request_id);
      IF NOT FOUND THEN RETURN 'not_found'; END IF;

      -- ใช้ lock เดียวกับการรับรอง/ส่งฉบับใหม่/บันทึกผลตรวจภายนอก ไม่อ่านผลที่ยังไม่ commit
      PERFORM 1 FROM p32.projects WHERE project_id = target_project FOR UPDATE;

      -- เงื่อนไขขั้นเดิมยังตรวจโดยฟังก์ชันเดิม ผลไม่มีสิทธิ์สอบไม่ถูกบังคับให้แนบผลตรวจความซ้ำ
      IF p_outcome = 'eligible' AND EXISTS (
        SELECT 1 FROM p32.exam_document_reviews AS documents
        JOIN p32.exam_advisor_reviews AS advisor USING (request_id)
        WHERE documents.request_id = p_request AND documents.outcome = 'documents_complete'
          AND advisor.outcome = 'certified'
          -- ฉบับที่ลงผลแล้วให้ฟังก์ชันเดิมตอบ conflict เพราะบันทึกผลตรวจเพิ่มไม่ได้แล้ว
          AND NOT EXISTS (SELECT 1 FROM p32.exam_eligibility_decisions AS decided WHERE decided.request_id = p_request)
      ) AND NOT EXISTS (
        SELECT 1 FROM p32.exam_similarity_checks AS check_result
        JOIN p32.exam_requests AS req USING (request_id)
        WHERE req.request_id = p_request
          AND check_result.manuscript_sha256 = sha256(req.manuscript_pdf)
          AND substring(check_result.report_pdf FROM 1 FOR 5) = decode('255044462d', 'hex')
      ) THEN RETURN 'similarity_required'; END IF;

      RETURN p32.record_exam_eligibility_before_similarity_requirement(
        p_actor, p_request, p_outcome, p_authority, p_note, p_pdf);
    END;
    $decision$;

    REVOKE ALL ON FUNCTION p32.record_exam_eligibility${SIGNATURE} FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.record_exam_eligibility${SIGNATURE} TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.record_exam_eligibility${SIGNATURE};
    ALTER FUNCTION p32.record_exam_eligibility_before_similarity_requirement${SIGNATURE} RENAME TO record_exam_eligibility;
    GRANT EXECUTE ON FUNCTION p32.record_exam_eligibility${SIGNATURE} TO p32_app;
  `)
}
