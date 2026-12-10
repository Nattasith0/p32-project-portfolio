function submitThesis(withBindingDecisions) {
  const returnedByManager = withBindingDecisions ? ` OR EXISTS (
        SELECT 1 FROM p32.thesis_binding_decisions
        WHERE request_id = p_request AND version = latest AND outcome = 'changes_required'
      )` : ''
  return `
    CREATE OR REPLACE FUNCTION p32.submit_thesis(p_actor UUID, p_request UUID, p_previous INTEGER, p_pdf BYTEA)
      RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE latest INTEGER;
    BEGIN
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN NULL; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN NULL; END IF;

      SELECT COALESCE(max(version), 0) INTO latest FROM p32.thesis_versions WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM latest OR (latest > 0 AND NOT (EXISTS (
        SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND version = latest AND NOT endorsed
      )${returnedByManager})) THEN RETURN 0; END IF;

      INSERT INTO p32.thesis_versions (request_id, version, submitted_by, pdf)
      VALUES (p_request, latest + 1, p_actor, p_pdf);
      RETURN latest + 1;
    END;
    $submit$;
  `
}

function getThesis(withBindingDecisions) {
  const fields = withBindingDecisions ? `,
            CASE WHEN binding.version IS NOT NULL THEN jsonb_build_object(
              'outcome', binding.outcome, 'note', binding.note, 'decidedAt', binding.decided_at, 'decider', decider.display_name
            ) END AS "bindingDecision"` : ''
  const joins = withBindingDecisions ? `
          LEFT JOIN p32.thesis_binding_decisions AS binding USING (request_id, version)
          LEFT JOIN p32.users AS decider ON decider.user_id = binding.decided_by` : ''
  const filter = withBindingDecisions ? ` AND (p_role <> 'course_manager' OR review.endorsed)` : ''
  const scope = withBindingDecisions ? ` OR (p_role = 'course_manager'
        AND p32.can_manage_thesis(p_actor, p_request) AND EXISTS (
          SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND endorsed
        ))` : ''
  return `
    CREATE OR REPLACE FUNCTION p32.get_thesis(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'checklist', (SELECT jsonb_agg(jsonb_build_object('itemNumber', item_number, 'label', label)
          ORDER BY item_number) FROM p32.thesis_checklist_v1()),
        'versions', COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY version DESC) FROM (
          SELECT v.version, v.submitted_at AS "submittedAt",
            CASE WHEN review.endorsed THEN 'endorsed' WHEN review.endorsed = FALSE THEN 'changes_required' ELSE 'pending' END AS status,
            account.display_name AS reviewer, review.reviewed_at AS "reviewedAt",
            review.checklist_revision AS "checklistRevision", review.checks${fields}
          FROM p32.thesis_versions AS v
          LEFT JOIN p32.thesis_reviews AS review USING (request_id, version)
          LEFT JOIN p32.users AS account ON account.user_id = review.reviewed_by${joins}
          WHERE v.request_id = p_request AND (p_before IS NULL OR v.version < p_before)${filter}
          ORDER BY v.version DESC LIMIT 11
        ) AS page), '[]'::JSONB)
      )
      WHERE p32.can_access_thesis(p_actor, p_role, p_request)${scope};
    $get$;
  `
}

function getThesisPdf(withBindingDecisions) {
  const scope = withBindingDecisions ? ` OR (
          p_role = 'course_manager' AND p32.can_manage_thesis(p_actor, p_request) AND EXISTS (
            SELECT 1 FROM p32.thesis_reviews AS review
            WHERE review.request_id = v.request_id AND review.version = v.version AND review.endorsed
          )
        )` : ''
  return `
    CREATE OR REPLACE FUNCTION p32.get_thesis_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_version INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT v.pdf FROM p32.thesis_versions AS v
      WHERE v.request_id = p_request AND v.version = p_version
        AND (p32.can_access_thesis(p_actor, p_role, p_request)${scope});
    $pdf$;
  `
}

