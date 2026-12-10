export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.report_reviews
      DROP CONSTRAINT report_reviews_decision_check,
      ADD CONSTRAINT report_reviews_decision_check CHECK (
        decision IN ('approved', 'changes_requested')
        OR (review_stage = 'course_manager' AND decision = 'reviewed')
      );

    CREATE FUNCTION p32.list_course_manager_report_reviews(p_actor UUID, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, approved_at TIMESTAMPTZ,
        reviewed_at TIMESTAMPTZ, review_feedback TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT report.project_id, report.group_label, report.version_number, report.approved_at,
        review.reviewed_at, review.feedback
      FROM p32.list_course_manager_signed_reports(p_actor, p_after) AS report
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = report.project_id AND review.round_number = 1
        AND review.version_number = report.version_number AND review.review_stage = 'course_manager'
      ORDER BY report.project_id;
    $list$;

    CREATE FUNCTION p32.record_course_manager_report_review(p_actor UUID, p_project UUID, p_version INTEGER, p_feedback TEXT)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $review$
    BEGIN
      IF p_feedback IS NOT NULL AND (
        char_length(p_feedback) NOT BETWEEN 1 AND 2000 OR p_feedback !~ '[^[:space:]]'
      ) THEN
        RETURN 'invalid_feedback';
      END IF;

      PERFORM 1
      FROM p32.projects AS project
      JOIN p32.course_manager_assignments AS assignment
        ON assignment.course_offering_id = project.course_offering_id
      JOIN p32.users AS manager ON manager.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = manager.user_id AND role.role_code = 'course_manager'
      WHERE project.project_id = p_project AND assignment.user_id = p_actor
        AND manager.is_active AND manager.email_verified_at IS NOT NULL
      FOR SHARE OF assignment, manager, role, project;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = 1
      FOR UPDATE;

      IF NOT EXISTS (
        SELECT 1 FROM p32.signed_reports_for_course_manager(p_actor, p_project, NULL) AS report
        WHERE report.version_number = p_version
      ) THEN
        RETURN 'not_found';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, feedback)
      VALUES (p_project, 1, p_version, 'course_manager', p_actor, 'reviewed', p_feedback)
      ON CONFLICT (project_id, round_number, version_number, review_stage) DO NOTHING;

      IF NOT FOUND THEN
        RETURN 'already_reviewed';
      END IF;

      RETURN 'reviewed';
    END;
    $review$;

    REVOKE ALL ON FUNCTION
      p32.list_course_manager_report_reviews(UUID, UUID),
      p32.record_course_manager_report_review(UUID, UUID, INTEGER, TEXT)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.list_course_manager_report_reviews(UUID, UUID),
      p32.record_course_manager_report_review(UUID, UUID, INTEGER, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_reviews IN ACCESS EXCLUSIVE MODE;

    DO $migration$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_reviews WHERE decision = 'reviewed') THEN
        RAISE EXCEPTION 'Refusing to remove course manager review support while review history exists';
      END IF;
    END;
    $migration$;

    DROP FUNCTION p32.record_course_manager_report_review(UUID, UUID, INTEGER, TEXT) RESTRICT;
    DROP FUNCTION p32.list_course_manager_report_reviews(UUID, UUID) RESTRICT;

    ALTER TABLE p32.report_reviews
      DROP CONSTRAINT report_reviews_decision_check,
      ADD CONSTRAINT report_reviews_decision_check CHECK (decision IN ('approved', 'changes_requested'));
  `)
}
