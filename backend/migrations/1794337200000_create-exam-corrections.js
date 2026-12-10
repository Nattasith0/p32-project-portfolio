export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_correction_items (
      request_id UUID NOT NULL REFERENCES p32.exam_results (request_id),
      item_number INTEGER NOT NULL CHECK (item_number BETWEEN 1 AND 20),
      instruction TEXT NOT NULL CHECK (char_length(btrim(instruction)) BETWEEN 1 AND 500),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (request_id, item_number)
    );

    CREATE TABLE p32.exam_correction_versions (
      request_id UUID NOT NULL REFERENCES p32.exam_results (request_id),
      version INTEGER NOT NULL CHECK (version > 0),
      submitted_by UUID NOT NULL REFERENCES p32.users (user_id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      note TEXT NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
      pdf BYTEA NOT NULL CHECK (octet_length(pdf) BETWEEN 9 AND 5242880),
      PRIMARY KEY (request_id, version)
    );

    CREATE TABLE p32.exam_correction_reviews (
      request_id UUID NOT NULL,
      version INTEGER NOT NULL,
      reviewed_by UUID NOT NULL REFERENCES p32.users (user_id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      accepted BOOLEAN NOT NULL,
      PRIMARY KEY (request_id, version),
      FOREIGN KEY (request_id, version) REFERENCES p32.exam_correction_versions (request_id, version)
    );

    CREATE TABLE p32.exam_correction_review_items (
      request_id UUID NOT NULL,
      version INTEGER NOT NULL,
      item_number INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'changes_required')),
      note TEXT CHECK (char_length(btrim(note)) BETWEEN 1 AND 500),
      CHECK (outcome = 'accepted' OR note IS NOT NULL),
      PRIMARY KEY (request_id, version, item_number),
      FOREIGN KEY (request_id, version) REFERENCES p32.exam_correction_reviews (request_id, version),
      FOREIGN KEY (request_id, item_number) REFERENCES p32.exam_correction_items (request_id, item_number)
    );

    REVOKE ALL ON TABLE p32.exam_correction_items, p32.exam_correction_versions,
      p32.exam_correction_reviews, p32.exam_correction_review_items FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.can_access_exam_corrections(p_actor UUID, p_role TEXT, p_request UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $access$
      SELECT EXISTS (
        SELECT 1 FROM p32.exam_results AS result JOIN p32.exam_requests AS req USING (request_id)
        WHERE result.request_id = p_request AND result.outcome = 'passed_with_revisions'
          AND CASE p_role
            WHEN 'advisor' THEN EXISTS (
              SELECT 1 FROM p32.project_participants AS member
              JOIN p32.users AS account USING (user_id)
              JOIN p32.user_roles AS role ON role.user_id = account.user_id AND role.role_code = 'advisor'
              WHERE member.project_id = req.project_id AND member.user_id = p_actor AND member.relationship = 'advisor'
                AND account.is_active AND account.email_verified_at IS NOT NULL
            )
            WHEN 'examiner' THEN p32.can_read_exam_schedule(p_actor, 'examiner', p_request, result.schedule_revision)
            ELSE EXISTS (
              SELECT 1 FROM p32.continuation_projects(p_actor, p_role, req.project_id)
            )
          END
      );
    $access$;

    CREATE FUNCTION p32.set_exam_correction_items(p_actor UUID, p_role TEXT, p_request UUID, p_items TEXT[])
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $items$
    BEGIN
      IF p_role IS NULL OR p_role NOT IN ('course_manager', 'examiner') OR
        NOT p32.can_access_exam_corrections(p_actor, p_role, p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_exam_corrections(p_actor, p_role, p_request) OR (p_role = 'examiner' AND NOT EXISTS (
        SELECT 1 FROM p32.exam_result_delegations AS delegation
        JOIN p32.exam_results AS result USING (request_id)
        WHERE result.request_id = p_request AND delegation.schedule_revision = result.schedule_revision
          AND delegation.user_id = p_actor
      )) THEN RETURN 'not_found'; END IF;
      IF EXISTS (SELECT 1 FROM p32.exam_correction_items WHERE request_id = p_request) THEN RETURN 'conflict'; END IF;
      IF COALESCE(cardinality(p_items), 0) NOT BETWEEN 1 AND 20 OR EXISTS (
        SELECT 1 FROM unnest(p_items) AS item(value) WHERE value IS NULL OR char_length(btrim(value)) NOT BETWEEN 1 AND 500
      ) OR EXISTS (
        SELECT 1 FROM unnest(p_items) AS item(value) GROUP BY lower(btrim(value)) HAVING count(*) > 1
      ) THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by)
      SELECT p_request, item.ordinality, btrim(item.value), p_actor
      FROM unnest(p_items) WITH ORDINALITY AS item(value, ordinality);
      RETURN 'saved';
    END;
    $items$;

    CREATE FUNCTION p32.submit_exam_correction(p_actor UUID, p_request UUID, p_previous INTEGER, p_note TEXT, p_pdf BYTEA)
      RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $submit$
    DECLARE latest INTEGER;
    BEGIN
      IF NOT p32.can_access_exam_corrections(p_actor, 'student', p_request) THEN RETURN NULL; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_exam_corrections(p_actor, 'student', p_request) THEN RETURN NULL; END IF;

      SELECT COALESCE(max(version), 0) INTO latest FROM p32.exam_correction_versions WHERE request_id = p_request;
      IF p_previous IS DISTINCT FROM latest OR NOT EXISTS (
        SELECT 1 FROM p32.exam_correction_items WHERE request_id = p_request
      ) OR (latest <> 0 AND NOT EXISTS (
        SELECT 1 FROM p32.exam_correction_reviews WHERE request_id = p_request AND version = latest AND NOT accepted
      )) THEN RETURN 0; END IF;

      INSERT INTO p32.exam_correction_versions (request_id, version, submitted_by, note, pdf)
      VALUES (p_request, latest + 1, p_actor, p_note, p_pdf);
      RETURN latest + 1;
    END;
    $submit$;

    CREATE FUNCTION p32.review_exam_correction(p_actor UUID, p_request UUID, p_version INTEGER, p_items JSONB)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $review$
    DECLARE item_count INTEGER;
    BEGIN
      IF NOT p32.can_access_exam_corrections(p_actor, 'advisor', p_request) THEN RETURN 'not_found'; END IF;
      PERFORM request_id FROM p32.exam_results WHERE request_id = p_request FOR UPDATE;
      IF NOT p32.can_access_exam_corrections(p_actor, 'advisor', p_request) THEN RETURN 'not_found'; END IF;
      IF p_version IS NULL OR p_version IS DISTINCT FROM (
        SELECT max(version) FROM p32.exam_correction_versions WHERE request_id = p_request
      ) OR EXISTS (
        SELECT 1 FROM p32.exam_correction_reviews WHERE request_id = p_request AND version = p_version
      ) THEN RETURN 'conflict'; END IF;

      SELECT count(*) INTO item_count FROM p32.exam_correction_items WHERE request_id = p_request;
      IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN RETURN 'invalid'; END IF;
      IF item_count = 0 OR jsonb_array_length(p_items) <> item_count OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_items) AS check_item("itemNumber" INTEGER, outcome TEXT, note TEXT)
        LEFT JOIN p32.exam_correction_items AS item ON item.request_id = p_request AND item.item_number = check_item."itemNumber"
        WHERE item.item_number IS NULL OR check_item.outcome IS NULL OR check_item.outcome NOT IN ('accepted', 'changes_required')
          OR (check_item.note IS NOT NULL AND char_length(btrim(check_item.note)) NOT BETWEEN 1 AND 500)
          OR (check_item.outcome = 'changes_required' AND check_item.note IS NULL)
      ) OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_items) AS check_item("itemNumber" INTEGER)
        GROUP BY "itemNumber" HAVING count(*) > 1
      ) THEN RETURN 'invalid'; END IF;

      INSERT INTO p32.exam_correction_reviews (request_id, version, reviewed_by, accepted)
      SELECT p_request, p_version, p_actor, bool_and(outcome = 'accepted')
      FROM jsonb_to_recordset(p_items) AS check_item(outcome TEXT);

      INSERT INTO p32.exam_correction_review_items (request_id, version, item_number, outcome, note)
      SELECT p_request, p_version, "itemNumber", outcome, note
      FROM jsonb_to_recordset(p_items) AS check_item("itemNumber" INTEGER, outcome TEXT, note TEXT);
      RETURN 'saved';
    END;
    $review$;

    CREATE FUNCTION p32.get_exam_corrections(p_actor UUID, p_role TEXT, p_request UUID, p_before INTEGER)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $get$
      SELECT jsonb_build_object(
        'canSetItems', p_role = 'course_manager' OR (p_role = 'examiner' AND EXISTS (
          SELECT 1 FROM p32.exam_result_delegations AS delegation
          WHERE delegation.request_id = result.request_id AND delegation.schedule_revision = result.schedule_revision
            AND delegation.user_id = p_actor
        )),
        'items', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('itemNumber', item.item_number, 'instruction', item.instruction)
            ORDER BY item.item_number)
          FROM p32.exam_correction_items AS item WHERE item.request_id = result.request_id
        ), '[]'::JSONB),
        'versions', COALESCE((
          SELECT jsonb_agg(to_jsonb(page) ORDER BY version DESC) FROM (
            SELECT v.version, v.note, v.submitted_at AS "submittedAt",
              CASE WHEN review.accepted THEN 'accepted' WHEN review.accepted = FALSE THEN 'changes_required'
                ELSE 'pending' END AS status,
              review.reviewed_at AS "reviewedAt", account.display_name AS reviewer,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('itemNumber', checked.item_number, 'outcome', checked.outcome, 'note', checked.note)
                  ORDER BY checked.item_number)
                FROM p32.exam_correction_review_items AS checked
                WHERE checked.request_id = v.request_id AND checked.version = v.version
              ), '[]'::JSONB) AS checks
            FROM p32.exam_correction_versions AS v
            LEFT JOIN p32.exam_correction_reviews AS review USING (request_id, version)
            LEFT JOIN p32.users AS account ON account.user_id = review.reviewed_by
            WHERE v.request_id = result.request_id AND (p_before IS NULL OR v.version < p_before)
            ORDER BY v.version DESC LIMIT 11
          ) AS page
        ), '[]'::JSONB)
      )
      FROM p32.exam_results AS result
      WHERE result.request_id = p_request AND p32.can_access_exam_corrections(p_actor, p_role, p_request);
    $get$;

    CREATE FUNCTION p32.get_exam_correction_pdf(p_actor UUID, p_role TEXT, p_request UUID, p_version INTEGER)
      RETURNS BYTEA LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $pdf$
      SELECT version.pdf FROM p32.exam_correction_versions AS version
      WHERE version.request_id = p_request AND version.version = p_version
        AND p32.can_access_exam_corrections(p_actor, p_role, p_request);
    $pdf$;

    CREATE FUNCTION p32.list_advisor_exam_corrections(p_actor UUID, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $queue$
      SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "requestId"), '[]'::JSONB)
      FROM (
        SELECT req.request_id AS "requestId", req.title, project.group_label AS "groupLabel",
          offering.course_code AS "courseCode", offering.academic_year AS "academicYear", offering.term_code AS "termCode",
          result.note AS feedback
        FROM p32.project_participants AS member
        JOIN p32.exam_requests AS req USING (project_id)
        JOIN p32.exam_results AS result USING (request_id)
        JOIN p32.projects AS project ON project.project_id = req.project_id
        JOIN p32.course_offerings AS offering USING (course_offering_id)
        WHERE member.user_id = p_actor AND member.relationship = 'advisor'
          AND (p_after IS NULL OR req.request_id > p_after)
          AND p32.can_access_exam_corrections(p_actor, 'advisor', req.request_id)
        ORDER BY req.request_id LIMIT 21
      ) AS page;
    $queue$;

    REVOKE ALL ON FUNCTION p32.can_access_exam_corrections(UUID, TEXT, UUID) FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.set_exam_correction_items(UUID, TEXT, UUID, TEXT[]),
      p32.submit_exam_correction(UUID, UUID, INTEGER, TEXT, BYTEA), p32.review_exam_correction(UUID, UUID, INTEGER, JSONB),
      p32.get_exam_corrections(UUID, TEXT, UUID, INTEGER), p32.get_exam_correction_pdf(UUID, TEXT, UUID, INTEGER),
      p32.list_advisor_exam_corrections(UUID, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.set_exam_correction_items(UUID, TEXT, UUID, TEXT[]),
      p32.submit_exam_correction(UUID, UUID, INTEGER, TEXT, BYTEA), p32.review_exam_correction(UUID, UUID, INTEGER, JSONB),
      p32.get_exam_corrections(UUID, TEXT, UUID, INTEGER), p32.get_exam_correction_pdf(UUID, TEXT, UUID, INTEGER),
      p32.list_advisor_exam_corrections(UUID, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_correction_items, p32.exam_correction_versions, p32.exam_correction_reviews,
      p32.exam_correction_review_items IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_correction_items) OR EXISTS (SELECT 1 FROM p32.exam_correction_versions) THEN
        RAISE EXCEPTION 'Exam corrections exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.list_advisor_exam_corrections(UUID, UUID), p32.get_exam_correction_pdf(UUID, TEXT, UUID, INTEGER),
      p32.get_exam_corrections(UUID, TEXT, UUID, INTEGER), p32.review_exam_correction(UUID, UUID, INTEGER, JSONB),
      p32.submit_exam_correction(UUID, UUID, INTEGER, TEXT, BYTEA), p32.set_exam_correction_items(UUID, TEXT, UUID, TEXT[]);
    DROP FUNCTION p32.can_access_exam_corrections(UUID, TEXT, UUID);
    DROP TABLE p32.exam_correction_review_items, p32.exam_correction_reviews, p32.exam_correction_versions,
      p32.exam_correction_items RESTRICT;
  `)
}
