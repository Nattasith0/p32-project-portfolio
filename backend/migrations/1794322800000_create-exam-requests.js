export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_requests (
      request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number > 0),
      title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(submitted_at)),
      form_pdf BYTEA NOT NULL CHECK (octet_length(form_pdf) BETWEEN 9 AND 5242880),
      manuscript_pdf BYTEA NOT NULL CHECK (octet_length(manuscript_pdf) BETWEEN 9 AND 5242880),
      supporting_pdf BYTEA NOT NULL CHECK (octet_length(supporting_pdf) BETWEEN 9 AND 5242880),
      UNIQUE (project_id, version_number)
    );

    REVOKE ALL ON TABLE p32.exam_requests FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.submit_exam_request(p_actor UUID, p_project UUID, p_title TEXT,
      p_form BYTEA, p_manuscript BYTEA, p_supporting BYTEA)
      RETURNS TABLE (outcome TEXT, saved_id UUID)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE new_id UUID;
    BEGIN
      INSERT INTO p32.exam_requests AS req (
        project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf
      )
      SELECT scope.project_id, p_title, p_actor, p_form, p_manuscript, p_supporting
      FROM p32.continuation_projects(p_actor, 'student', p_project) AS scope
      WHERE scope.project_id = p_project
      ON CONFLICT (project_id, version_number) DO NOTHING
      RETURNING req.request_id INTO new_id;

      IF FOUND THEN
        RETURN QUERY SELECT 'saved'::TEXT, new_id;
      ELSIF EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project) AS scope
        WHERE scope.project_id = p_project
      ) THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID;
      ELSE
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID;
      END IF;
    END;
    $submit$;

    CREATE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          'submitted' AS status
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        WHERE p_after IS NULL OR (req.submitted_at, req.request_id) < (
          SELECT cursor.submitted_at, cursor.request_id
          FROM p32.exam_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after
        )
        ORDER BY req.submitted_at DESC, req.request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "submittedAt" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    CREATE FUNCTION p32.get_exam_request_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_file TEXT)
      RETURNS BYTEA
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $file$
      SELECT CASE p_file WHEN 'form' THEN req.form_pdf
        WHEN 'manuscript' THEN req.manuscript_pdf WHEN 'supporting' THEN req.supporting_pdf END
      FROM p32.exam_requests AS req
      JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request;
    $file$;

    REVOKE ALL ON FUNCTION
      p32.submit_exam_request(UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA),
      p32.list_exam_requests(UUID, TEXT, UUID, UUID),
      p32.get_exam_request_pdf(UUID, TEXT, UUID, TEXT)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.submit_exam_request(UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA),
      p32.list_exam_requests(UUID, TEXT, UUID, UUID),
      p32.get_exam_request_pdf(UUID, TEXT, UUID, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_requests IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_requests) THEN
        RAISE EXCEPTION 'Exam requests exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_exam_request_pdf(UUID, TEXT, UUID, TEXT);
    DROP FUNCTION p32.list_exam_requests(UUID, TEXT, UUID, UUID);
    DROP FUNCTION p32.submit_exam_request(UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA);
    DROP TABLE p32.exam_requests RESTRICT;
  `)
}
