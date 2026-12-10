export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.get_student_latest_report(p_actor UUID, p_project UUID)
      RETURNS TABLE (
        version_number INTEGER,
        submitted_at TIMESTAMPTZ,
        advisor_decision TEXT,
        advisor_feedback TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $latest$
      SELECT version.version_number, version.submitted_at, review.decision, review.feedback
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role
        ON student_role.user_id = student.user_id AND student_role.role_code = 'student'
      JOIN LATERAL (
        SELECT v.version_number, v.submitted_at
        FROM p32.report_versions AS v
        WHERE v.project_id = member.project_id AND v.round_number = 1
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = member.project_id AND review.round_number = 1
        AND review.version_number = version.version_number AND review.review_stage = 'advisor'
      WHERE member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL;
    $latest$;

    CREATE FUNCTION p32.submit_report_revision(p_actor UUID, p_project UUID, p_previous_version INTEGER, p_pdf BYTEA)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $revise$
    DECLARE
      latest_version INTEGER;
      advisor_available BOOLEAN;
    BEGIN
      IF p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
      END IF;

      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role ON student_role.user_id = student.user_id
      WHERE member.project_id = p_project AND member.relationship = 'student'
        AND member.user_id = p_actor AND student_role.role_code = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
      FOR SHARE OF member, student, student_role;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      PERFORM 1
      FROM p32.project_participants AS assignment
      JOIN p32.users AS advisor ON advisor.user_id = assignment.user_id
      JOIN p32.user_roles AS advisor_role ON advisor_role.user_id = advisor.user_id
      WHERE assignment.project_id = p_project AND assignment.relationship = 'advisor'
        AND advisor_role.role_code = 'advisor'
        AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
      ORDER BY advisor.user_id
      LIMIT 1
      FOR SHARE OF assignment, advisor, advisor_role;

      advisor_available := FOUND;

      -- The advisor uses the same round lock when saving a review.
      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = 1
      FOR UPDATE;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      SELECT max(version_number) INTO latest_version FROM p32.report_versions
      WHERE project_id = p_project AND round_number = 1;

      IF latest_version IS NULL THEN
        RETURN 'not_found';
      END IF;

      IF p_previous_version IS DISTINCT FROM latest_version OR latest_version = 2147483647
        OR NOT EXISTS (
          SELECT 1 FROM p32.report_reviews AS review
          WHERE review.project_id = p_project AND review.round_number = 1
            AND review.version_number = latest_version AND review.review_stage = 'advisor'
            AND review.decision = 'changes_requested'
        ) THEN
        RETURN 'not_revisable';
      END IF;

      IF NOT advisor_available THEN
        RETURN 'advisor_unavailable';
      END IF;

      INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, document_pdf)
      VALUES (p_project, 1, latest_version + 1, p_actor, p_pdf);

      RETURN 'submitted';
    END;
    $revise$;

    REVOKE ALL ON FUNCTION
      p32.get_student_latest_report(UUID, UUID),
      p32.submit_report_revision(UUID, UUID, INTEGER, BYTEA)
      FROM PUBLIC, p32_app;

    GRANT EXECUTE ON FUNCTION
      p32.get_student_latest_report(UUID, UUID),
      p32.submit_report_revision(UUID, UUID, INTEGER, BYTEA)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.submit_report_revision(UUID, UUID, INTEGER, BYTEA) RESTRICT;
    DROP FUNCTION p32.get_student_latest_report(UUID, UUID) RESTRICT;
  `)
}
