export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.course_announcement_images (
      announcement_id UUID REFERENCES p32.course_announcements (announcement_id),
      image_id UUID DEFAULT gen_random_uuid(),
      alt TEXT NOT NULL CHECK (char_length(alt) BETWEEN 1 AND 180 AND alt ~ '[^[:space:]]'),
      image_webp BYTEA NOT NULL CHECK (octet_length(image_webp) BETWEEN 12 AND 3145728),
      PRIMARY KEY (announcement_id, image_id)
    );
    REVOKE ALL ON TABLE p32.course_announcement_images FROM PUBLIC, p32_app;

    ALTER TABLE p32.course_announcement_revisions ADD COLUMN image_id UUID,
      ADD CONSTRAINT course_announcement_revision_image_fk
        FOREIGN KEY (announcement_id, image_id) REFERENCES p32.course_announcement_images (announcement_id, image_id);

    CREATE FUNCTION p32.inherit_course_announcement_image()
      RETURNS TRIGGER LANGUAGE plpgsql
      SET search_path TO pg_catalog, pg_temp
    AS $inherit$
    BEGIN
      IF NEW.revision > 1 AND NEW.image_id IS NULL THEN
        SELECT previous.image_id INTO NEW.image_id
        FROM p32.course_announcement_revisions AS previous
        WHERE previous.announcement_id = NEW.announcement_id AND previous.revision = NEW.revision - 1;
      END IF;
      RETURN NEW;
    END;
    $inherit$;

    CREATE TRIGGER inherit_course_announcement_image
      BEFORE INSERT ON p32.course_announcement_revisions
      FOR EACH ROW EXECUTE FUNCTION p32.inherit_course_announcement_image();

    CREATE FUNCTION p32.write_course_announcement_image(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER, p_action TEXT, p_title TEXT, p_content TEXT,
      p_webp BYTEA, p_alt TEXT, p_remove BOOLEAN
    )
      RETURNS TABLE (outcome TEXT, announcement_id UUID, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $write$
    DECLARE
      saved RECORD;
      new_image UUID;
    BEGIN
      IF (p_webp IS NULL) <> (p_alt IS NULL)
        OR (p_webp IS NOT NULL AND (
          p_remove OR p_action NOT IN ('publish', 'edit') OR octet_length(p_webp) NOT BETWEEN 12 AND 3145728
          OR substring(p_webp FROM 1 FOR 4) <> decode('52494646', 'hex')
          OR substring(p_webp FROM 9 FOR 4) <> decode('57454250', 'hex')
          OR char_length(p_alt) NOT BETWEEN 1 AND 180 OR p_alt !~ '[^[:space:]]'
        ))
        OR (p_remove AND p_action <> 'edit') THEN
        RETURN QUERY SELECT 'invalid'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      SELECT * INTO saved FROM p32.write_course_announcement(
        p_actor, p_offering, p_id, p_revision, p_action, p_title, p_content
      );
      IF saved.outcome = 'saved' AND (p_webp IS NOT NULL OR p_remove) THEN
        IF p_webp IS NOT NULL THEN
          INSERT INTO p32.course_announcement_images AS image (announcement_id, alt, image_webp)
          VALUES (saved.announcement_id, p_alt, p_webp)
          RETURNING image.image_id INTO new_image;
        END IF;

        UPDATE p32.course_announcement_revisions AS entry
        SET image_id = new_image
        WHERE entry.announcement_id = saved.announcement_id AND entry.revision = saved.revision;
      END IF;
      RETURN QUERY SELECT saved.outcome, saved.announcement_id, saved.revision;
    END;
    $write$;

    CREATE FUNCTION p32.list_course_announcements_with_images(p_actor UUID, p_offering UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT CASE WHEN listing.page IS NULL THEN NULL ELSE jsonb_set(listing.page, '{announcements}', COALESCE((
        SELECT jsonb_agg(
          CASE WHEN image.image_id IS NOT NULL THEN item.value || jsonb_build_object('imageAlt', image.alt) ELSE item.value END
          ORDER BY item.ordinality
        )
        FROM jsonb_array_elements(listing.page->'announcements') WITH ORDINALITY AS item
        LEFT JOIN p32.course_announcement_revisions AS entry ON entry.announcement_id = (item.value->>'announcementId')::UUID
          AND entry.revision = (item.value->>'revision')::INTEGER
        LEFT JOIN p32.course_announcement_images AS image USING (announcement_id, image_id)
      ), '[]'::jsonb)) END
      FROM (SELECT p32.list_course_announcements(p_actor, p_offering, p_after) AS page) AS listing;
    $list$;

    CREATE FUNCTION p32.get_course_announcement_image(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER
    )
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $image$
      SELECT image.image_webp
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      JOIN p32.course_announcements AS announcement USING (course_offering_id)
      JOIN p32.course_announcement_revisions AS entry
        ON entry.announcement_id = announcement.announcement_id AND entry.revision = announcement.current_revision
      JOIN p32.course_announcement_images AS image ON image.announcement_id = entry.announcement_id AND image.image_id = entry.image_id
      WHERE announcement.course_offering_id = p_offering AND announcement.announcement_id = p_id
        AND entry.revision = p_revision AND (NOT announcement.archived OR scope.can_manage);
    $image$;

    REVOKE ALL ON FUNCTION p32.inherit_course_announcement_image(),
      p32.write_course_announcement_image(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA, TEXT, BOOLEAN),
      p32.list_course_announcements_with_images(UUID, UUID, UUID),
      p32.get_course_announcement_image(UUID, UUID, UUID, INTEGER)
      FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION
      p32.write_course_announcement_image(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA, TEXT, BOOLEAN),
      p32.list_course_announcements_with_images(UUID, UUID, UUID),
      p32.get_course_announcement_image(UUID, UUID, UUID, INTEGER)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.course_announcement_revisions, p32.course_announcement_images IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.course_announcement_images) THEN
        RAISE EXCEPTION 'Announcement images exist. Preserve them before removing the schema';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.get_course_announcement_image(UUID, UUID, UUID, INTEGER);
    DROP FUNCTION p32.list_course_announcements_with_images(UUID, UUID, UUID);
    DROP FUNCTION p32.write_course_announcement_image(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA, TEXT, BOOLEAN);
    DROP TRIGGER inherit_course_announcement_image ON p32.course_announcement_revisions;
    DROP FUNCTION p32.inherit_course_announcement_image();
    ALTER TABLE p32.course_announcement_revisions DROP COLUMN image_id;
    DROP TABLE p32.course_announcement_images;
  `)
}
