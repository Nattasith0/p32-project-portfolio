// ประกาศความเป็นส่วนตัว (รับทราบ) และความยินยอมเรื่องที่ไม่บังคับ: รูปโปรไฟล์ กับการแชร์ Portfolio
// ตามคำแนะนำอาจารย์ที่ปรึกษา ข้อความเป็นฉบับร่าง 0.1 รอรายวิชา/มหาวิทยาลัยรับรอง
// บัญชีแอปเขียนผ่านฟังก์ชันเท่านั้น ประวัติเพิ่มได้อย่างเดียว การถอนคือเพิ่มรายการใหม่
// ฟังก์ชันเดิมที่ต้องตรวจความยินยอมถูกเก็บชื่อเป็น *_unchecked แล้วครอบด้วยฟังก์ชันชื่อเดิม

const NOTICE = {
  title: 'ประกาศความเป็นส่วนตัว ระบบ P32',
  label: 'ฉบับร่าง 0.1 · รอรับรอง',
  sections: [
    { heading: '1. ใช้ข้อมูลทำอะไร และใช้ฐานอะไร', body: 'บริหารและติดตามรายวิชาโครงงาน ส่งและตรวจรายงาน พิจารณาคำขอสอบและเล่มโครงงาน โดยเสนอใช้ฐานการปฏิบัติภารกิจเพื่อประโยชน์สาธารณะ (รอมหาวิทยาลัยยืนยัน)' },
    { heading: '2. ต้องให้ข้อมูลไหม', body: 'ข้อมูลรายวิชาจำเป็น หากไม่มีจะส่งงานหรือยื่นคำขอในระบบไม่ได้ ส่วนรูปโปรไฟล์และการแชร์ Portfolio ไม่บังคับ' },
    { heading: '3. เก็บอะไร นานเท่าไร', body: 'ชื่อผู้ใช้ ชื่อที่แสดง อีเมล บทบาท กลุ่มโครงงาน ไฟล์รายงานและคำขอ ผลการพิจารณา ผลงาน และบันทึกการเข้าสู่ระบบ ระบบใช้คุกกี้ที่จำเป็นต่อการเข้าสู่ระบบ\nระยะเวลาเก็บ: รอรายวิชากำหนด\nหลักฐานกรณีพิเศษ: ไม่ต้องแนบข้อมูลสุขภาพที่ไม่จำเป็น' },
    { heading: '4. ใครเห็น', body: 'สมาชิกกลุ่ม อาจารย์ที่ปรึกษา ผู้ดูแลรายวิชา กรรมการสอบที่ได้รับมอบหมาย ผู้ดูแลระบบ และผู้ชม Portfolio เฉพาะผลงานที่เจ้าของเปิด ตามสิทธิ์ของแต่ละคน' },
    { heading: '5. ผู้รับผิดชอบและช่องทางติดต่อ', body: 'มหาวิทยาลัยเทคโนโลยีราชมงคลล้านนา\nผู้รับผิดชอบรายวิชา: รอระบุชื่อ\narit@rmutl.ac.th · 0 5392 1444' },
    { heading: '6. สิทธิของคุณ', body: 'ขอดู ขอแก้ ขอลบ คัดค้าน ขอระงับการใช้ ขอรับสำเนา ถอนความยินยอม และร้องเรียนต่อคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล' },
  ],
  acknowledge: 'ฉันได้อ่านและรับทราบประกาศความเป็นส่วนตัวนี้',
  consents: {
    avatar: 'ยินยอมให้เก็บและแสดงรูปโปรไฟล์ของฉัน ถอนได้ทุกเมื่อ เมื่อถอนรูปจะถูกลบ',
    portfolio_share: 'ยินยอมให้นักศึกษาภายในที่ยืนยันสถานะแล้วเห็นผลงานที่ฉันเปิด ถอนได้ทุกเมื่อ เมื่อถอนจะปิดการแชร์',
  },
}

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.privacy_notices (
      version TEXT PRIMARY KEY CHECK (char_length(version) BETWEEN 1 AND 20),
      content JSONB NOT NULL CHECK (jsonb_typeof(content) = 'object'),
      published_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    CREATE TABLE p32.privacy_acknowledgements (
      user_id UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      version TEXT NOT NULL REFERENCES p32.privacy_notices (version),
      acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      request_id UUID NOT NULL,
      PRIMARY KEY (user_id, version)
    );
    CREATE TABLE p32.consent_events (
      event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      purpose TEXT NOT NULL CHECK (purpose IN ('avatar', 'portfolio_share')),
      granted BOOLEAN NOT NULL,
      version TEXT NOT NULL REFERENCES p32.privacy_notices (version),
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      request_id UUID NOT NULL
    );
    CREATE INDEX consent_events_latest_idx ON p32.consent_events (user_id, purpose, event_id DESC);
    REVOKE ALL ON TABLE p32.privacy_notices, p32.privacy_acknowledgements, p32.consent_events FROM PUBLIC, p32_app;

    INSERT INTO p32.privacy_notices (version, content) VALUES ('0.1', '${JSON.stringify(NOTICE).replaceAll("'", "''")}'::JSONB);

    CREATE FUNCTION p32.current_privacy_notice()
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $notice$
      SELECT jsonb_build_object('version', version, 'publishedAt', published_at, 'content', content)
      FROM p32.privacy_notices ORDER BY published_at DESC, version DESC LIMIT 1;
    $notice$;

    -- ความยินยอมมีผลตามรายการล่าสุดของบัญชีและเรื่องนั้น ไม่มีรายการแปลว่ายังไม่ยินยอม
    CREATE FUNCTION p32.has_consent(p_user UUID, p_purpose TEXT)
      RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $has$
      SELECT COALESCE((
        SELECT granted FROM p32.consent_events WHERE user_id = p_user AND purpose = p_purpose
        ORDER BY event_id DESC LIMIT 1
      ), FALSE);
    $has$;

    -- ใช้ร่วมกับการอัปโหลดรูปและเปิดแชร์ เพื่อไม่ให้การถอนที่เกิดพร้อมกันเหลือข้อมูลค้าง
    CREATE FUNCTION p32.lock_consent(p_user UUID)
      RETURNS VOID LANGUAGE sql VOLATILE SET search_path TO pg_catalog, pg_temp
    AS $lock$
      SELECT pg_advisory_xact_lock(hashtextextended('p32.consent:' || COALESCE(p_user::TEXT, ''), 0));
    $lock$;

    -- คืน NULL เมื่อบัญชีใช้งานไม่ได้
    CREATE FUNCTION p32.get_my_privacy(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object(
        'noticeVersion', n.version,
        'acknowledgedAt', (SELECT a.acknowledged_at FROM p32.privacy_acknowledgements AS a
          WHERE a.user_id = u.user_id AND a.version = n.version),
        'consents', (SELECT jsonb_object_agg(purpose.code, jsonb_build_object(
            'granted', COALESCE(latest.granted, FALSE),
            'at', CASE WHEN latest.granted THEN latest.occurred_at END))
          FROM unnest(ARRAY['avatar', 'portfolio_share']) AS purpose(code)
          LEFT JOIN LATERAL (
            SELECT e.granted, e.occurred_at FROM p32.consent_events AS e
            WHERE e.user_id = u.user_id AND e.purpose = purpose.code ORDER BY e.event_id DESC LIMIT 1
          ) AS latest ON TRUE)
      )
      FROM p32.users AS u
      CROSS JOIN LATERAL (SELECT version FROM p32.privacy_notices ORDER BY published_at DESC, version DESC LIMIT 1) AS n
      WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL;
    $read$;

    CREATE FUNCTION p32.acknowledge_privacy_notice(p_actor UUID, p_version TEXT, p_request UUID)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $ack$
    BEGIN
      IF p32.get_my_privacy(p_actor) IS NULL THEN RETURN 'not_found'; END IF;
      IF p_version IS DISTINCT FROM (p32.current_privacy_notice() ->> 'version') THEN RETURN 'outdated'; END IF;
      INSERT INTO p32.privacy_acknowledgements (user_id, version, request_id)
      VALUES (p_actor, p_version, p_request) ON CONFLICT (user_id, version) DO NOTHING;
      RETURN 'saved';
    END;
    $ack$;

    CREATE FUNCTION p32.set_my_consent(p_actor UUID, p_purpose TEXT, p_granted BOOLEAN, p_version TEXT, p_request UUID)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $consent$
    BEGIN
      IF p32.get_my_privacy(p_actor) IS NULL THEN RETURN 'not_found'; END IF;
      IF p_purpose IS NULL OR p_purpose NOT IN ('avatar', 'portfolio_share') OR p_granted IS NULL THEN RETURN 'invalid'; END IF;
      IF p_version IS DISTINCT FROM (p32.current_privacy_notice() ->> 'version') THEN RETURN 'outdated'; END IF;
      PERFORM p32.lock_consent(p_actor);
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
      END IF;
      RETURN 'saved';
    END;
    $consent$;

    ALTER FUNCTION p32.set_my_avatar(UUID, INTEGER, BYTEA) RENAME TO set_my_avatar_unchecked;
    CREATE FUNCTION p32.set_my_avatar(p_actor UUID, p_revision INTEGER, p_image BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $avatar$
    BEGIN
      PERFORM p32.lock_consent(p_actor);
      -- ลบรูปได้เสมอ การเก็บรูปใหม่ต้องยินยอมก่อน
      IF p_image IS NOT NULL AND NOT p32.has_consent(p_actor, 'avatar') THEN RETURN 'consent_required'; END IF;
      RETURN p32.set_my_avatar_unchecked(p_actor, p_revision, p_image);
    END;
    $avatar$;

    ALTER FUNCTION p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN) RENAME TO set_portfolio_sharing_unchecked;
    CREATE FUNCTION p32.set_portfolio_sharing(
      p_actor UUID, p_project UUID, p_revision INTEGER, p_share_work BOOLEAN, p_share_file BOOLEAN
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $share$
    BEGIN
      PERFORM p32.lock_consent(p_actor);
      IF p_share_work AND NOT p32.has_consent(p_actor, 'portfolio_share')
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project))
      THEN RETURN 'consent_required'; END IF;
      RETURN p32.set_portfolio_sharing_unchecked(p_actor, p_project, p_revision, p_share_work, p_share_file);
    END;
    $share$;

    ALTER FUNCTION p32.get_my_profile(UUID) RENAME TO get_my_profile_unchecked;
    CREATE FUNCTION p32.get_my_profile(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $profile$
      SELECT CASE WHEN p32.has_consent(p_actor, 'avatar') THEN base.body
        ELSE jsonb_set(base.body, '{avatarVersion}', 'null'::JSONB) END
      FROM (SELECT p32.get_my_profile_unchecked(p_actor) AS body) AS base;
    $profile$;

    ALTER FUNCTION p32.get_my_avatar_version(UUID) RENAME TO get_my_avatar_version_unchecked;
    CREATE FUNCTION p32.get_my_avatar_version(p_actor UUID)
      RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $version$
      SELECT CASE WHEN p32.has_consent(p_actor, 'avatar') THEN p32.get_my_avatar_version_unchecked(p_actor) END;
    $version$;

    ALTER FUNCTION p32.get_my_avatar(UUID) RENAME TO get_my_avatar_unchecked;
    CREATE FUNCTION p32.get_my_avatar(p_actor UUID)
      RETURNS TABLE (image BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $own$
      SELECT a.image FROM p32.get_my_avatar_unchecked(p_actor) AS a WHERE p32.has_consent(p_actor, 'avatar');
    $own$;

    ALTER FUNCTION p32.visible_shared_portfolios(UUID) RENAME TO visible_shared_portfolios_unchecked;
    CREATE FUNCTION p32.visible_shared_portfolios(p_actor UUID)
      RETURNS TABLE (share_id UUID, owner_id UUID, project_id UUID)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $visible$
      SELECT v.share_id, v.owner_id, v.project_id
      FROM p32.visible_shared_portfolios_unchecked(p_actor) AS v
      WHERE p32.has_consent(v.owner_id, 'portfolio_share');
    $visible$;

    ALTER FUNCTION p32.shared_portfolio_json(UUID) RENAME TO shared_portfolio_json_unchecked;
    CREATE FUNCTION p32.shared_portfolio_json(p_share UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $json$
      SELECT CASE WHEN p32.has_consent(d.owner_id, 'avatar') THEN p32.shared_portfolio_json_unchecked(p_share)
        ELSE jsonb_set(p32.shared_portfolio_json_unchecked(p_share), '{owner,avatarVersion}', 'null'::JSONB) END
      FROM p32.portfolio_drafts AS d WHERE d.share_id = p_share;
    $json$;

    ALTER FUNCTION p32.get_shared_portfolio_owner_avatar(UUID, UUID) RENAME TO get_shared_portfolio_owner_avatar_unchecked;
    CREATE FUNCTION p32.get_shared_portfolio_owner_avatar(p_actor UUID, p_share UUID)
      RETURNS TABLE (image BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $shared$
      SELECT a.image FROM p32.get_shared_portfolio_owner_avatar_unchecked(p_actor, p_share) AS a
      WHERE EXISTS (SELECT 1 FROM p32.portfolio_drafts AS d WHERE d.share_id = p_share AND p32.has_consent(d.owner_id, 'avatar'));
    $shared$;

    REVOKE ALL ON FUNCTION p32.has_consent(UUID, TEXT), p32.lock_consent(UUID),
      p32.set_my_avatar_unchecked(UUID, INTEGER, BYTEA),
      p32.set_portfolio_sharing_unchecked(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN),
      p32.get_my_profile_unchecked(UUID), p32.get_my_avatar_version_unchecked(UUID), p32.get_my_avatar_unchecked(UUID),
      p32.visible_shared_portfolios_unchecked(UUID), p32.shared_portfolio_json_unchecked(UUID),
      p32.get_shared_portfolio_owner_avatar_unchecked(UUID, UUID),
      p32.visible_shared_portfolios(UUID), p32.shared_portfolio_json(UUID)
      FROM PUBLIC, p32_app;

    REVOKE ALL ON FUNCTION p32.current_privacy_notice(), p32.get_my_privacy(UUID),
      p32.acknowledge_privacy_notice(UUID, TEXT, UUID), p32.set_my_consent(UUID, TEXT, BOOLEAN, TEXT, UUID),
      p32.set_my_avatar(UUID, INTEGER, BYTEA), p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN),
      p32.get_my_profile(UUID), p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID),
      p32.get_shared_portfolio_owner_avatar(UUID, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.current_privacy_notice(), p32.get_my_privacy(UUID),
      p32.acknowledge_privacy_notice(UUID, TEXT, UUID), p32.set_my_consent(UUID, TEXT, BOOLEAN, TEXT, UUID),
      p32.set_my_avatar(UUID, INTEGER, BYTEA), p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN),
      p32.get_my_profile(UUID), p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID),
      p32.get_shared_portfolio_owner_avatar(UUID, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  // ย้อนกลับได้เมื่อยังไม่มีใครรับทราบหรือให้ความยินยอม เพื่อไม่ลบหลักฐานโดยเผลอ
  pgm.sql(`
    LOCK TABLE p32.privacy_acknowledgements, p32.consent_events IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.privacy_acknowledgements) OR EXISTS (SELECT 1 FROM p32.consent_events) THEN
        RAISE EXCEPTION 'Privacy acknowledgement or consent records exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.set_my_avatar(UUID, INTEGER, BYTEA),
      p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN), p32.get_my_profile(UUID),
      p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID), p32.visible_shared_portfolios(UUID),
      p32.shared_portfolio_json(UUID), p32.get_shared_portfolio_owner_avatar(UUID, UUID),
      p32.set_my_consent(UUID, TEXT, BOOLEAN, TEXT, UUID), p32.acknowledge_privacy_notice(UUID, TEXT, UUID),
      p32.get_my_privacy(UUID), p32.current_privacy_notice(), p32.has_consent(UUID, TEXT), p32.lock_consent(UUID);

    ALTER FUNCTION p32.set_my_avatar_unchecked(UUID, INTEGER, BYTEA) RENAME TO set_my_avatar;
    ALTER FUNCTION p32.set_portfolio_sharing_unchecked(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN) RENAME TO set_portfolio_sharing;
    ALTER FUNCTION p32.get_my_profile_unchecked(UUID) RENAME TO get_my_profile;
    ALTER FUNCTION p32.get_my_avatar_version_unchecked(UUID) RENAME TO get_my_avatar_version;
    ALTER FUNCTION p32.get_my_avatar_unchecked(UUID) RENAME TO get_my_avatar;
    ALTER FUNCTION p32.visible_shared_portfolios_unchecked(UUID) RENAME TO visible_shared_portfolios;
    ALTER FUNCTION p32.shared_portfolio_json_unchecked(UUID) RENAME TO shared_portfolio_json;
    ALTER FUNCTION p32.get_shared_portfolio_owner_avatar_unchecked(UUID, UUID) RENAME TO get_shared_portfolio_owner_avatar;

    GRANT EXECUTE ON FUNCTION p32.set_my_avatar(UUID, INTEGER, BYTEA),
      p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN), p32.get_my_profile(UUID),
      p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID), p32.get_shared_portfolio_owner_avatar(UUID, UUID) TO p32_app;

    DROP TABLE p32.consent_events, p32.privacy_acknowledgements, p32.privacy_notices RESTRICT;
  `)
}
