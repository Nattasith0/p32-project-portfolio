// โปรไฟล์บัญชีที่เจ้าของแก้เองได้: ชื่อที่แสดง (คงอยู่ที่ p32.users.display_name) และรูปโปรไฟล์ (ตารางใหม่)
// เพิ่มจากคำสั่งเจ้าของ ไม่อยู่ใน FR-15 เดิม ผู้เรียกทุกฟังก์ชันคือบัญชีใน session ไม่รับ user id จาก client
export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.user_profiles (
      user_id UUID PRIMARY KEY REFERENCES p32.users (user_id),
      revision INTEGER NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 2147483646),
      avatar_webp BYTEA CHECK (
        avatar_webp IS NULL OR (
          octet_length(avatar_webp) BETWEEN 12 AND 524288
          AND substring(avatar_webp FROM 1 FOR 4) = decode('52494646', 'hex')
          AND substring(avatar_webp FROM 9 FOR 4) = decode('57454250', 'hex')
        )
      ),
      avatar_version INTEGER NOT NULL DEFAULT 0 CHECK (avatar_version BETWEEN 0 AND 2147483646),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );

    REVOKE ALL ON TABLE p32.user_profiles FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.valid_display_name(p_name TEXT)
      RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog, pg_temp
    AS $valid$
      SELECT p_name IS NOT NULL
        AND char_length(btrim(p_name)) BETWEEN 1 AND 80
        AND p_name = btrim(p_name)
        AND p_name !~ '[[:cntrl:]<>\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]';
    $valid$;

    CREATE FUNCTION p32.get_my_profile(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object(
        'username', u.username, 'email', u.email, 'displayName', u.display_name,
        'accountStatus', CASE WHEN u.is_active THEN 'active' ELSE 'inactive' END,
        'roles', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('roleCode', r.role_code, 'roleName', r.role_name) ORDER BY r.role_code)
          FROM p32.user_roles AS ur JOIN p32.roles AS r USING (role_code) WHERE ur.user_id = u.user_id
        ), '[]'::JSONB),
        'revision', COALESCE(p.revision, 0),
        'avatarVersion', CASE WHEN p.avatar_webp IS NOT NULL THEN p.avatar_version END
      )
      FROM p32.users AS u LEFT JOIN p32.user_profiles AS p USING (user_id)
      WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL;
    $read$;

    CREATE FUNCTION p32.get_my_avatar_version(p_actor UUID)
      RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $version$
      SELECT p.avatar_version FROM p32.user_profiles AS p
      JOIN p32.users AS u USING (user_id)
      WHERE p.user_id = p_actor AND p.avatar_webp IS NOT NULL AND u.is_active AND u.email_verified_at IS NOT NULL;
    $version$;

    CREATE FUNCTION p32.get_my_avatar(p_actor UUID)
      RETURNS TABLE (image BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $avatar$
      SELECT p.avatar_webp FROM p32.user_profiles AS p
      JOIN p32.users AS u USING (user_id)
      WHERE p.user_id = p_actor AND p.avatar_webp IS NOT NULL AND u.is_active AND u.email_verified_at IS NOT NULL;
    $avatar$;

    -- ล็อกแถวโปรไฟล์ของบัญชีเดียวกันเพื่อให้การบันทึกพร้อมกันเหลือผู้ชนะหนึ่งรายและอีกรายได้ 'conflict'
    CREATE FUNCTION p32.lock_my_profile(p_actor UUID, p_revision INTEGER)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $lock$
    BEGIN
      IF p_actor IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.users WHERE user_id = p_actor AND is_active AND email_verified_at IS NOT NULL
      ) THEN RETURN 'not_found'; END IF;
      IF p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 2147483645 THEN RETURN 'invalid'; END IF;
      INSERT INTO p32.user_profiles (user_id) VALUES (p_actor) ON CONFLICT (user_id) DO NOTHING;
      PERFORM 1 FROM p32.user_profiles WHERE user_id = p_actor AND revision = p_revision FOR UPDATE;
      IF NOT FOUND THEN RETURN 'conflict'; END IF;
      RETURN 'locked';
    END;
    $lock$;

    CREATE FUNCTION p32.update_my_display_name(p_actor UUID, p_revision INTEGER, p_name TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $update$
    DECLARE locked TEXT;
    BEGIN
      locked := p32.lock_my_profile(p_actor, p_revision);
      IF locked <> 'locked' THEN RETURN locked; END IF;
      IF NOT p32.valid_display_name(p_name) THEN RETURN 'invalid'; END IF;
      UPDATE p32.users SET display_name = p_name, updated_at = now() WHERE user_id = p_actor;
      UPDATE p32.user_profiles SET revision = revision + 1, updated_at = clock_timestamp() WHERE user_id = p_actor;
      RETURN 'saved';
    END;
    $update$;

    -- p_image เป็น WebP ที่ Backend ตรวจและเข้ารหัสใหม่แล้ว NULL คือลบรูป
    CREATE FUNCTION p32.set_my_avatar(p_actor UUID, p_revision INTEGER, p_image BYTEA)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $avatar$
    DECLARE locked TEXT;
    BEGIN
      locked := p32.lock_my_profile(p_actor, p_revision);
      IF locked <> 'locked' THEN RETURN locked; END IF;
      IF p_image IS NOT NULL AND (
        octet_length(p_image) NOT BETWEEN 12 AND 524288
        OR substring(p_image FROM 1 FOR 4) <> decode('52494646', 'hex')
        OR substring(p_image FROM 9 FOR 4) <> decode('57454250', 'hex')
      ) THEN RETURN 'invalid'; END IF;
      UPDATE p32.user_profiles
      SET avatar_webp = p_image, avatar_version = avatar_version + 1, revision = revision + 1, updated_at = clock_timestamp()
      WHERE user_id = p_actor;
      RETURN 'saved';
    END;
    $avatar$;

    REVOKE ALL ON FUNCTION p32.valid_display_name(TEXT), p32.lock_my_profile(UUID, INTEGER) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.get_my_profile(UUID), p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID),
      p32.update_my_display_name(UUID, INTEGER, TEXT), p32.set_my_avatar(UUID, INTEGER, BYTEA) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_my_profile(UUID), p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID),
      p32.update_my_display_name(UUID, INTEGER, TEXT), p32.set_my_avatar(UUID, INTEGER, BYTEA) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.user_profiles IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.user_profiles WHERE avatar_webp IS NOT NULL OR revision > 0) THEN
        RAISE EXCEPTION 'Account profile changes exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_my_profile(UUID), p32.get_my_avatar_version(UUID), p32.get_my_avatar(UUID),
      p32.update_my_display_name(UUID, INTEGER, TEXT), p32.set_my_avatar(UUID, INTEGER, BYTEA),
      p32.lock_my_profile(UUID, INTEGER), p32.valid_display_name(TEXT);
    DROP TABLE p32.user_profiles RESTRICT;
  `)
}
