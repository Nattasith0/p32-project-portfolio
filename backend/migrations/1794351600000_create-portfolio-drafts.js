export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.portfolio_drafts (
      owner_id UUID NOT NULL REFERENCES p32.users (user_id),
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
      title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
      summary TEXT NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 1 AND 2000),
      contribution TEXT NOT NULL CHECK (char_length(btrim(contribution)) BETWEEN 1 AND 1000),
      skills TEXT[] NOT NULL CHECK (cardinality(skills) BETWEEN 1 AND 10),
      collaborators TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      CHECK (collaborators IS NULL OR char_length(btrim(collaborators)) BETWEEN 1 AND 500),
      PRIMARY KEY (owner_id, project_id)
    );

    REVOKE ALL ON TABLE p32.portfolio_drafts FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.get_portfolio_draft(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object('draft', (
        SELECT jsonb_build_object('revision', d.revision, 'title', d.title, 'summary', d.summary,
          'contribution', d.contribution, 'skills', d.skills, 'collaborators', d.collaborators, 'updatedAt', d.updated_at)
        FROM p32.portfolio_drafts AS d WHERE d.owner_id = p_actor AND d.project_id = p_project
      ))
      WHERE p_project IS NOT NULL
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project));
    $read$;

    CREATE FUNCTION p32.save_portfolio_draft(p_actor UUID, p_project UUID, p_revision INTEGER, p_title TEXT,
      p_summary TEXT, p_contribution TEXT, p_skills TEXT[], p_collaborators TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $save$
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project)
      ) THEN RETURN 'not_found'; END IF;

      IF p_revision IS NULL OR p_revision < 0 OR p_title IS NULL OR char_length(btrim(p_title)) NOT BETWEEN 1 AND 200
        OR p_summary IS NULL OR char_length(btrim(p_summary)) NOT BETWEEN 1 AND 2000
        OR p_contribution IS NULL OR char_length(btrim(p_contribution)) NOT BETWEEN 1 AND 1000
        OR COALESCE(cardinality(p_skills), 0) NOT BETWEEN 1 AND 10 OR array_ndims(p_skills) <> 1
        OR EXISTS (SELECT 1 FROM unnest(p_skills) AS skill(value) WHERE value IS NULL OR char_length(btrim(value)) NOT BETWEEN 1 AND 60)
        OR EXISTS (SELECT 1 FROM unnest(p_skills) AS skill(value) GROUP BY lower(btrim(value)) HAVING count(*) > 1)
        OR (p_collaborators IS NOT NULL AND char_length(btrim(p_collaborators)) NOT BETWEEN 1 AND 500)
      THEN RETURN 'invalid'; END IF;

      IF p_revision = 0 THEN
        INSERT INTO p32.portfolio_drafts (owner_id, project_id, title, summary, contribution, skills, collaborators)
        VALUES (p_actor, p_project, p_title, p_summary, p_contribution, p_skills, p_collaborators)
        ON CONFLICT (owner_id, project_id) DO NOTHING;
      ELSE
        UPDATE p32.portfolio_drafts
        SET title = p_title, summary = p_summary, contribution = p_contribution, skills = p_skills,
          collaborators = p_collaborators, revision = revision + 1, updated_at = clock_timestamp()
        WHERE owner_id = p_actor AND project_id = p_project AND revision = p_revision;
      END IF;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $save$;

    REVOKE ALL ON FUNCTION p32.get_portfolio_draft(UUID, UUID),
      p32.save_portfolio_draft(UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT[], TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_portfolio_draft(UUID, UUID),
      p32.save_portfolio_draft(UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT[], TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.portfolio_drafts IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.portfolio_drafts) THEN
        RAISE EXCEPTION 'Portfolio drafts exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_portfolio_draft(UUID, UUID),
      p32.save_portfolio_draft(UUID, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT[], TEXT);
    DROP TABLE p32.portfolio_drafts RESTRICT;
  `)
}
