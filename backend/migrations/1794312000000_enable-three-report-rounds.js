export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.report_rounds
      ADD CONSTRAINT report_rounds_supported CHECK (round_number BETWEEN 1 AND 3);

    CREATE FUNCTION p32.submit_report_for_round(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_previous_version INTEGER, p_pdf BYTEA,
      p_progress_summary TEXT, p_next_steps TEXT
    )
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $submit$
    DECLARE
      latest_version INTEGER;
      advisor_available BOOLEAN;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 THEN
        RETURN 'not_found';
      END IF;

      IF p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
      END IF;

      IF (p_progress_summary IS NOT NULL OR p_next_steps IS NOT NULL) AND (
        p_progress_summary IS NULL OR p_next_steps IS NULL
        OR char_length(p_progress_summary) NOT BETWEEN 1 AND 2000
        OR char_length(p_next_steps) NOT BETWEEN 1 AND 2000
        OR p_progress_summary !~ '[^[:space:]]' OR p_next_steps !~ '[^[:space:]]'
      ) THEN
        RETURN 'invalid_progress';
      END IF;

      -- Keep the membership and active roles stable until the submission commits.
      PERFORM 1
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role ON student_role.user_id = student.user_id
      WHERE member.project_id = p_project AND member.relationship = 'student'
        AND member.user_id = p_actor AND student_role.role_code = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
      FOR SHARE OF member, student, student_role;

      IF NOT FOUND THEN
        RETURN CASE WHEN p_previous_version = 0 THEN 'forbidden' ELSE 'not_found' END;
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

      IF p_previous_version = 0 THEN
        IF NOT advisor_available THEN
          RETURN 'advisor_unavailable';
        END IF;

        INSERT INTO p32.report_rounds (project_id, round_number)
        VALUES (p_project, p_round)
        ON CONFLICT (project_id, round_number) DO NOTHING;

        INSERT INTO p32.report_versions (
          project_id, round_number, version_number, submitted_by, document_pdf, progress_summary, next_steps
        )
        VALUES (p_project, p_round, 1, p_actor, p_pdf, p_progress_summary, p_next_steps)
        ON CONFLICT (project_id, round_number, version_number) DO NOTHING;

        RETURN CASE WHEN FOUND THEN 'submitted' ELSE 'already_submitted' END;
      END IF;

      -- The advisor uses the same round lock when saving a review.
      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = p_round
      FOR UPDATE;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      SELECT max(version_number) INTO latest_version FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round;

      IF latest_version IS NULL THEN
        RETURN 'not_found';
      END IF;

      IF p_previous_version IS DISTINCT FROM latest_version OR latest_version = 2147483647
        OR NOT EXISTS (
          SELECT 1 FROM p32.report_reviews AS review
          WHERE review.project_id = p_project AND review.round_number = p_round
            AND review.version_number = latest_version AND review.review_stage = 'advisor'
            AND review.decision = 'changes_requested'
        ) THEN
        RETURN 'not_revisable';
      END IF;

      IF NOT advisor_available THEN
        RETURN 'advisor_unavailable';
      END IF;

      INSERT INTO p32.report_versions (
        project_id, round_number, version_number, submitted_by, document_pdf, progress_summary, next_steps
      )
      VALUES (p_project, p_round, latest_version + 1, p_actor, p_pdf, p_progress_summary, p_next_steps);

      RETURN 'submitted';
    END;
    $submit$;

    CREATE FUNCTION p32.get_student_latest_report_with_progress(p_actor UUID, p_project UUID, p_round SMALLINT)
      RETURNS TABLE (
        version_number INTEGER,
        submitted_at TIMESTAMPTZ,
        advisor_decision TEXT,
        advisor_feedback TEXT, progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $latest$
      SELECT version.version_number, version.submitted_at, review.decision, review.feedback,
        version.progress_summary, version.next_steps
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS student_role
        ON student_role.user_id = student.user_id AND student_role.role_code = 'student'
      JOIN LATERAL (
        SELECT v.version_number, v.submitted_at, v.progress_summary, v.next_steps
        FROM p32.report_versions AS v
        WHERE v.project_id = member.project_id AND v.round_number = p_round
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = member.project_id AND review.round_number = p_round
        AND review.version_number = version.version_number AND review.review_stage = 'advisor'
      WHERE p_round BETWEEN 1 AND 3 AND member.project_id = p_project AND member.user_id = p_actor
        AND member.relationship = 'student' AND student.is_active AND student.email_verified_at IS NOT NULL;
    $latest$;

    CREATE FUNCTION p32.pending_advisor_reports(p_actor UUID, p_project UUID, p_round SMALLINT, p_after UUID)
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
        WHERE v.project_id = project.project_id AND v.round_number = p_round
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      WHERE p_round BETWEEN 1 AND 3 AND assignment.user_id = p_actor AND assignment.relationship = 'advisor'
        AND advisor.is_active AND advisor.email_verified_at IS NOT NULL
        AND (p_project IS NULL OR project.project_id = p_project)
        AND (p_after IS NULL OR project.project_id > p_after)
        AND NOT EXISTS (
          SELECT 1 FROM p32.report_reviews AS review
          WHERE review.project_id = project.project_id AND review.round_number = p_round
            AND review.version_number = version.version_number AND review.review_stage = 'advisor'
        );
    $pending$;

    CREATE FUNCTION p32.list_advisor_report_queue_with_progress(p_actor UUID, p_round SMALLINT, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, submitted_at TIMESTAMPTZ,
        progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT report.*, version.progress_summary, version.next_steps
      FROM (
        SELECT * FROM p32.pending_advisor_reports(p_actor, NULL, p_round, p_after)
        ORDER BY project_id LIMIT 21
      ) AS report
      JOIN p32.report_versions AS version
        ON version.project_id = report.project_id AND version.round_number = p_round
        AND version.version_number = report.version_number
      ORDER BY report.project_id;
    $queue$;

    CREATE FUNCTION p32.get_advisor_report_pdf(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $download$
      SELECT version.document_pdf
      FROM p32.pending_advisor_reports(p_actor, p_project, p_round, NULL) AS pending
      JOIN p32.report_versions AS version
        ON version.project_id = pending.project_id AND version.round_number = p_round
        AND version.version_number = pending.version_number
      WHERE pending.project_id = p_project AND pending.version_number = p_version;
    $download$;

    CREATE FUNCTION p32.return_advisor_report(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER, p_feedback TEXT)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $review$
    DECLARE
      latest_version INTEGER;
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 THEN
        RETURN 'not_found';
      END IF;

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
      WHERE project_id = p_project AND round_number = p_round
      FOR UPDATE;

      SELECT max(version_number) INTO latest_version FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round;

      IF latest_version IS NULL THEN
        RETURN 'not_found';
      END IF;

      IF p_version IS DISTINCT FROM latest_version THEN
        RETURN 'not_pending';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, feedback)
      VALUES (p_project, p_round, p_version, 'advisor', p_actor, 'changes_requested', p_feedback)
      ON CONFLICT (project_id, round_number, version_number, review_stage) DO NOTHING;

      IF NOT FOUND THEN
        RETURN 'not_pending';
      END IF;

      RETURN 'returned';
    END;
    $review$;

    CREATE FUNCTION p32.approve_report_with_pdf(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER, p_signed_pdf BYTEA)
      RETURNS TEXT
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $approve$
    DECLARE
      latest_version INTEGER;
      original_hash BYTEA;
      evidence UUID := gen_random_uuid();
    BEGIN
      IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 3 THEN
        RETURN 'not_found';
      END IF;

      IF p_signed_pdf IS NULL OR octet_length(p_signed_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_signed_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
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

      -- Serialize approvals for the project before comparing signed file digests across rounds.
      PERFORM 1 FROM p32.projects WHERE project_id = p_project FOR NO KEY UPDATE;

      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = p_round
      FOR UPDATE;

      SELECT version_number, sha256(document_pdf) INTO latest_version, original_hash
      FROM p32.report_versions
      WHERE project_id = p_project AND round_number = p_round
      ORDER BY version_number DESC
      LIMIT 1;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      IF p_version IS DISTINCT FROM latest_version OR EXISTS (
        SELECT 1 FROM p32.report_reviews
        WHERE project_id = p_project AND round_number = p_round
          AND version_number = latest_version AND review_stage = 'advisor'
      ) THEN
        RETURN 'not_pending';
      END IF;

      IF sha256(p_signed_pdf) = original_hash THEN
        RETURN 'unchanged_document';
      END IF;

      IF EXISTS (
        SELECT 1 FROM p32.report_approval_documents
        WHERE project_id = p_project AND signed_pdf_sha256 = sha256(p_signed_pdf)
      ) THEN
        RETURN 'reused_document';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, signature_evidence_ref)
      VALUES (p_project, p_round, p_version, 'advisor', p_actor, 'approved', evidence::TEXT);

      INSERT INTO p32.report_approval_documents
        (evidence_id, project_id, round_number, version_number, original_pdf_sha256, signed_pdf)
      VALUES (evidence, p_project, p_round, p_version, original_hash, p_signed_pdf);

      RETURN 'approved';
    END;
    $approve$;

    CREATE FUNCTION p32.signed_reports_for_course_manager(p_actor UUID, p_project UUID, p_round SMALLINT, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, approved_at TIMESTAMPTZ, evidence_id UUID
      )
      LANGUAGE sql STABLE
      SET search_path TO pg_catalog, pg_temp
    AS $signed$
      SELECT project.project_id, project.group_label, version.version_number, review.reviewed_at, evidence.evidence_id
      FROM p32.course_manager_assignments AS assignment
      JOIN p32.users AS manager ON manager.user_id = assignment.user_id
      JOIN p32.user_roles AS role ON role.user_id = manager.user_id AND role.role_code = 'course_manager'
      JOIN p32.projects AS project ON project.course_offering_id = assignment.course_offering_id
      JOIN LATERAL (
        SELECT v.version_number FROM p32.report_versions AS v
        WHERE v.project_id = project.project_id AND v.round_number = p_round
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      JOIN p32.report_reviews AS review
        ON review.project_id = project.project_id AND review.round_number = p_round
        AND review.version_number = version.version_number AND review.review_stage = 'advisor'
        AND review.decision = 'approved'
      JOIN p32.report_approval_documents AS evidence
        ON evidence.project_id = review.project_id AND evidence.round_number = review.round_number
        AND evidence.version_number = review.version_number
        AND evidence.evidence_id::TEXT = review.signature_evidence_ref
      WHERE p_round BETWEEN 1 AND 3 AND assignment.user_id = p_actor AND manager.is_active AND manager.email_verified_at IS NOT NULL
        AND (p_project IS NULL OR project.project_id = p_project)
        AND (p_after IS NULL OR project.project_id > p_after);
    $signed$;

    CREATE FUNCTION p32.list_course_manager_reports_with_progress(p_actor UUID, p_round SMALLINT, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, version_number INTEGER, approved_at TIMESTAMPTZ,
        reviewed_at TIMESTAMPTZ, review_feedback TEXT, progress_summary TEXT, next_steps TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT report.project_id, report.group_label, report.version_number, report.approved_at,
        review.reviewed_at, review.feedback, version.progress_summary, version.next_steps
      FROM (
        SELECT * FROM p32.signed_reports_for_course_manager(p_actor, NULL, p_round, p_after)
        ORDER BY project_id LIMIT 21
      ) AS report
      JOIN p32.report_versions AS version
        ON version.project_id = report.project_id AND version.round_number = p_round
        AND version.version_number = report.version_number
      LEFT JOIN p32.report_reviews AS review
        ON review.project_id = report.project_id AND review.round_number = p_round
        AND review.version_number = report.version_number AND review.review_stage = 'course_manager'
      ORDER BY report.project_id;
    $queue$;

    CREATE FUNCTION p32.get_course_manager_signed_pdf(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $download$
      SELECT evidence.signed_pdf
      FROM p32.signed_reports_for_course_manager(p_actor, p_project, p_round, NULL) AS report
      JOIN p32.report_approval_documents AS evidence USING (evidence_id)
      WHERE report.project_id = p_project AND report.version_number = p_version;
    $download$;

    CREATE FUNCTION p32.record_course_manager_report_review(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER, p_feedback TEXT)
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
      WHERE project_id = p_project AND round_number = p_round
      FOR UPDATE;

      IF NOT EXISTS (
        SELECT 1 FROM p32.signed_reports_for_course_manager(p_actor, p_project, p_round, NULL) AS report
        WHERE report.version_number = p_version
      ) THEN
        RETURN 'not_found';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, feedback)
      VALUES (p_project, p_round, p_version, 'course_manager', p_actor, 'reviewed', p_feedback)
      ON CONFLICT (project_id, round_number, version_number, review_stage) DO NOTHING;

      IF NOT FOUND THEN
        RETURN 'already_reviewed';
      END IF;

      RETURN 'reviewed';
    END;
    $review$;

    REVOKE ALL ON FUNCTION
      p32.submit_report_for_round(UUID, UUID, SMALLINT, INTEGER, BYTEA, TEXT, TEXT),
      p32.get_student_latest_report_with_progress(UUID, UUID, SMALLINT),
      p32.pending_advisor_reports(UUID, UUID, SMALLINT, UUID),
      p32.list_advisor_report_queue_with_progress(UUID, SMALLINT, UUID),
      p32.get_advisor_report_pdf(UUID, UUID, SMALLINT, INTEGER),
      p32.return_advisor_report(UUID, UUID, SMALLINT, INTEGER, TEXT),
      p32.approve_report_with_pdf(UUID, UUID, SMALLINT, INTEGER, BYTEA),
      p32.signed_reports_for_course_manager(UUID, UUID, SMALLINT, UUID),
      p32.list_course_manager_reports_with_progress(UUID, SMALLINT, UUID),
      p32.get_course_manager_signed_pdf(UUID, UUID, SMALLINT, INTEGER),
      p32.record_course_manager_report_review(UUID, UUID, SMALLINT, INTEGER, TEXT)
      FROM PUBLIC, p32_app;

    GRANT EXECUTE ON FUNCTION
      p32.submit_report_for_round(UUID, UUID, SMALLINT, INTEGER, BYTEA, TEXT, TEXT),
      p32.get_student_latest_report_with_progress(UUID, UUID, SMALLINT),
      p32.list_advisor_report_queue_with_progress(UUID, SMALLINT, UUID),
      p32.get_advisor_report_pdf(UUID, UUID, SMALLINT, INTEGER),
      p32.return_advisor_report(UUID, UUID, SMALLINT, INTEGER, TEXT),
      p32.approve_report_with_pdf(UUID, UUID, SMALLINT, INTEGER, BYTEA),
      p32.list_course_manager_reports_with_progress(UUID, SMALLINT, UUID),
      p32.get_course_manager_signed_pdf(UUID, UUID, SMALLINT, INTEGER),
      p32.record_course_manager_report_review(UUID, UUID, SMALLINT, INTEGER, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_rounds IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_rounds WHERE round_number > 1) THEN
        RAISE EXCEPTION 'Later report rounds exist. Preserve them before reverting round support';
      END IF;
    END;
    $guard$;

    DROP FUNCTION p32.record_course_manager_report_review(UUID, UUID, SMALLINT, INTEGER, TEXT);
    DROP FUNCTION p32.get_course_manager_signed_pdf(UUID, UUID, SMALLINT, INTEGER);
    DROP FUNCTION p32.list_course_manager_reports_with_progress(UUID, SMALLINT, UUID);
    DROP FUNCTION p32.signed_reports_for_course_manager(UUID, UUID, SMALLINT, UUID);
    DROP FUNCTION p32.approve_report_with_pdf(UUID, UUID, SMALLINT, INTEGER, BYTEA);
    DROP FUNCTION p32.return_advisor_report(UUID, UUID, SMALLINT, INTEGER, TEXT);
    DROP FUNCTION p32.get_advisor_report_pdf(UUID, UUID, SMALLINT, INTEGER);
    DROP FUNCTION p32.list_advisor_report_queue_with_progress(UUID, SMALLINT, UUID);
    DROP FUNCTION p32.pending_advisor_reports(UUID, UUID, SMALLINT, UUID);
    DROP FUNCTION p32.get_student_latest_report_with_progress(UUID, UUID, SMALLINT);
    DROP FUNCTION p32.submit_report_for_round(UUID, UUID, SMALLINT, INTEGER, BYTEA, TEXT, TEXT);
    ALTER TABLE p32.report_rounds DROP CONSTRAINT report_rounds_supported;
  `)
}
