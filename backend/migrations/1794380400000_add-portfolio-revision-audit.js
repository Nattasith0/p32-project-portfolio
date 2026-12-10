export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.portfolio_attachments
      ADD COLUMN pdf_sha256 BYTEA GENERATED ALWAYS AS (sha256(pdf)) STORED;

    CREATE TABLE p32.portfolio_revision_audit (
      owner_id UUID NOT NULL REFERENCES p32.users (user_id),
      project_id UUID NOT NULL,
      revision INTEGER NOT NULL CHECK (revision > 0),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      content_changed BOOLEAN NOT NULL,
      show_in_preview BOOLEAN NOT NULL,
      share_work BOOLEAN NOT NULL,
      share_file BOOLEAN NOT NULL,
      attachment_sha256 BYTEA CHECK (octet_length(attachment_sha256) = 32),
      attachment_bytes INTEGER CHECK (attachment_bytes BETWEEN 9 AND 5242880),
      attachment_confirmed_at TIMESTAMPTZ,
      PRIMARY KEY (owner_id, project_id, revision),
      CHECK ((attachment_sha256 IS NULL) = (attachment_bytes IS NULL)),
      CHECK ((attachment_sha256 IS NULL) = (attachment_confirmed_at IS NULL)),
      CHECK (NOT share_file OR (share_work AND attachment_sha256 IS NOT NULL))
    );

    REVOKE ALL ON TABLE p32.portfolio_revision_audit FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.record_portfolio_revision_audit()
      RETURNS TRIGGER LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $audit$
    DECLARE
      changed BOOLEAN := TRUE;
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        IF NEW.revision = OLD.revision THEN RETURN NEW; END IF;
        changed := ROW(OLD.title, OLD.summary, OLD.contribution, OLD.skills, OLD.collaborators)
          IS DISTINCT FROM ROW(NEW.title, NEW.summary, NEW.contribution, NEW.skills, NEW.collaborators);
      END IF;

      INSERT INTO p32.portfolio_revision_audit (
        owner_id, project_id, revision, content_changed, show_in_preview, share_work, share_file,
        attachment_sha256, attachment_bytes, attachment_confirmed_at
      )
      SELECT NEW.owner_id, NEW.project_id, NEW.revision, changed, NEW.show_in_preview, NEW.share_work,
        NEW.share_work AND COALESCE(attachment.share_file, FALSE),
        attachment.pdf_sha256, octet_length(attachment.pdf), attachment.rights_confirmed_at
      FROM (VALUES (1)) AS snapshot(row_id)
      LEFT JOIN p32.portfolio_attachments AS attachment
        ON attachment.owner_id = NEW.owner_id AND attachment.project_id = NEW.project_id;
      RETURN NEW;
    END;
    $audit$;

    REVOKE ALL ON FUNCTION p32.record_portfolio_revision_audit() FROM PUBLIC, p32_app;
    CREATE TRIGGER portfolio_record_revision_audit
      AFTER INSERT OR UPDATE OF revision ON p32.portfolio_drafts
      FOR EACH ROW EXECUTE FUNCTION p32.record_portfolio_revision_audit();
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.portfolio_drafts, p32.portfolio_attachments IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.portfolio_revision_audit) THEN
        RAISE EXCEPTION 'Portfolio history exists. Preserve it before reverting';
      END IF;
    END;
    $guard$;
    DROP TRIGGER portfolio_record_revision_audit ON p32.portfolio_drafts;
    DROP FUNCTION p32.record_portfolio_revision_audit();
    DROP TABLE p32.portfolio_revision_audit;
    ALTER TABLE p32.portfolio_attachments DROP COLUMN pdf_sha256;
  `)
}
