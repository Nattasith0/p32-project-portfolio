export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.thesis_versions (
      request_id UUID NOT NULL REFERENCES p32.exam_results (request_id),
      version INTEGER NOT NULL CHECK (version > 0),
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      pdf BYTEA NOT NULL CHECK (octet_length(pdf) BETWEEN 9 AND 5242880),
      PRIMARY KEY (request_id, version)
    );

    CREATE TABLE p32.thesis_reviews (
      request_id UUID NOT NULL,
      version INTEGER NOT NULL,
      reviewed_by UUID NOT NULL REFERENCES p32.users (user_id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      endorsed BOOLEAN NOT NULL,
      checklist_revision TEXT NOT NULL,
      checks JSONB NOT NULL CHECK (jsonb_typeof(checks) = 'array' AND jsonb_array_length(checks) > 0),
      PRIMARY KEY (request_id, version),
      FOREIGN KEY (request_id, version) REFERENCES p32.thesis_versions (request_id, version)
    );
    REVOKE ALL ON TABLE p32.thesis_versions, p32.thesis_reviews FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.thesis_checklist_v1()
      RETURNS TABLE (item_number INTEGER, label TEXT) LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog, pg_temp
    AS $checklist$
      VALUES (1, 'ส่วนนำและสารบัญ'), (2, 'เนื้อหาบทที่ 1–5'), (3, 'การอ้างอิงและบรรณานุกรม'),
             (4, 'ภาคผนวกและประวัติผู้เขียน'), (5, 'รูปแบบและการจัดหน้า')
    $checklist$;

    CREATE FUNCTION p32.can_access_thesis(p_actor UUID, p_role TEXT, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT EXISTS (
        SELECT 1 FROM p32.exam_results AS result JOIN p32.exam_requests AS req USING (request_id)
        WHERE result.request_id = p_request
          AND (result.outcome = 'passed' OR (
            result.outcome = 'passed_with_revisions' AND EXISTS (
              SELECT 1 FROM p32.exam_correction_reviews AS review
              WHERE review.request_id = result.request_id AND review.accepted AND review.version = (
                SELECT max(v.version) FROM p32.exam_correction_versions AS v WHERE v.request_id = result.request_id
              )
            )
          ))
          AND CASE p_role
            WHEN 'student' THEN EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'student', req.project_id))
            WHEN 'advisor' THEN EXISTS (
              SELECT 1 FROM p32.project_participants AS participant
              JOIN p32.users AS account USING (user_id)
              JOIN p32.user_roles AS role USING (user_id)
              WHERE participant.project_id = req.project_id AND participant.user_id = p_actor
                AND participant.relationship = 'advisor' AND role.role_code = 'advisor'
                AND account.is_active AND account.email_verified_at IS NOT NULL
            )
            ELSE FALSE
          END
      );
    $scope$;

    CREATE FUNCTION p32.submit_thesis(p_actor UUID, p_request UUID, p_previous INTEGER, p_pdf BYTEA)
      RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE latest INTEGER;
    BEGIN
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN NULL; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_thesis(p_actor, 'student', p_request) THEN RETURN NULL; END IF;

      SELECT COALESCE(max(version), 0) INTO latest FROM p32.thesis_versions WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM latest OR (latest > 0 AND NOT EXISTS (
        SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND version = latest AND NOT endorsed
      )) THEN RETURN 0; END IF;

      INSERT INTO p32.thesis_versions (request_id, version, submitted_by, pdf)
      VALUES (p_request, latest + 1, p_actor, p_pdf);
      RETURN latest + 1;
    END;
    $submit$;

    CREATE FUNCTION p32.review_thesis(p_actor UUID, p_request UUID, p_version INTEGER, p_checks JSONB)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $review$
    DECLARE item_count INTEGER;
    DECLARE any_pass BOOLEAN;
    DECLARE any_change BOOLEAN;
    DECLARE review_checks JSONB;
    BEGIN
      IF NOT p32.can_access_thesis(p_actor, 'advisor', p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_thesis(p_actor, 'advisor', p_request) THEN RETURN 'not_found'; END IF;

      IF p_version IS NULL OR p_version IS DISTINCT FROM (
        SELECT max(version) FROM p32.thesis_versions WHERE request_id = p_request
      ) OR EXISTS (SELECT 1 FROM p32.thesis_reviews WHERE request_id = p_request AND version = p_version)
      THEN RETURN 'conflict'; END IF;

      IF p_checks IS NULL OR jsonb_typeof(p_checks) <> 'array' THEN RETURN 'invalid'; END IF;
      SELECT count(*) INTO item_count FROM p32.thesis_checklist_v1();
      IF jsonb_array_length(p_checks) <> item_count OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_checks) AS entry("itemNumber" INTEGER, outcome TEXT, note TEXT)
        LEFT JOIN p32.thesis_checklist_v1() AS item ON item.item_number = entry."itemNumber"
        WHERE item.item_number IS NULL OR entry.outcome IS NULL OR entry.outcome NOT IN ('passed', 'changes_required', 'not_applicable')
          OR (entry.note IS NOT NULL AND char_length(btrim(entry.note)) NOT BETWEEN 1 AND 500)
          OR (entry.outcome <> 'passed' AND entry.note IS NULL)
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_checks) AS entry("itemNumber" INTEGER)
        GROUP BY "itemNumber" HAVING count(*) > 1
      ) THEN RETURN 'invalid'; END IF;

      SELECT bool_or(entry.outcome = 'passed'), bool_or(entry.outcome = 'changes_required'),
        jsonb_agg(jsonb_build_object('itemNumber', item.item_number, 'label', item.label,
          'outcome', entry.outcome, 'note', entry.note) ORDER BY item.item_number)
        INTO any_pass, any_change, review_checks
      FROM jsonb_to_recordset(p_checks) AS entry("itemNumber" INTEGER, outcome TEXT, note TEXT)
      JOIN p32.thesis_checklist_v1() AS item ON item.item_number = entry."itemNumber";
      IF NOT any_pass AND NOT any_change THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.thesis_reviews (request_id, version, reviewed_by, endorsed, checklist_revision, checks)
      VALUES (p_request, p_version, p_actor, NOT any_change, 'p32-dev-v1', review_checks);
      RETURN 'saved';
    END;
    $review$;

    CREATE FUNCTION p32.get_thesis(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'checklist', (SELECT jsonb_agg(jsonb_build_object('itemNumber', item_number, 'label', label)
          ORDER BY item_number) FROM p32.thesis_checklist_v1()),
        'versions', COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY version DESC) FROM (
          SELECT v.version, v.submitted_at AS "submittedAt",
            CASE WHEN review.endorsed THEN 'endorsed' WHEN review.endorsed = FALSE THEN 'changes_required' ELSE 'pending' END AS status,
            account.display_name AS reviewer, review.reviewed_at AS "reviewedAt",
            review.checklist_revision AS "checklistRevision", review.checks
          FROM p32.thesis_versions AS v
          LEFT JOIN p32.thesis_reviews AS review USING (request_id, version)
          LEFT JOIN p32.users AS account ON account.user_id = review.reviewed_by
          WHERE v.request_id = p_request AND (p_before IS NULL OR v.version < p_before)
          ORDER BY v.version DESC LIMIT 11
        ) AS page), '[]'::JSONB)
      )
      WHERE p32.can_access_thesis(p_actor, p_role, p_request);
    $get$;

    CREATE FUNCTION p32.get_thesis_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_version INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT v.pdf FROM p32.thesis_versions AS v
      WHERE v.request_id = p_request AND v.version = p_version AND p32.can_access_thesis(p_actor, p_role, p_request);
    $pdf$;

    CREATE FUNCTION p32.list_advisor_theses(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "requestId"), '[]'::JSONB)
      FROM (
        SELECT req.request_id AS "requestId", req.title, project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode"
        FROM p32.project_participants AS participant
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.projects AS project ON project.project_id = req.project_id
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        WHERE participant.user_id = p_actor AND participant.relationship = 'advisor'
          AND (p_after IS NULL OR req.request_id > p_after)
          AND EXISTS (SELECT 1 FROM p32.thesis_versions AS v WHERE v.request_id = req.request_id)
          AND p32.can_access_thesis(p_actor, 'advisor', req.request_id)
        ORDER BY req.request_id LIMIT 21
      ) AS page;
    $queue$;

    REVOKE ALL ON FUNCTION p32.thesis_checklist_v1(), p32.can_access_thesis(UUID, TEXT, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.submit_thesis(UUID, UUID, INTEGER, BYTEA), p32.review_thesis(UUID, UUID, INTEGER, JSONB),
      p32.get_thesis(UUID, TEXT, UUID, INTEGER), p32.get_thesis_pdf(UUID, TEXT, UUID, INTEGER),
      p32.list_advisor_theses(UUID, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.submit_thesis(UUID, UUID, INTEGER, BYTEA), p32.review_thesis(UUID, UUID, INTEGER, JSONB),
      p32.get_thesis(UUID, TEXT, UUID, INTEGER), p32.get_thesis_pdf(UUID, TEXT, UUID, INTEGER),
      p32.list_advisor_theses(UUID, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.thesis_versions, p32.thesis_reviews IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.thesis_versions) THEN
        RAISE EXCEPTION 'Thesis versions exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.list_advisor_theses(UUID, UUID), p32.get_thesis_pdf(UUID, TEXT, UUID, INTEGER),
      p32.get_thesis(UUID, TEXT, UUID, INTEGER), p32.review_thesis(UUID, UUID, INTEGER, JSONB),
      p32.submit_thesis(UUID, UUID, INTEGER, BYTEA);
    DROP FUNCTION p32.can_access_thesis(UUID, TEXT, UUID), p32.thesis_checklist_v1();
    DROP TABLE p32.thesis_reviews, p32.thesis_versions RESTRICT;
  `)
}
