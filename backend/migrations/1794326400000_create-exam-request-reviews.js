export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_document_reviews (
      request_id UUID PRIMARY KEY REFERENCES p32.exam_requests (request_id),
      outcome TEXT NOT NULL CHECK (outcome IN ('documents_complete', 'changes_requested')),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(recorded_at)),
      UNIQUE (request_id, outcome)
    );

    CREATE TABLE p32.exam_eligibility_decisions (
      request_id UUID PRIMARY KEY,
      document_outcome TEXT NOT NULL DEFAULT 'documents_complete' CHECK (document_outcome = 'documents_complete'),
      FOREIGN KEY (request_id, document_outcome) REFERENCES p32.exam_document_reviews (request_id, outcome),
      outcome TEXT NOT NULL CHECK (outcome IN ('eligible', 'ineligible')),
      authority TEXT NOT NULL CHECK (char_length(btrim(authority)) BETWEEN 1 AND 200),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp() CHECK (isfinite(recorded_at)),
      evidence_pdf BYTEA NOT NULL CHECK (octet_length(evidence_pdf) BETWEEN 9 AND 5242880)
    );

    REVOKE ALL ON TABLE p32.exam_document_reviews, p32.exam_eligibility_decisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.record_exam_document_review(p_actor UUID, p_request UUID, p_outcome TEXT, p_note TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $review$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request
      ) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      VALUES (p_request, p_outcome, p_note, p_actor)
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $review$;

    CREATE FUNCTION p32.record_exam_eligibility(
      p_actor UUID, p_request UUID, p_outcome TEXT, p_authority TEXT, p_note TEXT, p_pdf BYTEA
    )
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $decision$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request
      ) THEN RETURN 'not_found'; END IF;

      INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      SELECT review.request_id, p_outcome, p_authority, p_note, p_actor, p_pdf
      FROM p32.exam_document_reviews AS review
      WHERE review.request_id = p_request AND review.outcome = 'documents_complete'
      ON CONFLICT (request_id) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $decision$;

    CREATE FUNCTION p32.get_exam_eligibility_pdf(p_actor UUID, p_role TEXT, p_request UUID)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $evidence$
      SELECT decision.evidence_pdf
      FROM p32.exam_eligibility_decisions AS decision
      JOIN p32.exam_requests AS req USING (request_id)
      JOIN LATERAL p32.continuation_projects(p_actor, p_role, req.project_id) AS scope USING (project_id)
      WHERE req.request_id = p_request;
    $evidence$;

    CREATE FUNCTION p32.revise_exam_request(
      p_actor UUID, p_project UUID, p_previous UUID, p_title TEXT, p_form BYTEA, p_manuscript BYTEA, p_supporting BYTEA
    )
      RETURNS TABLE (outcome TEXT, saved_id UUID, saved_version INTEGER)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $revision$
    DECLARE
      latest RECORD;
      new_id UUID;
      new_version INTEGER;
    BEGIN
      PERFORM project.project_id FROM p32.projects AS project
      JOIN p32.continuation_projects(p_actor, 'student', p_project) AS scope USING (project_id)
      WHERE project.project_id = p_project FOR UPDATE OF project;
      IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'student', p_project) AS scope
        WHERE scope.project_id = p_project
      ) THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      SELECT req.request_id, req.version_number, review.outcome INTO latest
      FROM p32.exam_requests AS req LEFT JOIN p32.exam_document_reviews AS review USING (request_id)
      WHERE req.project_id = p_project ORDER BY req.version_number DESC LIMIT 1;
      IF latest.request_id IS NULL OR latest.request_id IS DISTINCT FROM p_previous OR
        latest.outcome IS DISTINCT FROM 'changes_requested' THEN
        RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID, NULL::INTEGER;
        RETURN;
      END IF;

      INSERT INTO p32.exam_requests AS req (
        project_id, version_number, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf
      ) VALUES (p_project, latest.version_number + 1, p_title, p_actor, p_form, p_manuscript, p_supporting)
      RETURNING req.request_id, req.version_number INTO new_id, new_version;
      RETURN QUERY SELECT 'saved'::TEXT, new_id, new_version;
    END;
    $revision$;

    CREATE OR REPLACE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      WITH allowed_projects AS (
        SELECT project_id FROM p32.continuation_projects(p_actor, p_role, p_project)
      ), page AS (
        SELECT req.request_id AS "requestId", req.project_id AS "projectId", project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.term_code AS "termCode", offering.academic_year AS "academicYear",
          req.version_number AS "versionNumber", req.title, req.submitted_at AS "submittedAt",
          COALESCE(eligibility.outcome, review.outcome, 'submitted') AS status,
          CASE WHEN review.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', review.outcome, 'note', review.note, 'recordedAt', review.recorded_at
          ) END AS "documentReview",
          CASE WHEN eligibility.request_id IS NOT NULL THEN jsonb_build_object(
            'outcome', eligibility.outcome, 'note', eligibility.note, 'authority', eligibility.authority,
            'recordedAt', eligibility.recorded_at
          ) END AS "eligibility"
        FROM allowed_projects AS allowed
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project USING (project_id)
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        LEFT JOIN p32.exam_document_reviews AS review USING (request_id)
        LEFT JOIN p32.exam_eligibility_decisions AS eligibility USING (request_id)
        WHERE p_after IS NULL OR (req.submitted_at, req.version_number, req.request_id) < (
          SELECT cursor.submitted_at, cursor.version_number, cursor.request_id
          FROM p32.exam_requests AS cursor JOIN allowed_projects USING (project_id)
          WHERE cursor.request_id = p_after
        )
        ORDER BY req.submitted_at DESC, req.version_number DESC, req.request_id DESC LIMIT 21
      )
      SELECT CASE WHEN p_project IS NOT NULL AND NOT EXISTS (SELECT 1 FROM allowed_projects) THEN NULL
        ELSE COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY "submittedAt" DESC, "versionNumber" DESC, "requestId" DESC) FROM page), '[]'::JSONB)
      END;
    $list$;

    REVOKE ALL ON FUNCTION
      p32.record_exam_document_review(UUID, UUID, TEXT, TEXT),
      p32.record_exam_eligibility(UUID, UUID, TEXT, TEXT, TEXT, BYTEA),
      p32.get_exam_eligibility_pdf(UUID, TEXT, UUID),
      p32.revise_exam_request(UUID, UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION
      p32.record_exam_document_review(UUID, UUID, TEXT, TEXT),
      p32.record_exam_eligibility(UUID, UUID, TEXT, TEXT, TEXT, BYTEA),
      p32.get_exam_eligibility_pdf(UUID, TEXT, UUID),
      p32.revise_exam_request(UUID, UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_requests, p32.exam_document_reviews, p32.exam_eligibility_decisions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_document_reviews) THEN
        RAISE EXCEPTION 'Exam reviews exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    CREATE OR REPLACE FUNCTION p32.list_exam_requests(p_actor UUID, p_role TEXT, p_project UUID, p_after UUID)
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

    DROP FUNCTION p32.revise_exam_request(UUID, UUID, UUID, TEXT, BYTEA, BYTEA, BYTEA);
    DROP FUNCTION p32.get_exam_eligibility_pdf(UUID, TEXT, UUID);
    DROP FUNCTION p32.record_exam_eligibility(UUID, UUID, TEXT, TEXT, TEXT, BYTEA);
    DROP FUNCTION p32.record_exam_document_review(UUID, UUID, TEXT, TEXT);
    DROP TABLE p32.exam_eligibility_decisions, p32.exam_document_reviews RESTRICT;
  `)
}
