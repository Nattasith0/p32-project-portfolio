export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.course_documents (
      document_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      current_revision INTEGER NOT NULL DEFAULT 1 CHECK (current_revision > 0),
      published_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      archived_at TIMESTAMPTZ,
      archived_by UUID REFERENCES p32.users (user_id),
      CHECK ((archived_at IS NULL) = (archived_by IS NULL))
    );

    CREATE INDEX course_documents_offering_idx
      ON p32.course_documents (course_offering_id, published_at DESC, document_id DESC);

    CREATE TABLE p32.course_document_revisions (
      document_id UUID REFERENCES p32.course_documents (document_id),
      revision INTEGER CHECK (revision > 0),
      title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120 AND title ~ '[^[:space:]]'),
      category TEXT NOT NULL CHECK (category IN ('guide', 'regulation', 'form')),
      pdf BYTEA NOT NULL CHECK (
        octet_length(pdf) BETWEEN 9 AND 5242880
        AND encode(substring(pdf FROM 1 FOR 9), 'hex') ~ '^255044462d(312e3[0-7]|322e30)(0a|0d)$'
      ),
      actor_user_id UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (document_id, revision)
    );

    ALTER TABLE p32.course_documents
      ADD CONSTRAINT course_documents_current_revision_fk
      FOREIGN KEY (document_id, current_revision)
      REFERENCES p32.course_document_revisions (document_id, revision)
      DEFERRABLE INITIALLY DEFERRED;

    REVOKE ALL ON TABLE p32.course_documents, p32.course_document_revisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.list_course_documents(p_actor UUID, p_offering UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT jsonb_build_object(
        'canManage', scope.can_manage,
        'documents', COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item."publishedAt" DESC, item."documentId" DESC)
          FROM (
            SELECT d.document_id AS "documentId", r.revision, r.title, r.category,
              d.archived_at IS NOT NULL AS archived, d.published_at AS "publishedAt",
              COALESCE(d.archived_at, r.recorded_at) AS "updatedAt"
            FROM p32.course_documents AS d
            JOIN p32.course_document_revisions AS r
              ON r.document_id = d.document_id AND r.revision = d.current_revision
            WHERE d.course_offering_id = p_offering
              AND (scope.can_manage OR d.archived_at IS NULL)
              AND (p_after IS NULL OR (d.published_at, d.document_id) < (
                SELECT cursor.published_at, cursor.document_id
                FROM p32.course_documents AS cursor
                WHERE cursor.document_id = p_after AND cursor.course_offering_id = p_offering
              ))
            ORDER BY d.published_at DESC, d.document_id DESC LIMIT 21
          ) AS item
        ), '[]'::jsonb)
      )
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      WHERE scope.course_offering_id = p_offering;
    $list$;

    CREATE FUNCTION p32.get_course_document_pdf(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER
    )
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT r.pdf
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      JOIN p32.course_documents AS d USING (course_offering_id)
      JOIN p32.course_document_revisions AS r
        ON r.document_id = d.document_id AND r.revision = d.current_revision
      WHERE d.course_offering_id = p_offering AND d.document_id = p_id
        AND d.current_revision = p_revision AND d.archived_at IS NULL;
    $get$;

    CREATE FUNCTION p32.write_course_document(
      p_actor UUID, p_offering UUID, p_id UUID, p_revision INTEGER, p_action TEXT,
      p_title TEXT, p_category TEXT, p_pdf BYTEA
    )
      RETURNS TABLE (outcome TEXT, document_id UUID, revision INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    DECLARE
      target_id UUID;
      target_revision INTEGER;
      archived_at_value TIMESTAMPTZ;
    BEGIN
      IF p_action IS NULL OR p_action NOT IN ('publish', 'replace', 'archive')
        OR (p_action = 'publish' AND (p_id IS NOT NULL OR p_revision IS NOT NULL))
        OR (p_action <> 'publish' AND (p_id IS NULL OR p_revision IS NULL OR p_revision < 1))
        OR (p_action = 'archive' AND (p_title IS NOT NULL OR p_category IS NOT NULL OR p_pdf IS NOT NULL))
        OR (p_action <> 'archive' AND (
          p_title IS NULL OR char_length(p_title) NOT BETWEEN 1 AND 120 OR p_title !~ '[^[:space:]]'
          OR p_category IS NULL OR p_category NOT IN ('guide', 'regulation', 'form')
          OR p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
          OR encode(substring(p_pdf FROM 1 FOR 9), 'hex') !~ '^255044462d(312e3[0-7]|322e30)(0a|0d)$'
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
        INSERT INTO p32.course_documents AS d (course_offering_id)
        VALUES (p_offering) RETURNING d.document_id, d.current_revision INTO target_id, target_revision;
      ELSE
        SELECT d.document_id, d.current_revision, d.archived_at
        INTO target_id, target_revision, archived_at_value
        FROM p32.course_documents AS d
        WHERE d.document_id = p_id AND d.course_offering_id = p_offering
        FOR UPDATE;

        IF NOT FOUND OR NOT EXISTS (
          SELECT 1 FROM p32.course_content_scope(p_actor, p_offering) AS scope
          WHERE scope.course_offering_id = p_offering AND scope.can_manage
        ) THEN
          RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
          RETURN;
        END IF;

        IF archived_at_value IS NOT NULL OR target_revision <> p_revision OR
          (p_action = 'replace' AND target_revision = 2147483647) THEN
          RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
          RETURN;
        END IF;

        IF p_action = 'archive' THEN
          UPDATE p32.course_documents AS d
          SET archived_at = clock_timestamp(), archived_by = p_actor
          WHERE d.document_id = target_id;
          RETURN QUERY SELECT 'saved'::TEXT, target_id, target_revision;
          RETURN;
        END IF;

        target_revision := target_revision + 1;
        UPDATE p32.course_documents AS d SET current_revision = target_revision
        WHERE d.document_id = target_id;
      END IF;

      INSERT INTO p32.course_document_revisions (document_id, revision, title, category, pdf, actor_user_id)
      VALUES (target_id, target_revision, p_title, p_category, p_pdf, p_actor);
      RETURN QUERY SELECT 'saved'::TEXT, target_id, target_revision;
    END;
    $write$;

    REVOKE ALL ON FUNCTION
      p32.list_course_documents(UUID, UUID, UUID),
      p32.get_course_document_pdf(UUID, UUID, UUID, INTEGER),
      p32.write_course_document(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA)
    FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION
      p32.list_course_documents(UUID, UUID, UUID),
      p32.get_course_document_pdf(UUID, UUID, UUID, INTEGER),
      p32.write_course_document(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA)
    TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.write_course_document(UUID, UUID, UUID, INTEGER, TEXT, TEXT, TEXT, BYTEA);
    DROP FUNCTION p32.get_course_document_pdf(UUID, UUID, UUID, INTEGER);
    DROP FUNCTION p32.list_course_documents(UUID, UUID, UUID);
    ALTER TABLE p32.course_documents DROP CONSTRAINT course_documents_current_revision_fk;
    DROP TABLE p32.course_document_revisions, p32.course_documents;
  `)
}
