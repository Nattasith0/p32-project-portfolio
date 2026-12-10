export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.portfolio_drafts ADD COLUMN share_work BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE p32.portfolio_attachments ADD COLUMN share_file BOOLEAN NOT NULL DEFAULT FALSE;

    CREATE FUNCTION p32.reset_portfolio_file_sharing()
      RETURNS TRIGGER LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $reset$
    BEGIN
      NEW.share_file := FALSE;
      RETURN NEW;
    END;
    $reset$;

    REVOKE ALL ON FUNCTION p32.reset_portfolio_file_sharing() FROM PUBLIC, p32_app;
    CREATE TRIGGER portfolio_reset_file_sharing BEFORE UPDATE OF pdf ON p32.portfolio_attachments
      FOR EACH ROW EXECUTE FUNCTION p32.reset_portfolio_file_sharing();

    CREATE FUNCTION p32.get_portfolio_sharing(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object(
        'shareWork', d.share_work, 'shareFile', d.share_work AND COALESCE(a.share_file, FALSE),
        'hasAttachment', a.owner_id IS NOT NULL
      )
      FROM p32.portfolio_drafts AS d
      LEFT JOIN p32.portfolio_attachments AS a USING (owner_id, project_id)
      WHERE d.owner_id = p_actor AND d.project_id = p_project
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project));
    $read$;

    CREATE FUNCTION p32.set_portfolio_sharing(
      p_actor UUID, p_project UUID, p_revision INTEGER, p_share_work BOOLEAN, p_share_file BOOLEAN
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $write$
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project)
      ) THEN RETURN 'not_found'; END IF;

      IF p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 2147483646
        OR p_share_work IS NULL OR p_share_file IS NULL OR (p_share_file AND NOT p_share_work)
      THEN RETURN 'invalid'; END IF;

      PERFORM 1 FROM p32.portfolio_drafts
      WHERE owner_id = p_actor AND project_id = p_project AND revision = p_revision
      FOR UPDATE;
      IF NOT FOUND THEN RETURN 'conflict'; END IF;

      UPDATE p32.portfolio_attachments SET share_file = p_share_file
      WHERE owner_id = p_actor AND project_id = p_project;
      IF p_share_file AND NOT FOUND THEN RETURN 'invalid'; END IF;

      UPDATE p32.portfolio_drafts SET share_work = p_share_work, revision = revision + 1, updated_at = clock_timestamp()
      WHERE owner_id = p_actor AND project_id = p_project;
      RETURN 'saved';
    END;
    $write$;

    REVOKE ALL ON FUNCTION p32.get_portfolio_sharing(UUID, UUID),
      p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_portfolio_sharing(UUID, UUID),
      p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.portfolio_drafts, p32.portfolio_attachments IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.portfolio_drafts WHERE share_work)
        OR EXISTS (SELECT 1 FROM p32.portfolio_attachments WHERE share_file)
      THEN RAISE EXCEPTION 'Portfolio sharing preferences exist. Preserve them before reverting'; END IF;
    END;
    $guard$;
    DROP TRIGGER portfolio_reset_file_sharing ON p32.portfolio_attachments;
    DROP FUNCTION p32.reset_portfolio_file_sharing(), p32.get_portfolio_sharing(UUID, UUID),
      p32.set_portfolio_sharing(UUID, UUID, INTEGER, BOOLEAN, BOOLEAN);
    ALTER TABLE p32.portfolio_attachments DROP COLUMN share_file;
    ALTER TABLE p32.portfolio_drafts DROP COLUMN share_work;
  `)
}
