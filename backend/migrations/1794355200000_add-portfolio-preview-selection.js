export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.portfolio_drafts ADD COLUMN show_in_preview BOOLEAN NOT NULL DEFAULT FALSE;

    CREATE FUNCTION p32.get_portfolio_editor_draft(p_actor UUID, p_project UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $draft$
      SELECT jsonb_build_object('draft', (
        SELECT jsonb_build_object('revision', d.revision, 'title', d.title, 'summary', d.summary,
          'contribution', d.contribution, 'skills', d.skills, 'collaborators', d.collaborators,
          'updatedAt', d.updated_at, 'showInPreview', d.show_in_preview)
        FROM p32.portfolio_drafts AS d WHERE d.owner_id = p_actor AND d.project_id = p_project
      ))
      WHERE p_project IS NOT NULL
        AND EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project));
    $draft$;

    CREATE FUNCTION p32.list_portfolio_projects(p_actor UUID, p_after UUID, p_selected_only BOOLEAN)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "projectId"), '[]'::JSONB)
      FROM (
        SELECT project.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear",
          offering.term_code AS "termCode", CASE WHEN draft.revision IS NOT NULL THEN
            jsonb_build_object('revision', draft.revision, 'title', draft.title, 'summary', draft.summary,
              'contribution', draft.contribution, 'skills', draft.skills, 'collaborators', draft.collaborators,
              'updatedAt', draft.updated_at, 'showInPreview', draft.show_in_preview)
          END AS draft
        FROM p32.continuation_projects(p_actor, 'student', NULL) AS scope
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        LEFT JOIN p32.portfolio_drafts AS draft ON draft.project_id = project.project_id AND draft.owner_id = p_actor
        WHERE (p_after IS NULL OR project.project_id > p_after)
          AND (NOT p_selected_only OR draft.show_in_preview)
        ORDER BY project.project_id LIMIT 21
      ) AS page;
    $list$;

    CREATE FUNCTION p32.select_portfolio_project(p_actor UUID, p_project UUID, p_revision INTEGER, p_show BOOLEAN)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $select$
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project)
      ) THEN RETURN 'not_found'; END IF;
      IF p_revision IS NULL OR p_revision < 1 OR p_show IS NULL THEN RETURN 'invalid'; END IF;

      UPDATE p32.portfolio_drafts SET show_in_preview = p_show, revision = revision + 1
      WHERE owner_id = p_actor AND project_id = p_project AND revision = p_revision;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $select$;

    REVOKE ALL ON FUNCTION p32.get_portfolio_editor_draft(UUID, UUID), p32.list_portfolio_projects(UUID, UUID, BOOLEAN),
      p32.select_portfolio_project(UUID, UUID, INTEGER, BOOLEAN) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_portfolio_editor_draft(UUID, UUID), p32.list_portfolio_projects(UUID, UUID, BOOLEAN),
      p32.select_portfolio_project(UUID, UUID, INTEGER, BOOLEAN) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.portfolio_drafts IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.portfolio_drafts WHERE show_in_preview) THEN
        RAISE EXCEPTION 'Portfolio selections exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_portfolio_editor_draft(UUID, UUID), p32.list_portfolio_projects(UUID, UUID, BOOLEAN),
      p32.select_portfolio_project(UUID, UUID, INTEGER, BOOLEAN);
    ALTER TABLE p32.portfolio_drafts DROP COLUMN show_in_preview;
  `)
}
