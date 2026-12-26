// ประกาศความเป็นส่วนตัวฉบับร่าง 0.4: อีเมลแจ้งเตือนบอกประเภทงานแล้ว ข้อความเดิมที่ว่า "บอกเพียงว่ามีรายการใหม่" จึงไม่ตรง
export function up(pgm) {
  pgm.sql(`
    INSERT INTO p32.privacy_notices (version, content)
    SELECT '0.4', replace(content::text, 'ข้อความบอกเพียงว่ามีรายการใหม่พร้อมลิงก์เข้าระบบ',
      'ข้อความบอกประเภทงานและสิ่งที่ต้องทำพร้อมลิงก์เข้าระบบ ไม่มีชื่อบุคคล ชื่อโครงงาน ผลการพิจารณา หรือความเห็น')::jsonb
      || jsonb_build_object('label', 'ฉบับร่าง 0.4 · รอรับรอง')
    FROM p32.privacy_notices WHERE version = '0.3';
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.privacy_acknowledgements, p32.consent_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.consent_events WHERE version = '0.4')
        OR EXISTS (SELECT 1 FROM p32.privacy_acknowledgements WHERE version = '0.4') THEN
        RAISE EXCEPTION 'Records that refer to privacy notice 0.4 exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DELETE FROM p32.privacy_notices WHERE version = '0.4';
  `)
}
