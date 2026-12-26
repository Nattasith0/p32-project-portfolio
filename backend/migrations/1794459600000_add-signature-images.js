// CFR-07.01, 07.02 และ 07.09: รูปลายเซ็นของอาจารย์ที่ปรึกษา เก็บได้เมื่อเจ้าของยินยอม และเปิดได้เฉพาะเจ้าของ
// ประกาศฉบับร่าง 0.2 เพิ่มเรื่องรูปลายเซ็น ทุกบัญชีจึงต้องรับทราบใหม่ ความยินยอมเดิมยังมีผล
// การถอนความยินยอมลบแถวรูปทันที สำเนาเอกสารที่ลงลายเซ็นแล้วอยู่คนละตาราง (ทำในส่วนถัดไป)

const list = (values) => values.map((value) => `'${value}'`).join(', ')
const OLD_PURPOSES = ['avatar', 'portfolio_share']
const PURPOSES = [...OLD_PURPOSES, 'signature']

// ฟังก์ชันเดิมจาก 1794456000000 ต่างกันเฉพาะรายการเรื่องที่ขอความยินยอมและส่วนของลายเซ็น
const privacyFunctions = (purposes, { grantCheck = '', withdraw = '' } = {}) => `
    CREATE OR REPLACE FUNCTION p32.get_my_privacy(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object(
        'noticeVersion', n.version,
        'acknowledgedAt', (SELECT a.acknowledged_at FROM p32.privacy_acknowledgements AS a
          WHERE a.user_id = u.user_id AND a.version = n.version),
        'consents', (SELECT jsonb_object_agg(purpose.code, jsonb_build_object(
            'granted', COALESCE(latest.granted, FALSE),
            'at', CASE WHEN latest.granted THEN latest.occurred_at END))
          FROM unnest(ARRAY[${list(purposes)}]) AS purpose(code)
          LEFT JOIN LATERAL (
            SELECT e.granted, e.occurred_at FROM p32.consent_events AS e
            WHERE e.user_id = u.user_id AND e.purpose = purpose.code ORDER BY e.event_id DESC LIMIT 1
          ) AS latest ON TRUE)
      )
      FROM p32.users AS u
      CROSS JOIN LATERAL (SELECT version FROM p32.privacy_notices ORDER BY published_at DESC, version DESC LIMIT 1) AS n
      WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL;
    $read$;

    CREATE OR REPLACE FUNCTION p32.set_my_consent(p_actor UUID, p_purpose TEXT, p_granted BOOLEAN, p_version TEXT, p_request UUID)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $consent$
    BEGIN
      IF p32.get_my_privacy(p_actor) IS NULL THEN RETURN 'not_found'; END IF;
      IF p_purpose IS NULL OR p_purpose NOT IN (${list(purposes)}) OR p_granted IS NULL THEN RETURN 'invalid'; END IF;
      IF p_version IS DISTINCT FROM (p32.current_privacy_notice() ->> 'version') THEN RETURN 'outdated'; END IF;
      PERFORM p32.lock_consent(p_actor);${grantCheck}
      IF p32.has_consent(p_actor, p_purpose) IS DISTINCT FROM p_granted THEN
        INSERT INTO p32.consent_events (user_id, purpose, granted, version, request_id)
        VALUES (p_actor, p_purpose, p_granted, p_version, p_request);
      END IF;
      IF NOT p_granted AND p_purpose = 'avatar' THEN
        UPDATE p32.user_profiles
        SET avatar_webp = NULL, avatar_version = avatar_version + 1, revision = revision + 1, updated_at = clock_timestamp()
        WHERE user_id = p_actor AND avatar_webp IS NOT NULL;
      END IF;
      IF NOT p_granted AND p_purpose = 'portfolio_share' THEN
        UPDATE p32.portfolio_attachments SET share_file = FALSE WHERE owner_id = p_actor AND share_file;
        UPDATE p32.portfolio_drafts SET share_work = FALSE, revision = revision + 1, updated_at = clock_timestamp()
        WHERE owner_id = p_actor AND share_work;
      END IF;${withdraw}
      RETURN 'saved';
    END;
    $consent$;
`

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.signature_images (
      user_id UUID PRIMARY KEY REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      image BYTEA NOT NULL CHECK (
        octet_length(image) BETWEEN 45 AND 1048576
        AND substring(image FROM 1 FOR 8) = decode('89504e470d0a1a0a', 'hex')
      ),
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    REVOKE ALL ON TABLE p32.signature_images FROM PUBLIC, p32_app;

    ALTER TABLE p32.consent_events DROP CONSTRAINT consent_events_purpose_check;
    ALTER TABLE p32.consent_events ADD CONSTRAINT consent_events_purpose_check CHECK (purpose IN (${list(PURPOSES)}));

    INSERT INTO p32.privacy_notices (version, content)
    SELECT '0.2', jsonb_set(content, '{sections}', (
        SELECT jsonb_agg(jsonb_set(part, '{body}', to_jsonb(CASE number
          WHEN 2 THEN replace(part ->> 'body', 'รูปโปรไฟล์และการแชร์ Portfolio ไม่บังคับ', 'รูปโปรไฟล์ การแชร์ Portfolio และรูปลายเซ็นของอาจารย์ที่ปรึกษาไม่บังคับ')
          WHEN 3 THEN replace(part ->> 'body', 'ผลงาน และบันทึกการเข้าสู่ระบบ', 'ผลงาน รูปลายเซ็นของอาจารย์ที่ปรึกษาที่ยินยอม และบันทึกการเข้าสู่ระบบ')
          WHEN 4 THEN (part ->> 'body') || E'\\nรูปลายเซ็นต้นฉบับเปิดได้เฉพาะเจ้าของ'
          ELSE part ->> 'body' END)) ORDER BY number)
        FROM jsonb_array_elements(content -> 'sections') WITH ORDINALITY AS s(part, number)
      )) || jsonb_build_object(
        'label', 'ฉบับร่าง 0.2 · รอรับรอง',
        'consents', (content -> 'consents') || jsonb_build_object('signature',
          'ยินยอมให้เก็บรูปลายเซ็นของฉันเพื่อใช้ลงในเอกสารที่ฉันอนุมัติ ถอนได้ทุกเมื่อ เมื่อถอนรูปต้นฉบับจะถูกลบ ส่วนเอกสารที่ลงลายเซ็นไปแล้วยังคงอยู่'))
    FROM p32.privacy_notices WHERE version = '0.1';

    CREATE FUNCTION p32.is_active_advisor(p_actor UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $advisor$
      SELECT EXISTS (
        SELECT 1 FROM p32.users AS u JOIN p32.user_roles AS r USING (user_id)
        WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL AND r.role_code = 'advisor'
      );
    $advisor$;

    ${privacyFunctions(PURPOSES, {
    grantCheck: `
      IF p_granted AND p_purpose = 'signature' AND NOT p32.is_active_advisor(p_actor) THEN RETURN 'forbidden'; END IF;`,
    withdraw: `
      IF NOT p_granted AND p_purpose = 'signature' THEN
        DELETE FROM p32.signature_images WHERE user_id = p_actor;
      END IF;`,
  })}

    -- อ่านเฉพาะของบัญชีใน session และต้องยังยินยอมอยู่ ไม่มีฟังก์ชันอ่านของผู้อื่น
    CREATE FUNCTION p32.get_my_signature(p_actor UUID)
      RETURNS TABLE (image BYTEA, uploaded_at TIMESTAMPTZ) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $own$
      SELECT s.image, s.uploaded_at FROM p32.signature_images AS s JOIN p32.users AS u USING (user_id)
      WHERE s.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL AND p32.has_consent(p_actor, 'signature');
    $own$;

    -- p_image เป็น PNG ที่ Backend ตรวจและเข้ารหัสใหม่แล้ว NULL คือลบรูป ซึ่งเจ้าของทำได้เสมอ
    CREATE FUNCTION p32.set_my_signature(p_actor UUID, p_image BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $set$
    BEGIN
      PERFORM p32.lock_consent(p_actor);
      IF p_image IS NULL THEN
        DELETE FROM p32.signature_images WHERE user_id = p_actor;
        RETURN 'saved';
      END IF;
      IF NOT p32.is_active_advisor(p_actor) THEN RETURN 'forbidden'; END IF;
      IF NOT p32.has_consent(p_actor, 'signature') THEN RETURN 'consent_required'; END IF;
      INSERT INTO p32.signature_images (user_id, image) VALUES (p_actor, p_image)
      ON CONFLICT (user_id) DO UPDATE SET image = EXCLUDED.image, uploaded_at = clock_timestamp();
      RETURN 'saved';
    END;
    $set$;

    REVOKE ALL ON FUNCTION p32.is_active_advisor(UUID), p32.get_my_signature(UUID), p32.set_my_signature(UUID, BYTEA) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_my_signature(UUID), p32.set_my_signature(UUID, BYTEA) TO p32_app;
  `)
}

export function down(pgm) {
  // ย้อนกลับได้เมื่อยังไม่มีรูป ความยินยอม หรือการรับทราบที่อ้างประกาศ 0.2 เพื่อไม่ลบหลักฐานโดยเผลอ
  pgm.sql(`
    LOCK TABLE p32.signature_images, p32.privacy_acknowledgements, p32.consent_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.signature_images)
        OR EXISTS (SELECT 1 FROM p32.consent_events WHERE purpose = 'signature' OR version = '0.2')
        OR EXISTS (SELECT 1 FROM p32.privacy_acknowledgements WHERE version = '0.2') THEN
        RAISE EXCEPTION 'Signature images or records that refer to privacy notice 0.2 exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    ${privacyFunctions(OLD_PURPOSES)}
    DROP FUNCTION p32.set_my_signature(UUID, BYTEA), p32.get_my_signature(UUID), p32.is_active_advisor(UUID);
    DELETE FROM p32.privacy_notices WHERE version = '0.2';
    ALTER TABLE p32.consent_events DROP CONSTRAINT consent_events_purpose_check;
    ALTER TABLE p32.consent_events ADD CONSTRAINT consent_events_purpose_check CHECK (purpose IN (${list(OLD_PURPOSES)}));
    DROP TABLE p32.signature_images RESTRICT;
  `)
}
