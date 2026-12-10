export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.portfolio_attachments (
      owner_id UUID NOT NULL,
      project_id UUID NOT NULL,
      pdf BYTEA NOT NULL CHECK (
        octet_length(pdf) BETWEEN 9 AND 5242880
        AND substring(pdf FROM 1 FOR 5) = decode('255044462d', 'hex')
      ),
      rights_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (owner_id, project_id),
      FOREIGN KEY (owner_id, project_id) REFERENCES p32.portfolio_drafts (owner_id, project_id)
    );

    REVOKE ALL ON TABLE p32.portfolio_attachments FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.get_portfolio_attachment(p_actor UUID, p_project UUID, p_include_pdf BOOLEAN)
      RETURNS TABLE (pdf BYTEA) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT CASE WHEN p_include_pdf THEN attachment.pdf END
      FROM p32.portfolio_attachments AS attachment
      WHERE attachment.owner_id = p_actor AND attachment.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project));
    $read$;

    CREATE FUNCTION p32.set_portfolio_attachment(
      p_actor UUID, p_project UUID, p_revision INTEGER, p_pdf BYTEA, p_rights_confirmed BOOLEAN
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project)
      ) THEN RETURN 'not_found'; END IF;

      IF p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 2147483646
        OR (p_pdf IS NOT NULL AND (
          p_rights_confirmed IS DISTINCT FROM TRUE OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
          OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex')
        ))
      THEN RETURN 'invalid'; END IF;

      PERFORM 1 FROM p32.portfolio_drafts
      WHERE owner_id = p_actor AND project_id = p_project AND revision = p_revision
      FOR UPDATE;
      IF NOT FOUND THEN RETURN 'conflict'; END IF;

      IF p_pdf IS NULL THEN
        DELETE FROM p32.portfolio_attachments WHERE owner_id = p_actor AND project_id = p_project;
        IF NOT FOUND THEN RETURN 'saved'; END IF;
      ELSE
        INSERT INTO p32.portfolio_attachments (owner_id, project_id, pdf)
        VALUES (p_actor, p_project, p_pdf)
        ON CONFLICT (owner_id, project_id) DO UPDATE
        SET pdf = EXCLUDED.pdf, rights_confirmed_at = EXCLUDED.rights_confirmed_at;
      END IF;

      UPDATE p32.portfolio_drafts SET revision = revision + 1, updated_at = clock_timestamp()
      WHERE owner_id = p_actor AND project_id = p_project;
      RETURN 'saved';
    END;
    $write$;

    REVOKE ALL ON FUNCTION p32.get_portfolio_attachment(UUID, UUID, BOOLEAN),
      p32.set_portfolio_attachment(UUID, UUID, INTEGER, BYTEA, BOOLEAN) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_portfolio_attachment(UUID, UUID, BOOLEAN),
      p32.set_portfolio_attachment(UUID, UUID, INTEGER, BYTEA, BOOLEAN) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.portfolio_drafts, p32.portfolio_attachments IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.portfolio_attachments) THEN
        RAISE EXCEPTION 'Portfolio attachments exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_portfolio_attachment(UUID, UUID, BOOLEAN),
      p32.set_portfolio_attachment(UUID, UUID, INTEGER, BYTEA, BOOLEAN);
    DROP TABLE p32.portfolio_attachments RESTRICT;
  `)
}
