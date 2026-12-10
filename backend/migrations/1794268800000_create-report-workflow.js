export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.course_offerings (
      course_offering_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_code TEXT NOT NULL CHECK (btrim(course_code) <> ''),
      academic_year INTEGER NOT NULL CHECK (academic_year > 0),
      term_code TEXT NOT NULL CHECK (btrim(term_code) <> ''),
      UNIQUE (course_code, academic_year, term_code)
    );

    CREATE TABLE p32.projects (
      project_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      group_label TEXT NOT NULL CHECK (btrim(group_label) <> ''),
      UNIQUE (course_offering_id, group_label)
    );

    CREATE TABLE p32.project_participants (
      project_id UUID REFERENCES p32.projects (project_id),
      user_id UUID REFERENCES p32.users (user_id),
      relationship TEXT CHECK (relationship IN ('student', 'advisor')),
      PRIMARY KEY (project_id, user_id, relationship)
    );

    CREATE TABLE p32.course_manager_assignments (
      course_offering_id UUID REFERENCES p32.course_offerings (course_offering_id),
      user_id UUID REFERENCES p32.users (user_id),
      PRIMARY KEY (course_offering_id, user_id)
    );

    CREATE TABLE p32.report_rounds (
      project_id UUID REFERENCES p32.projects (project_id),
      round_number SMALLINT CHECK (round_number > 0),
      PRIMARY KEY (project_id, round_number)
    );

    CREATE TABLE p32.report_versions (
      project_id UUID,
      round_number SMALLINT,
      version_number INTEGER CHECK (version_number > 0),
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(submitted_at)),
      document_pdf BYTEA NOT NULL CHECK (octet_length(document_pdf) BETWEEN 9 AND 5242880),
      PRIMARY KEY (project_id, round_number, version_number),
      FOREIGN KEY (project_id, round_number)
        REFERENCES p32.report_rounds (project_id, round_number)
    );

    CREATE TABLE p32.report_reviews (
      project_id UUID,
      round_number SMALLINT,
      version_number INTEGER,
      review_stage TEXT CHECK (review_stage IN ('advisor', 'course_manager')),
      reviewed_by UUID NOT NULL REFERENCES p32.users (user_id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(reviewed_at)),
      decision TEXT NOT NULL CHECK (decision IN ('approved', 'changes_requested')),
      feedback TEXT,
      signature_evidence_ref TEXT,
      PRIMARY KEY (project_id, round_number, version_number, review_stage),
      FOREIGN KEY (project_id, round_number, version_number)
        REFERENCES p32.report_versions (project_id, round_number, version_number),
      CHECK (
        (review_stage = 'advisor' AND decision = 'approved'
          AND signature_evidence_ref IS NOT NULL AND btrim(signature_evidence_ref) <> '')
        OR
        ((review_stage <> 'advisor' OR decision <> 'approved') AND signature_evidence_ref IS NULL)
      )
    );

    REVOKE ALL ON TABLE
      p32.course_offerings, p32.projects, p32.project_participants, p32.course_manager_assignments,
      p32.report_rounds, p32.report_versions, p32.report_reviews
      FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.submit_first_report(p_actor UUID, p_project UUID, p_pdf BYTEA)
      RETURNS TEXT
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
      SET lock_timeout TO '2s'
    AS $submit$
    BEGIN
      IF p_pdf IS NULL OR octet_length(p_pdf) NOT BETWEEN 9 AND 5242880
        OR substring(p_pdf FROM 1 FOR 5) <> decode('255044462d', 'hex') THEN
        RETURN 'invalid_document';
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
        RETURN 'forbidden';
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

      IF NOT FOUND THEN
        RETURN 'advisor_unavailable';
      END IF;

      INSERT INTO p32.report_rounds (project_id, round_number)
      VALUES (p_project, 1)
      ON CONFLICT (project_id, round_number) DO NOTHING;

      INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, document_pdf)
      VALUES (p_project, 1, 1, p_actor, p_pdf)
      ON CONFLICT (project_id, round_number, version_number) DO NOTHING;

      IF FOUND THEN
        RETURN 'submitted';
      END IF;

      RETURN 'already_submitted';
    END;
    $submit$;

    REVOKE ALL ON FUNCTION p32.submit_first_report(UUID, UUID, BYTEA) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.submit_first_report(UUID, UUID, BYTEA) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.submit_first_report(UUID, UUID, BYTEA) RESTRICT;
    LOCK TABLE p32.course_offerings, p32.projects, p32.project_participants, p32.course_manager_assignments,
      p32.report_rounds, p32.report_versions, p32.report_reviews IN ACCESS EXCLUSIVE MODE;

    DO $migration$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.course_offerings) THEN
        RAISE EXCEPTION 'Refusing to drop non-empty report workflow tables';
      END IF;
    END;
    $migration$;

    DROP TABLE p32.report_reviews, p32.report_versions, p32.report_rounds,
      p32.course_manager_assignments, p32.project_participants, p32.projects, p32.course_offerings RESTRICT;
  `)
}
