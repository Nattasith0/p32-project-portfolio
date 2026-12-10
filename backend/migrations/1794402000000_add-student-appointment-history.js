// HIST-01/04/05 หลักฐานแต่งตั้งกรรมการ: สมาชิกปัจจุบันเปิดฉบับเก่าของกลุ่มตนเองได้ (เจ้าของยืนยัน 2 ธันวาคม 2569)
// เปลี่ยนเฉพาะบทบาท student ส่วนผู้ดูแลรายวิชา กรรมการ และที่ปรึกษายังเปิดได้เฉพาะกำหนดฉบับล่าสุดตามเดิม
// ใช้ฉบับ เวลาบันทึก และ PDF ที่ตารางเดิมเก็บอยู่แล้ว ไม่เปลี่ยน schema กำหนดสอบ ผลสอบ หรือการมอบหมาย
// สิทธิ์ยังผ่าน p32.can_read_exam_schedule ซึ่งสำหรับ student ตรวจบทบาท บัญชีใช้งานได้ ยืนยันอีเมล และสมาชิกปัจจุบัน
// ฟังก์ชันอ่านไฟล์ฉบับก่อนหน้าอยู่ใน 1794330000000_create-exam-schedules.js ซึ่ง down ของไฟล์นี้คืนให้ตรงตามนั้น

function appointmentPdfFunction(revisionRule) {
  return `
    CREATE OR REPLACE FUNCTION p32.get_exam_appointment_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_revision INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT schedule.appointment_pdf FROM p32.exam_schedule_revisions AS schedule
      WHERE schedule.request_id = p_request AND schedule.revision = p_revision
        AND ${revisionRule}
        AND p32.can_read_exam_schedule(p_actor, p_role, p_request, p_revision);
    $pdf$;
  `
}

const latestRevision = 'schedule.revision = (SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request)'

export function up(pgm) {
  pgm.sql(appointmentPdfFunction(`(p_role = 'student' OR ${latestRevision})`))
  // รายการฉบับสำหรับนักศึกษาเท่านั้น คืนเฉพาะ metadata ไม่มี BYTEA คืน NULL เมื่อผู้เรียกไม่ใช่สมาชิกที่ใช้งานได้
  pgm.sql(`
    CREATE FUNCTION p32.list_exam_appointment_history(p_actor UUID, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $history$
      SELECT jsonb_build_object(
        'currentRevision', (SELECT max(revision) FROM p32.exam_schedule_revisions WHERE request_id = p_request),
        'revisions', COALESCE((
          SELECT jsonb_agg(to_jsonb(page) ORDER BY page.revision DESC)
          FROM (
            SELECT revision, recorded_at AS "recordedAt", octet_length(appointment_pdf) AS "pdfBytes"
            FROM p32.exam_schedule_revisions
            WHERE request_id = p_request AND (p_before IS NULL OR revision < p_before)
            ORDER BY revision DESC LIMIT 21
          ) AS page
        ), '[]'::JSONB)
      )
      WHERE p32.can_read_exam_schedule(p_actor, 'student', p_request, NULL);
    $history$;

    REVOKE ALL ON FUNCTION p32.list_exam_appointment_history(UUID, UUID, INTEGER) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_exam_appointment_history(UUID, UUID, INTEGER) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.list_exam_appointment_history(UUID, UUID, INTEGER);')
  pgm.sql(appointmentPdfFunction(latestRevision))
}