export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.thesis_binding_decisions (
      request_id UUID NOT NULL,
      version INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'changes_required')),
      note TEXT CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      CHECK (outcome = 'approved' OR note IS NOT NULL),
      decided_by UUID NOT NULL REFERENCES p32.users (user_id),
      decided_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (request_id, version),
      FOREIGN KEY (request_id, version) REFERENCES p32.thesis_reviews (request_id, version)
    );
    REVOKE ALL ON TABLE p32.thesis_binding_decisions FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.can_manage_thesis(p_actor UUID, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN LATERAL p32.continuation_projects(p_actor, 'course_manager', req.project_id) AS scope USING (project_id)
        WHERE req.request_id = p_request
      );
    $scope$;

    CREATE FUNCTION p32.record_thesis_binding_decision(p_actor UUID, p_request UUID, p_version INTEGER, p_outcome TEXT, p_note TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $decision$
    BEGIN
      IF NOT p32.can_manage_thesis(p_actor, p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT FOUND THEN RETURN 'not_found'; END IF;
      IF NOT p32.can_manage_thesis(p_actor, p_request) THEN RETURN 'not_found'; END IF;

      IF p_outcome IS NULL OR p_outcome NOT IN ('approved', 'changes_required')
        OR (p_note IS NOT NULL AND char_length(btrim(p_note)) NOT BETWEEN 1 AND 2000)
        OR (p_outcome = 'changes_required' AND p_note IS NULL) THEN RETURN 'invalid'; END IF;
      IF p_version IS NULL OR p_version IS DISTINCT FROM (
        SELECT max(version) FROM p32.thesis_versions WHERE request_id = p_request
      ) OR NOT EXISTS (
        SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND version = p_version AND endorsed
      ) THEN RETURN 'conflict'; END IF;

      INSERT INTO p32.thesis_binding_decisions (request_id, version, outcome, note, decided_by)
      VALUES (p_request, p_version, p_outcome, btrim(p_note), p_actor)
      ON CONFLICT (request_id, version) DO NOTHING;
      IF FOUND THEN RETURN 'saved'; END IF;
      RETURN 'conflict';
    END;
    $decision$;

    CREATE FUNCTION p32.list_course_manager_theses(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "requestId"), '[]'::JSONB)
      FROM (
        SELECT req.request_id AS "requestId", req.title, project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode"
        FROM p32.continuation_projects(p_actor, 'course_manager', NULL) AS scope
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project ON project.project_id = req.project_id
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        WHERE (p_after IS NULL OR req.request_id > p_after) AND EXISTS (
          SELECT 1 FROM p32.thesis_reviews AS review WHERE review.request_id = req.request_id AND review.endorsed
        )
        ORDER BY req.request_id LIMIT 21
      ) AS page;
    $queue$;

    REVOKE ALL ON FUNCTION p32.can_manage_thesis(UUID, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.record_thesis_binding_decision(UUID, UUID, INTEGER, TEXT, TEXT),
      p32.list_course_manager_theses(UUID, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.record_thesis_binding_decision(UUID, UUID, INTEGER, TEXT, TEXT),
      p32.list_course_manager_theses(UUID, UUID) TO p32_app;

    ${submitThesis(true)}
    ${getThesis(true)}
    ${getThesisPdf(true)}
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.thesis_binding_decisions IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.thesis_binding_decisions) THEN
        RAISE EXCEPTION 'Thesis binding decisions exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;

    ${submitThesis(false)}
    ${getThesis(false)}
    ${getThesisPdf(false)}

    DROP FUNCTION p32.record_thesis_binding_decision(UUID, UUID, INTEGER, TEXT, TEXT),
      p32.list_course_manager_theses(UUID, UUID), p32.can_manage_thesis(UUID, UUID);
    DROP TABLE p32.thesis_binding_decisions RESTRICT;
  `)
}
