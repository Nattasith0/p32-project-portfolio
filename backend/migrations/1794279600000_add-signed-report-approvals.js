export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.report_approval_documents (
      evidence_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL,
      round_number SMALLINT NOT NULL,
      version_number INTEGER NOT NULL,
      review_stage TEXT NOT NULL DEFAULT 'advisor' CHECK (review_stage = 'advisor'),
      original_pdf_sha256 BYTEA NOT NULL CHECK (octet_length(original_pdf_sha256) = 32),
      signed_pdf BYTEA NOT NULL CHECK (octet_length(signed_pdf) BETWEEN 9 AND 5242880),
      signed_pdf_sha256 BYTEA GENERATED ALWAYS AS (sha256(signed_pdf)) STORED,
      UNIQUE (project_id, round_number, version_number),
      FOREIGN KEY (project_id, round_number, version_number, review_stage)
        REFERENCES p32.report_reviews (project_id, round_number, version_number, review_stage),
      CHECK (signed_pdf_sha256 <> original_pdf_sha256)
    );

    REVOKE ALL ON TABLE p32.report_approval_documents FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.approve_report_with_pdf(p_actor UUID, p_project UUID, p_version INTEGER, p_signed_pdf BYTEA)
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

      PERFORM 1 FROM p32.report_rounds
      WHERE project_id = p_project AND round_number = 1
      FOR UPDATE;

      SELECT version_number, sha256(document_pdf) INTO latest_version, original_hash
      FROM p32.report_versions
      WHERE project_id = p_project AND round_number = 1
      ORDER BY version_number DESC
      LIMIT 1;

      IF NOT FOUND THEN
        RETURN 'not_found';
      END IF;

      IF p_version IS DISTINCT FROM latest_version OR EXISTS (
        SELECT 1 FROM p32.report_reviews
        WHERE project_id = p_project AND round_number = 1
          AND version_number = latest_version AND review_stage = 'advisor'
      ) THEN
        RETURN 'not_pending';
      END IF;

      IF sha256(p_signed_pdf) = original_hash THEN
        RETURN 'unchanged_document';
      END IF;

      INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, decision, signature_evidence_ref)
      VALUES (p_project, 1, p_version, 'advisor', p_actor, 'approved', evidence::TEXT);

      INSERT INTO p32.report_approval_documents
        (evidence_id, project_id, round_number, version_number, original_pdf_sha256, signed_pdf)
      VALUES (evidence, p_project, 1, p_version, original_hash, p_signed_pdf);

      RETURN 'approved';
    END;
    $approve$;

    CREATE FUNCTION p32.signed_reports_for_course_manager(p_actor UUID, p_project UUID, p_after UUID)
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
        WHERE v.project_id = project.project_id AND v.round_number = 1
        ORDER BY v.version_number DESC
        LIMIT 1
      ) AS version ON TRUE
      JOIN p32.report_reviews AS review
        ON review.project_id = project.project_id AND review.round_number = 1
        AND review.version_number = version.version_number AND review.review_stage = 'advisor'
        AND review.decision = 'approved'
      JOIN p32.report_approval_documents AS evidence
        ON evidence.project_id = review.project_id AND evidence.round_number = review.round_number
        AND evidence.version_number = review.version_number
        AND evidence.evidence_id::TEXT = review.signature_evidence_ref
      WHERE assignment.user_id = p_actor AND manager.is_active AND manager.email_verified_at IS NOT NULL
        AND (p_project IS NULL OR project.project_id = p_project)
        AND (p_after IS NULL OR project.project_id > p_after);
    $signed$;

    CREATE FUNCTION p32.list_course_manager_signed_reports(p_actor UUID, p_after UUID)
      RETURNS TABLE (project_id UUID, group_label TEXT, version_number INTEGER, approved_at TIMESTAMPTZ)
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT report.project_id, report.group_label, report.version_number, report.approved_at
      FROM p32.signed_reports_for_course_manager(p_actor, NULL, p_after) AS report
      ORDER BY report.project_id
      LIMIT 21;
    $list$;

    CREATE FUNCTION p32.get_course_manager_signed_pdf(p_actor UUID, p_project UUID, p_version INTEGER)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $download$
      SELECT evidence.signed_pdf
      FROM p32.signed_reports_for_course_manager(p_actor, p_project, NULL) AS report
      JOIN p32.report_approval_documents AS evidence USING (evidence_id)
      WHERE report.project_id = p_project AND report.version_number = p_version;
    $download$;

    REVOKE ALL ON FUNCTION p32.signed_reports_for_course_manager(UUID, UUID, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION
      p32.approve_report_with_pdf(UUID, UUID, INTEGER, BYTEA),
      p32.list_course_manager_signed_reports(UUID, UUID),
      p32.get_course_manager_signed_pdf(UUID, UUID, INTEGER)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.approve_report_with_pdf(UUID, UUID, INTEGER, BYTEA),
      p32.list_course_manager_signed_reports(UUID, UUID),
      p32.get_course_manager_signed_pdf(UUID, UUID, INTEGER)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_approval_documents IN ACCESS EXCLUSIVE MODE;

    DO $migration$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_approval_documents) THEN
        RAISE EXCEPTION 'Refusing to drop non-empty report approval documents';
      END IF;
    END;
    $migration$;

    DROP FUNCTION p32.get_course_manager_signed_pdf(UUID, UUID, INTEGER) RESTRICT;
    DROP FUNCTION p32.list_course_manager_signed_reports(UUID, UUID) RESTRICT;
    DROP FUNCTION p32.signed_reports_for_course_manager(UUID, UUID, UUID) RESTRICT;
    DROP FUNCTION p32.approve_report_with_pdf(UUID, UUID, INTEGER, BYTEA) RESTRICT;
    DROP TABLE p32.report_approval_documents RESTRICT;
  `)
}
