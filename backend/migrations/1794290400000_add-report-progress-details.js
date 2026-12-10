export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.report_versions
      ADD COLUMN progress_summary TEXT,
      ADD COLUMN next_steps TEXT,
      ADD CONSTRAINT report_versions_progress_valid CHECK (
        (progress_summary IS NULL AND next_steps IS NULL)
        OR (
          progress_summary IS NOT NULL AND next_steps IS NOT NULL
          AND char_length(progress_summary) BETWEEN 1 AND 2000
          AND char_length(next_steps) BETWEEN 1 AND 2000
          AND progress_summary ~ '[^[:space:]]' AND next_steps ~ '[^[:space:]]'
        )
      );

    CREATE FUNCTION p32.submit_report_with_progress(
      p_actor UUID, p_project UUID, p_previous_version INTEGER, p_pdf BYTEA,
      p_progress_summary TEXT, p_next_steps TEXT
    )
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE
      v_outcome TEXT;
    BEGIN
      IF p_progress_summary IS NULL OR p_next_steps IS NULL
        OR char_length(p_progress_summary) NOT BETWEEN 1 AND 2000
        OR char_length(p_next_steps) NOT BETWEEN 1 AND 2000
        OR p_progress_summary !~ '[^[:space:]]' OR p_next_steps !~ '[^[:space:]]' THEN
        RETURN 'invalid_progress';
      END IF;

      IF p_previous_version = 0 THEN
        v_outcome := p32.submit_first_report(p_actor, p_project, p_pdf);
      ELSE
        v_outcome := p32.submit_report_revision(p_actor, p_project, p_previous_version, p_pdf);
      END IF;

      IF v_outcome = 'submitted' THEN
        UPDATE p32.report_versions
        SET progress_summary = p_progress_summary, next_steps = p_next_steps
        WHERE project_id = p_project AND round_number = 1 AND version_number = p_previous_version + 1;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Submitted report version missing';
        END IF;
      END IF;

      RETURN v_outcome;
    END;
    $submit$;

    CREATE FUNCTION p32.get_student_latest_report_with_progress(p_actor UUID, p_project UUID)
      RETURNS TABLE (
        version_number INTEGER, submitted_at TIMESTAMPTZ, advisor_decision TEXT, advisor_feedback TEXT,
        progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $latest$
      SELECT report.*, version.progress_summary, version.next_steps
      FROM p32.get_student_latest_report(p_actor, p_project) AS report
      JOIN p32.report_versions AS version ON version.project_id = p_project
        AND version.round_number = 1 AND version.version_number = report.version_number;
    $latest$;

    CREATE FUNCTION p32.list_advisor_report_queue_with_progress(p_actor UUID, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, submitted_at TIMESTAMPTZ,
        progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT report.*, version.progress_summary, version.next_steps
      FROM p32.list_advisor_report_queue(p_actor, p_after) AS report
      JOIN p32.report_versions AS version ON version.project_id = report.project_id
        AND version.round_number = 1 AND version.version_number = report.version_number
      ORDER BY report.project_id;
    $queue$;

    CREATE FUNCTION p32.list_course_manager_reports_with_progress(p_actor UUID, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, approved_at TIMESTAMPTZ,
        reviewed_at TIMESTAMPTZ, review_feedback TEXT, progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT report.*, version.progress_summary, version.next_steps
      FROM p32.list_course_manager_report_reviews(p_actor, p_after) AS report
      JOIN p32.report_versions AS version ON version.project_id = report.project_id
        AND version.round_number = 1 AND version.version_number = report.version_number
      ORDER BY report.project_id;
    $queue$;

    REVOKE ALL ON FUNCTION
      p32.submit_report_with_progress(UUID, UUID, INTEGER, BYTEA, TEXT, TEXT),
      p32.get_student_latest_report_with_progress(UUID, UUID),
      p32.list_advisor_report_queue_with_progress(UUID, UUID),
      p32.list_course_manager_reports_with_progress(UUID, UUID)
      FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION
      p32.submit_report_with_progress(UUID, UUID, INTEGER, BYTEA, TEXT, TEXT),
      p32.get_student_latest_report_with_progress(UUID, UUID),
      p32.list_advisor_report_queue_with_progress(UUID, UUID),
      p32.list_course_manager_reports_with_progress(UUID, UUID)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_versions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_versions WHERE progress_summary IS NOT NULL) THEN
        RAISE EXCEPTION 'Report progress exists. Preserve it before dropping these columns';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.list_course_manager_reports_with_progress(UUID, UUID);
    DROP FUNCTION p32.list_advisor_report_queue_with_progress(UUID, UUID);
    DROP FUNCTION p32.get_student_latest_report_with_progress(UUID, UUID);
    DROP FUNCTION p32.submit_report_with_progress(UUID, UUID, INTEGER, BYTEA, TEXT, TEXT);
    ALTER TABLE p32.report_versions
      DROP CONSTRAINT report_versions_progress_valid,
      DROP COLUMN progress_summary,
      DROP COLUMN next_steps;
  `)
}
