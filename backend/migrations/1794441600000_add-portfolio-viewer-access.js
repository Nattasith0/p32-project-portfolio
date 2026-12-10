// FR-15.03/15.04/15.07, AC-15-01/02: ผู้ชม Portfolio ภายในอ่านเฉพาะผลงานและไฟล์ที่เจ้าของเปิด
// สิทธิ์ตรวจใหม่ในฐานข้อมูลทุกคำขอ: บัญชี บทบาท portfolio_viewer สถานะนักศึกษาภายใน ความเป็นสมาชิกของเจ้าของ และตัวเลือกแชร์ล่าสุด
// แหล่งสถานะจริงยังรอคู่ทีม (TBD-03) จึงมีเพียงตารางแหล่งที่ปิดไว้ก่อน (fixture ใช้เมื่อเปิดแหล่งนั้นโดยผู้ดูแลฐานเท่านั้น)
export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.portfolio_drafts ADD COLUMN share_id UUID NOT NULL DEFAULT gen_random_uuid();
    CREATE UNIQUE INDEX portfolio_drafts_share_id_key ON p32.portfolio_drafts (share_id);

    CREATE TABLE p32.internal_student_status_sources (
      source TEXT PRIMARY KEY CHECK (source IN ('fixture', 'central')),
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    INSERT INTO p32.internal_student_status_sources (source) VALUES ('fixture'), ('central');

    CREATE TABLE p32.internal_student_statuses (
      user_id UUID NOT NULL REFERENCES p32.users (user_id),
      source TEXT NOT NULL REFERENCES p32.internal_student_status_sources (source),
      status TEXT NOT NULL CHECK (status IN ('verified', 'failed', 'revoked')),
      checked_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (user_id, source)
    );

    REVOKE ALL ON TABLE p32.internal_student_status_sources, p32.internal_student_statuses FROM PUBLIC, p32_app;

    -- ผ่านเมื่อมีบทบาท portfolio_viewer บัญชีใช้งานได้ มีผล verified จากแหล่งที่เปิดอย่างน้อยหนึ่งแหล่ง และไม่มี failed/revoked จากแหล่งที่เปิด
    CREATE FUNCTION p32.portfolio_viewer_ready(p_actor UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $ready$
      SELECT p_actor IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM p32.users AS u
          JOIN p32.user_roles AS r ON r.user_id = u.user_id AND r.role_code = 'portfolio_viewer'
          WHERE u.user_id = p_actor AND u.is_active AND u.email_verified_at IS NOT NULL
        )
        AND EXISTS (
          SELECT 1 FROM p32.internal_student_statuses AS s
          JOIN p32.internal_student_status_sources AS src USING (source)
          WHERE s.user_id = p_actor AND src.enabled AND s.status = 'verified'
        )
        AND NOT EXISTS (
          SELECT 1 FROM p32.internal_student_statuses AS s
          JOIN p32.internal_student_status_sources AS src USING (source)
          WHERE s.user_id = p_actor AND src.enabled AND s.status <> 'verified'
        );
    $ready$;

    -- ให้ API แยกเหตุ 403 (ยังไม่ผ่านสถานะ) ออกจาก 404 (ไม่มีผลงานที่เปิด) การอ่านข้อมูลจริงตรวจสิทธิ์ซ้ำเองทุกครั้ง
    CREATE FUNCTION p32.get_portfolio_viewer_status(p_actor UUID)
      RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $status$
      SELECT CASE WHEN p32.portfolio_viewer_ready(p_actor) THEN 'ready' ELSE 'not_ready' END;
    $status$;

    -- ผลงานที่เปิดชมได้ ณ ตอนนี้: เจ้าของยังเป็นสมาชิกปัจจุบันและเปิดผลงาน ไม่รวมผลงานของผู้ชมเอง
    CREATE FUNCTION p32.visible_shared_portfolios(p_actor UUID)
      RETURNS TABLE (share_id UUID, owner_id UUID, project_id UUID)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $visible$
      SELECT d.share_id, d.owner_id, d.project_id
      FROM p32.portfolio_drafts AS d
      WHERE p32.portfolio_viewer_ready(p_actor) AND d.share_work AND d.owner_id <> p_actor
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(d.owner_id, 'student', d.project_id));
    $visible$;

    CREATE FUNCTION p32.shared_portfolio_json(p_share UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $json$
      SELECT jsonb_build_object(
        'shareId', d.share_id, 'title', d.title, 'summary', d.summary, 'contribution', d.contribution,
        'skills', d.skills, 'collaborators', d.collaborators, 'updatedAt', d.updated_at,
        'courseCode', offering.course_code, 'academicYear', offering.academic_year, 'termCode', offering.term_code,
        'hasFile', COALESCE(a.share_file, FALSE),
        'owner', jsonb_build_object('displayName', owner.display_name,
          'avatarVersion', CASE WHEN profile.avatar_webp IS NOT NULL THEN profile.avatar_version END)
      )
      FROM p32.portfolio_drafts AS d
      JOIN p32.users AS owner ON owner.user_id = d.owner_id
      JOIN p32.projects AS project ON project.project_id = d.project_id
      JOIN p32.course_offerings AS offering ON offering.course_offering_id = project.course_offering_id
      LEFT JOIN p32.portfolio_attachments AS a ON a.owner_id = d.owner_id AND a.project_id = d.project_id
      LEFT JOIN p32.user_profiles AS profile ON profile.user_id = d.owner_id
      WHERE d.share_id = p_share;
    $json$;

    CREATE FUNCTION p32.list_shared_portfolios(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT COALESCE(jsonb_agg(page.item ORDER BY page.project_id, page.owner_id), '[]'::JSONB)
      FROM (
        SELECT visible.project_id, visible.owner_id, p32.shared_portfolio_json(visible.share_id) AS item
        FROM p32.visible_shared_portfolios(p_actor) AS visible
        WHERE p_after IS NULL OR (visible.project_id, visible.owner_id) > (
          SELECT cursor.project_id, cursor.owner_id FROM p32.portfolio_drafts AS cursor WHERE cursor.share_id = p_after
        )
        ORDER BY visible.project_id, visible.owner_id LIMIT 21
      ) AS page;
    $list$;

    CREATE FUNCTION p32.get_shared_portfolio(p_actor UUID, p_share UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT p32.shared_portfolio_json(visible.share_id)
      FROM p32.visible_shared_portfolios(p_actor) AS visible
      WHERE visible.share_id = p_share;
    $get$;

    CREATE FUNCTION p32.get_shared_portfolio_attachment(p_actor UUID, p_share UUID)
      RETURNS TABLE (pdf BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT a.pdf
      FROM p32.visible_shared_portfolios(p_actor) AS visible
      JOIN p32.portfolio_attachments AS a ON a.owner_id = visible.owner_id AND a.project_id = visible.project_id
      WHERE visible.share_id = p_share AND a.share_file;
    $file$;

    CREATE FUNCTION p32.get_shared_portfolio_owner_avatar(p_actor UUID, p_share UUID)
      RETURNS TABLE (image BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $avatar$
      SELECT profile.avatar_webp
      FROM p32.visible_shared_portfolios(p_actor) AS visible
      JOIN p32.user_profiles AS profile ON profile.user_id = visible.owner_id
      WHERE visible.share_id = p_share AND profile.avatar_webp IS NOT NULL;
    $avatar$;

    -- เจ้าของเห็นสถานะเปิดชมของทุกผลงานในหน้ารายการ (ค่าเดียวกับที่ผู้ชมถูกตัดสินจริง) โดยไม่ต้องเปิดทีละผลงาน
    CREATE FUNCTION p32.list_portfolio_sharing_states(p_actor UUID, p_projects UUID[])
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $states$
      SELECT COALESCE(jsonb_object_agg(d.project_id, jsonb_build_object(
        'shareWork', d.share_work, 'shareFile', d.share_work AND COALESCE(a.share_file, FALSE),
        'hasAttachment', a.owner_id IS NOT NULL
      )), '{}'::JSONB)
      FROM p32.portfolio_drafts AS d
      LEFT JOIN p32.portfolio_attachments AS a ON a.owner_id = d.owner_id AND a.project_id = d.project_id
      WHERE d.owner_id = p_actor AND d.project_id = ANY (COALESCE(p_projects, ARRAY[]::UUID[]))
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', d.project_id));
    $states$;

    REVOKE ALL ON FUNCTION p32.list_portfolio_sharing_states(UUID, UUID[]) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_portfolio_sharing_states(UUID, UUID[]) TO p32_app;
    REVOKE ALL ON FUNCTION p32.get_portfolio_viewer_status(UUID), p32.portfolio_viewer_ready(UUID), p32.visible_shared_portfolios(UUID),
      p32.shared_portfolio_json(UUID), p32.list_shared_portfolios(UUID, UUID), p32.get_shared_portfolio(UUID, UUID),
      p32.get_shared_portfolio_attachment(UUID, UUID), p32.get_shared_portfolio_owner_avatar(UUID, UUID)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_portfolio_viewer_status(UUID), p32.list_shared_portfolios(UUID, UUID), p32.get_shared_portfolio(UUID, UUID),
      p32.get_shared_portfolio_attachment(UUID, UUID), p32.get_shared_portfolio_owner_avatar(UUID, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.internal_student_statuses, p32.internal_student_status_sources IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.internal_student_statuses)
        OR EXISTS (SELECT 1 FROM p32.internal_student_status_sources WHERE enabled)
      THEN RAISE EXCEPTION 'Internal student status records exist. Preserve them before reverting'; END IF;
    END;
    $guard$;
    DROP FUNCTION p32.list_portfolio_sharing_states(UUID, UUID[]);
    DROP FUNCTION p32.list_shared_portfolios(UUID, UUID), p32.get_shared_portfolio(UUID, UUID),
      p32.get_shared_portfolio_attachment(UUID, UUID), p32.get_shared_portfolio_owner_avatar(UUID, UUID),
      p32.shared_portfolio_json(UUID), p32.visible_shared_portfolios(UUID), p32.get_portfolio_viewer_status(UUID),
      p32.portfolio_viewer_ready(UUID);
    DROP TABLE p32.internal_student_statuses RESTRICT;
    DROP TABLE p32.internal_student_status_sources RESTRICT;
    DROP INDEX p32.portfolio_drafts_share_id_key;
    ALTER TABLE p32.portfolio_drafts DROP COLUMN share_id;
  `)
}
