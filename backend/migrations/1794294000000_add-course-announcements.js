export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.course_announcements (
      announcement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      current_revision INTEGER NOT NULL DEFAULT 1 CHECK (current_revision > 0),
      archived BOOLEAN NOT NULL DEFAULT FALSE,
      published_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );

    CREATE INDEX course_announcements_offering_idx
      ON p32.course_announcements (course_offering_id, published_at DESC, announcement_id DESC);

    CREATE TABLE p32.course_announcement_revisions (
      announcement_id UUID REFERENCES p32.course_announcements (announcement_id),
      revision INTEGER CHECK (revision > 0),
      title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120 AND title ~ '[^[:space:]]'),
      content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 3000 AND content ~ '[^[:space:]]'),
      action TEXT NOT NULL CHECK (action IN ('publish', 'edit', 'archive')),
      actor_user_id UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (announcement_id, revision)
    );

    ALTER TABLE p32.course_announcements
      ADD CONSTRAINT course_announcements_current_revision_fk FOREIGN KEY (announcement_id, current_revision)
      REFERENCES p32.course_announcement_revisions (announcement_id, revision)
      DEFERRABLE INITIALLY DEFERRED;

    REVOKE ALL ON TABLE p32.course_announcements, p32.course_announcement_revisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.course_content_scope(p_actor UUID, p_offering UUID)
      RETURNS TABLE (course_offering_id UUID, can_manage BOOLEAN)
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT assignments.course_offering_id, bool_or(assignments.can_manage)
      FROM (
        SELECT manager.course_offering_id, TRUE AS can_manage
        FROM p32.course_manager_assignments AS manager
        JOIN p32.user_roles AS role ON role.user_id = manager.user_id AND role.role_code = 'course_manager'
        WHERE manager.user_id = p_actor AND (p_offering IS NULL OR manager.course_offering_id = p_offering)
        UNION ALL
        SELECT project.course_offering_id, FALSE
        FROM p32.project_participants AS participant
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.user_roles AS role ON role.user_id = participant.user_id AND role.role_code = participant.relationship
        WHERE participant.user_id = p_actor AND (p_offering IS NULL OR project.course_offering_id = p_offering)
      ) AS assignments
      JOIN p32.users AS actor ON actor.user_id = p_actor AND actor.is_active AND actor.email_verified_at IS NOT NULL
      GROUP BY assignments.course_offering_id;
    $scope$;

    CREATE FUNCTION p32.list_course_content_offerings(p_actor UUID, p_after UUID)
      RETURNS TABLE (course_offering_id UUID, course_code TEXT, academic_year INTEGER, term_code TEXT, can_manage BOOLEAN)
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT offering.course_offering_id, offering.course_code, offering.academic_year, offering.term_code, scope.can_manage
      FROM p32.course_content_scope(p_actor, NULL) AS scope
      JOIN p32.course_offerings AS offering USING (course_offering_id)
      WHERE p_after IS NULL OR offering.course_offering_id > p_after
      ORDER BY offering.course_offering_id LIMIT 21;
    $list$;

    CREATE FUNCTION p32.list_course_announcements(p_actor UUID, p_offering UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT jsonb_build_object(
        'canManage', scope.can_manage,
        'announcements', COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item."publishedAt" DESC, item."announcementId" DESC)
          FROM (
            SELECT announcement.announcement_id AS "announcementId", revision.revision, revision.title,
              revision.content, announcement.archived, announcement.published_at AS "publishedAt",
              revision.recorded_at AS "updatedAt"
            FROM p32.course_announcements AS announcement
            JOIN p32.course_announcement_revisions AS revision
              ON revision.announcement_id = announcement.announcement_id AND revision.revision = announcement.current_revision
            WHERE announcement.course_offering_id = p_offering
              AND (scope.can_manage OR NOT announcement.archived)
              AND (p_after IS NULL OR (announcement.published_at, announcement.announcement_id) < (
                SELECT cursor.published_at, cursor.announcement_id
                FROM p32.course_announcements AS cursor
                WHERE cursor.announcement_id = p_after AND cursor.course_offering_id = p_offering
              ))
            ORDER BY announcement.published_at DESC, announcement.announcement_id DESC LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      WHERE scope.course_offering_id = p_offering;
    $list$;

    CREATE FUNCTION p32.write_course_announcement(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER, p_action TEXT, p_title TEXT, p_content TEXT
    )
      RETURNS TABLE (outcome TEXT, announcement_id UUID, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $write$
    DECLARE
      target_id UUID;
      target_revision INTEGER;
      existing_revision INTEGER;
      already_archived BOOLEAN;
    BEGIN
      IF p_action IS NULL OR p_action NOT IN ('publish', 'edit', 'archive')
        OR (p_action = 'publish' AND (p_id IS NOT NULL OR p_revision IS NOT NULL))
        OR (p_action <> 'publish' AND (p_id IS NULL OR p_revision IS NULL OR p_revision < 1))
        OR (p_action = 'archive' AND (p_title IS NOT NULL OR p_content IS NOT NULL))
        OR (p_action <> 'archive' AND (
          p_title IS NULL OR char_length(p_title) NOT BETWEEN 1 AND 120 OR p_title !~ '[^[:space:]]'
          OR p_content IS NULL OR char_length(p_content) NOT BETWEEN 1 AND 3000 OR p_content !~ '[^[:space:]]'
        )) THEN
        RETURN QUERY SELECT 'invalid'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM p32.course_content_scope(p_actor, p_offering) AS scope
        WHERE scope.course_offering_id = p_offering AND scope.can_manage
      ) THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      IF p_action = 'publish' THEN
        INSERT INTO p32.course_announcements AS announcement (course_offering_id)
        VALUES (p_offering) RETURNING announcement.announcement_id, announcement.current_revision
        INTO target_id, target_revision;
      ELSE
        SELECT announcement.current_revision, announcement.archived
        INTO existing_revision, already_archived
        FROM p32.course_announcements AS announcement
        WHERE announcement.announcement_id = p_id AND announcement.course_offering_id = p_offering
        FOR UPDATE;
        IF NOT FOUND THEN
          RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
          RETURN;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM p32.course_content_scope(p_actor, p_offering) AS scope
          WHERE scope.course_offering_id = p_offering AND scope.can_manage
        ) THEN
          RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
          RETURN;
        END IF;

        IF already_archived OR existing_revision <> p_revision THEN
          RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
          RETURN;
        END IF;

        IF p_action = 'archive' THEN
          SELECT previous.title, previous.content INTO p_title, p_content
          FROM p32.course_announcement_revisions AS previous
          WHERE previous.announcement_id = p_id AND previous.revision = existing_revision;
        END IF;

        UPDATE p32.course_announcements AS announcement
        SET current_revision = existing_revision + 1, archived = p_action = 'archive'
        WHERE announcement.announcement_id = p_id
        RETURNING announcement.announcement_id, announcement.current_revision INTO target_id, target_revision;
      END IF;

      INSERT INTO p32.course_announcement_revisions
        (announcement_id, revision, title, content, action, actor_user_id)
      VALUES (target_id, target_revision, p_title, p_content, p_action, p_actor);

      RETURN QUERY SELECT 'saved'::TEXT, target_id, target_revision;
    END;
    $write$;

    REVOKE ALL ON FUNCTION
      p32.course_content_scope(UUID, UUID), p32.list_course_content_offerings(UUID, UUID),
      p32.list_course_announcements(UUID, UUID, UUID),
      p32.write_course_announcement(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT)
      FROM PUBLIC;

    GRANT EXECUTE ON FUNCTION p32.list_course_content_offerings(UUID, UUID),
      p32.list_course_announcements(UUID, UUID, UUID),
      p32.write_course_announcement(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.course_announcements, p32.course_announcement_revisions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.course_announcements) THEN
        RAISE EXCEPTION 'Course announcements exist. Preserve the announcement history before dropping these tables';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.write_course_announcement(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT);
    DROP FUNCTION p32.list_course_announcements(UUID, UUID, UUID);
    DROP FUNCTION p32.list_course_content_offerings(UUID, UUID);
    DROP FUNCTION p32.course_content_scope(UUID, UUID);
    DROP TABLE p32.course_announcement_revisions, p32.course_announcements;
  `)
}
