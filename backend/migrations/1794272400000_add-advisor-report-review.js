export function up(pgm) {
  pgm.sql(`
    CREATE INDEX project_participants_user_relationship_idx
      ON p32.project_participants (user_id, relationship, project_id);

    CREATE FUNCTION p32.pending_advisor_reports(p_actor UUID, p_project UUID, p_after UUID)
      RETURNS TABLE (project_id UUID, group_label TEXT, version_number INTEGER, submitted_at TIMESTAMPTZ)
      LANGUAGE sql STABLE
      SET search_path TO pg_catalog, pg_temp
    AS $pending$
      SELECT project.project_id, project.group_label, version.version_number, version.submitted_at
      FROM p32.project_participants AS assignment
      JOIN p32.users AS advisor ON advisor.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = advisor.user_id AND role.role_code = 'advisor'
      JOIN p32.projects AS project ON project.project_id = assignment.project_id
      JOIN LATERAL (
        SELECT v.version_number, v.submitted_at
        FROM p32.report_versions AS v
        WHERE v.project_id = project.project_id AND v.round_number = 1
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      WHERE assignment.user_id = p_actor AND assignment.relationship = 'advisor'
        AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
        AND (p_project IS NULL OR project.project_id = p_project)
        AND (p_after IS NULL OR project.project_id > p_after)
        AND NOT EXISTS (
          SELECT 1 FROM p32.report_reviews AS review
          WHERE review.project_id = project.project_id AND review.round_number = 1
            AND review.version_number = version.version_number AND review.review_stage = 'advisor'
        );
    $pending$;

    CREATE FUNCTION p32.list_advisor_report_queue(p_actor UUID, p_after UUID)
      RETURNS TABLE (project_id UUID, group_label TEXT, version_number INTEGER, submitted_at TIMESTAMPTZ)
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT * FROM p32.pending_advisor_reports(p_actor, NULL, p_after)
      ORDER BY project_id
      LIMIT 21;
    $list$;

    CREATE FUNCTION p32.get_advisor_report_pdf(p_actor UUID, p_project UUID, p_version INTEGER)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $download$
      SELECT version.document_pdf
      FROM p32.pending_advisor_reports(p_actor, p_project, NULL) AS pending
      JOIN p32.report_versions AS version
        ON version.project_id = pending.project_id AND version.round_number = 1
        AND version.version_number = pending.version_number
      WHERE pending.project_id = p_project AND pending.version_number = p_version;
    $download$;

    CREATE FUNCTION p32.return_advisor_report(p_actor UUID, p_project UUID, p_version INTEGER, p_feedback TEXT)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $review$
    DECLARE
      latest_version INTEGER;
    BEGIN
      IF p_feedback IS NULL OR char_length(p_feedback) NOT BETWEEN 1 AND 2000
        OR p_feedback !~ '[^[:space:]]' THEN
        RETURN 'invalid_feedback';
      END IF;

      PERFORM 1
      FROM p32.project_participants AS assignment
      JOIN p32.users AS advisor ON advisor.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = advisor.user_id AND role.role_code = 'advisor'
      WHERE assignment.user_id = p_actor AND assignment.project_id = p_project
        AND assignment.relationship = 'advisor' AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, advisor, role;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      -- Keep version changes and reviews for this round serialized.
      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = 1
      FOR UPDATE;

      SELECT max(version_number) INTO latest_version FROM p32.report_versions
      WHERE project_id = p_project AND round_number = 1;

      IF latest_version IS NULL THEN
        RETURN 'not_found';
      END IF;

      IF p_version IS DISTINCT FROM latest_version THEN
        RETURN 'not_pending';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, feedback)
      VALUES (p_project, 1, p_version, 'advisor', p_actor, 'changes_requested', p_feedback)
      ON CONFLICT (project_id, round_number, version_number, review_stage) DO NOTHING;

      IF NOT FOUND THEN
        RETURN 'not_pending';
      END IF;

      RETURN 'returned';
    END;
    $review$;

    REVOKE ALL ON FUNCTION p32.pending_advisor_reports(UUID, UUID, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION
      p32.list_advisor_report_queue(UUID, UUID),
      p32.get_advisor_report_pdf(UUID, UUID, INTEGER),
      p32.return_advisor_report(UUID, UUID, INTEGER, TEXT)
      FROM PUBLIC, p32_app;

    GRANT EXECUTE ON FUNCTION
      p32.list_advisor_report_queue(UUID, UUID),
      p32.get_advisor_report_pdf(UUID, UUID, INTEGER),
      p32.return_advisor_report(UUID, UUID, INTEGER, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.return_advisor_report(UUID, UUID, INTEGER, TEXT) RESTRICT;
    DROP FUNCTION p32.get_advisor_report_pdf(UUID, UUID, INTEGER) RESTRICT;
    DROP FUNCTION p32.list_advisor_report_queue(UUID, UUID) RESTRICT;
    DROP FUNCTION p32.pending_advisor_reports(UUID, UUID, UUID) RESTRICT;
    DROP INDEX p32.project_participants_user_relationship_idx;
  `)
}
