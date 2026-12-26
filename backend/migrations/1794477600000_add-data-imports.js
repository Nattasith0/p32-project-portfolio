// FR-01.01–01.07, BRL-01, CFR-01.05: รับ IF01 (รายวิชา) และ IF02 (โครงงานที่อนุมัติ) เข้าเป็นข้อมูลจริง
// สิทธิ์เข้าโครงงานยังมาจาก project_participants ที่เดียว ระบบเติมให้เมื่อรหัสบุคคลจับคู่กับบัญชีแล้ว
export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.import_batches (
      receipt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      interface_id TEXT NOT NULL CHECK (interface_id IN ('IF01', 'IF02')),
      source_system TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      academic_year INTEGER NOT NULL,
      term_code TEXT NOT NULL,
      digest TEXT NOT NULL,
      record_count INTEGER NOT NULL CHECK (record_count > 0),
      confirmed_by UUID NOT NULL REFERENCES p32.users (user_id),
      confirmed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      UNIQUE (interface_id, source_system, batch_id)
    );
    CREATE INDEX import_batches_recent_idx ON p32.import_batches (interface_id, confirmed_at DESC);

    -- เก็บทุกรุ่นที่รับ เฉพาะช่องที่ตกลงกัน ไม่เก็บข้อมูลบุคคลอื่นที่ติดมากับแพ็ก
    CREATE TABLE p32.import_records (
      interface_id TEXT NOT NULL,
      source_system TEXT NOT NULL,
      source_record_id TEXT NOT NULL,
      source_record_version INTEGER NOT NULL CHECK (source_record_version > 0),
      receipt_id UUID NOT NULL REFERENCES p32.import_batches (receipt_id),
      digest TEXT NOT NULL,
      data JSONB NOT NULL,
      course_offering_id UUID REFERENCES p32.course_offerings (course_offering_id),
      PRIMARY KEY (interface_id, source_system, source_record_id, source_record_version)
    );
    CREATE INDEX import_records_receipt_idx ON p32.import_records (receipt_id);

    CREATE TABLE p32.course_offering_refs (
      ref TEXT PRIMARY KEY,
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      reference_version TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );

    CREATE TABLE p32.person_refs (
      person_ref_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      kind TEXT NOT NULL CHECK (kind IN ('student', 'staff')),
      ref TEXT NOT NULL,
      user_id UUID REFERENCES p32.users (user_id),
      UNIQUE (kind, ref),
      UNIQUE (kind, user_id)
    );

    CREATE TABLE p32.person_ref_events (
      event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      person_ref_id UUID NOT NULL REFERENCES p32.person_refs (person_ref_id),
      user_id UUID REFERENCES p32.users (user_id),
      reason TEXT CHECK (char_length(reason) BETWEEN 1 AND 500),
      recorded_by UUID NOT NULL REFERENCES p32.users (user_id),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX person_ref_events_person_idx ON p32.person_ref_events (person_ref_id);

    CREATE TABLE p32.project_sources (
      project_id UUID PRIMARY KEY REFERENCES p32.projects (project_id),
      source_system TEXT NOT NULL,
      project_ref TEXT NOT NULL,
      source_record_id TEXT NOT NULL,
      proposal_version INTEGER NOT NULL,
      title TEXT,
      approval_date DATE,
      document_ref TEXT,
      UNIQUE (source_system, project_ref),
      UNIQUE (source_system, source_record_id)
    );

    CREATE TABLE p32.project_person_refs (
      project_id UUID NOT NULL REFERENCES p32.project_sources (project_id),
      person_ref_id UUID NOT NULL REFERENCES p32.person_refs (person_ref_id),
      relationship TEXT NOT NULL CHECK (relationship IN ('student', 'advisor')),
      PRIMARY KEY (project_id, person_ref_id, relationship)
    );
    CREATE INDEX project_person_refs_person_idx ON p32.project_person_refs (person_ref_id);

    CREATE FUNCTION p32.has_import_role(p_actor UUID, p_role TEXT)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $role$
      SELECT p_role IN ('course_manager', 'system_admin') AND EXISTS (
        SELECT 1 FROM p32.users AS account JOIN p32.user_roles AS role USING (user_id)
        WHERE account.user_id = p_actor AND account.is_active AND account.email_verified_at IS NOT NULL AND role.role_code = p_role
      );
    $role$;

    CREATE FUNCTION p32.manages_offering(p_actor UUID, p_offering UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $manages$
      SELECT p32.has_import_role(p_actor, 'course_manager') AND EXISTS (
        SELECT 1 FROM p32.course_manager_assignments WHERE user_id = p_actor AND course_offering_id = p_offering
      );
    $manages$;

    CREATE FUNCTION p32.usable_account(p_username TEXT, p_role TEXT)
      RETURNS UUID LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $account$
      SELECT account.user_id FROM p32.users AS account JOIN p32.user_roles AS role USING (user_id)
      WHERE account.username = p_username AND account.is_active AND account.email_verified_at IS NOT NULL AND role.role_code = p_role;
    $account$;

    -- รายชื่อในโครงงานที่นำเข้าตรงกับรุ่นล่าสุดของแพ็กเสมอ ตารางนี้ล็อกก่อน projects ตามลำดับเดียวกับ FR-14.06
    CREATE FUNCTION p32.sync_project_participants(p_projects UUID[])
      RETURNS VOID LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $sync$
    BEGIN
      DELETE FROM p32.project_participants AS place WHERE place.project_id = ANY (p_projects) AND NOT EXISTS (
        SELECT 1 FROM p32.project_person_refs AS wanted JOIN p32.person_refs AS person USING (person_ref_id)
        WHERE wanted.project_id = place.project_id AND person.user_id = place.user_id AND wanted.relationship = place.relationship
      );
      INSERT INTO p32.project_participants (project_id, user_id, relationship)
      SELECT wanted.project_id, person.user_id, wanted.relationship
      FROM p32.project_person_refs AS wanted JOIN p32.person_refs AS person USING (person_ref_id)
      WHERE wanted.project_id = ANY (p_projects) AND person.user_id IS NOT NULL
      ORDER BY wanted.project_id ON CONFLICT DO NOTHING;
    END;
    $sync$;

    -- รายการที่ต้องบันทึกจริง (ไม่รวมรุ่นที่รับแล้ว) พร้อมรายวิชาจากผลตรวจ
    CREATE FUNCTION p32.import_writes(p_rows JSONB, p_checked JSONB)
      RETURNS TABLE (n BIGINT, record_id TEXT, version INTEGER, digest TEXT, fields JSONB, course UUID)
      LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog, pg_temp
    AS $writes$
      SELECT entry.n, entry.value->>'recordId', (entry.value->>'version')::integer, entry.value->>'digest', entry.value->'data',
        (result.value->'course'->>'courseOfferingId')::uuid
      FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS entry(value, n)
      JOIN jsonb_array_elements(p_checked) WITH ORDINALITY AS result(value, n) USING (n)
      WHERE result.value->>'status' <> 'same';
    $writes$;

    -- p_batch และ p_rows ผ่านการตรวจรูปแบบจาก Backend แล้ว (import-pack.js) ที่นี่ตรวจสิทธิ์และเทียบกับข้อมูลเดิม
    CREATE FUNCTION p32.preview_import(p_actor UUID, p_batch JSONB, p_rows JSONB, p_offering UUID, p_managers JSONB)
      RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $preview$
    DECLARE
      interface TEXT := p_batch->>'interfaceId';
      source TEXT := p_batch->>'sourceSystem';
      year INTEGER := (p_batch->>'academicYear')::integer;
      term TEXT := p_batch->>'termCode';
      stored p32.import_batches;
      item JSONB;
      fields JSONB;
      issues TEXT[];
      state TEXT;
      known_digest TEXT;
      latest INTEGER;
      existing p32.project_sources;
      course p32.course_offerings;
      referred UUID;
      course_id UUID;
      new_course BOOLEAN;
      changes JSONB;
      wanted_label TEXT;
      ready BOOLEAN := TRUE;
      news BOOLEAN := FALSE;
      results JSONB[] := '{}';
      answer JSONB;
    BEGIN
      IF NOT p32.has_import_role(p_actor, CASE interface WHEN 'IF01' THEN 'system_admin' WHEN 'IF02' THEN 'course_manager' END) IS TRUE THEN
        RETURN jsonb_build_object('outcome', 'forbidden');
      END IF;
      SELECT * INTO stored FROM p32.import_batches
      WHERE interface_id = interface AND source_system = source AND batch_id = p_batch->>'batchId';
      IF FOUND AND stored.digest <> p_batch->>'digest' THEN RETURN jsonb_build_object('outcome', 'batch_conflict'); END IF;

      FOR item IN SELECT value FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS entry(value, n) ORDER BY n LOOP
        issues := ARRAY(SELECT jsonb_array_elements_text(item->'issues'));
        fields := item->'data';
        state := 'new'; new_course := FALSE; changes := NULL; course := NULL; course_id := NULL; existing := NULL; referred := NULL;

        IF cardinality(issues) = 0 THEN
          SELECT digest INTO known_digest FROM p32.import_records
          WHERE interface_id = interface AND source_system = source AND source_record_id = item->>'recordId'
            AND source_record_version = (item->>'version')::integer;
          SELECT max(source_record_version) INTO latest FROM p32.import_records
          WHERE interface_id = interface AND source_system = source AND source_record_id = item->>'recordId';

          IF known_digest = item->>'digest' THEN state := 'same';
          ELSIF known_digest IS NOT NULL THEN issues := ARRAY['RECORD_VERSION_CONFLICT'];
          ELSIF latest > (item->>'version')::integer THEN issues := ARRAY['RECORD_VERSION_OUTDATED'];
          ELSE
            IF fields->>'courseRef' IS NOT NULL THEN
              SELECT course_offering_id INTO referred FROM p32.course_offering_refs WHERE ref = fields->>'courseRef';
            END IF;

            IF interface = 'IF01' THEN
              IF fields->>'courseRef' IS NULL THEN state := 'reference';
              ELSIF referred IS NOT NULL THEN
                state := 'update';
                SELECT * INTO course FROM p32.course_offerings WHERE course_offering_id = referred;
                IF (course.course_code, course.academic_year, course.term_code) IS DISTINCT FROM (fields->>'courseCode', year, term) THEN
                  issues := ARRAY['COURSE_REF_CHANGED'];
                END IF;
              ELSE
                SELECT * INTO course FROM p32.course_offerings
                WHERE course_code = fields->>'courseCode' AND academic_year = year AND term_code = term;
                IF NOT FOUND THEN
                  new_course := TRUE;
                  IF p_managers->>(fields->>'courseRef') IS NULL THEN issues := ARRAY['MANAGER_REQUIRED'];
                  ELSIF p32.usable_account(p_managers->>(fields->>'courseRef'), 'course_manager') IS NULL THEN issues := ARRAY['MANAGER_INVALID'];
                  END IF;
                END IF;
              END IF;
            ELSE
              SELECT * INTO existing FROM p32.project_sources WHERE source_system = source AND project_ref = fields->>'projectRef';
              IF FOUND THEN
                state := 'update';
                SELECT course_offering_id INTO course_id FROM p32.projects WHERE project_id = existing.project_id;
              ELSE
                course_id := CASE WHEN fields->>'courseRef' IS NULL THEN p_offering ELSE referred END;
              END IF;

              IF existing.source_record_id <> item->>'recordId' OR EXISTS (
                SELECT 1 FROM p32.project_sources AS other WHERE other.source_system = source
                  AND other.source_record_id = item->>'recordId' AND other.project_ref <> fields->>'projectRef'
              ) THEN issues := ARRAY['PROJECT_ID_CONFLICT'];
              ELSIF fields->>'courseRef' IS NOT NULL AND referred IS NULL THEN issues := ARRAY['COURSE_NOT_FOUND'];
              ELSIF course_id IS NULL THEN issues := ARRAY['COURSE_REQUIRED'];
              ELSIF NOT p32.manages_offering(p_actor, course_id) THEN issues := ARRAY['NOT_COURSE_MANAGER'];
              ELSIF referred IS NOT NULL AND referred <> course_id THEN issues := ARRAY['PROJECT_COURSE_CHANGED'];
              ELSE
                SELECT * INTO course FROM p32.course_offerings WHERE course_offering_id = course_id;
                wanted_label := (fields->>'projectRef') || COALESCE(' · ' || COALESCE(fields->>'title', existing.title), '');
                IF (course.academic_year, course.term_code) IS DISTINCT FROM (year, term) THEN issues := ARRAY['COURSE_PERIOD_MISMATCH'];
                ELSIF EXISTS (
                  SELECT 1 FROM p32.projects AS other WHERE other.course_offering_id = course_id AND other.group_label = wanted_label
                    AND other.project_id IS DISTINCT FROM existing.project_id
                ) THEN issues := ARRAY['PROJECT_NAME_TAKEN'];
                END IF;
                IF state = 'update' THEN
                  WITH old AS (
                    SELECT person.ref, wanted.relationship FROM p32.project_person_refs AS wanted JOIN p32.person_refs AS person USING (person_ref_id)
                    WHERE wanted.project_id = existing.project_id
                  ), members AS (SELECT jsonb_array_elements_text(fields->'members') AS ref)
                  SELECT jsonb_build_object(
                    'title', CASE WHEN fields->>'title' IS DISTINCT FROM existing.title AND fields->>'title' IS NOT NULL
                      THEN jsonb_build_object('from', existing.title, 'to', fields->>'title') END,
                    'advisor', CASE WHEN fields->>'advisor' IS DISTINCT FROM (SELECT ref FROM old WHERE relationship = 'advisor')
                      THEN jsonb_build_object('from', (SELECT ref FROM old WHERE relationship = 'advisor'), 'to', fields->>'advisor') END,
                    'added', COALESCE((SELECT jsonb_agg(ref ORDER BY ref) FROM members WHERE ref NOT IN (SELECT ref FROM old WHERE relationship = 'student')), '[]'),
                    'removed', COALESCE((SELECT jsonb_agg(ref ORDER BY ref) FROM old WHERE relationship = 'student' AND ref NOT IN (SELECT ref FROM members)), '[]')
                  ) INTO changes;
                END IF;
              END IF;
            END IF;
          END IF;
        END IF;

        IF cardinality(issues) > 0 THEN
          ready := FALSE;
          state := CASE WHEN issues <@ ARRAY['COURSE_REQUIRED', 'COURSE_NOT_FOUND', 'MANAGER_REQUIRED'] THEN 'pending' ELSE 'error' END;
        ELSIF state <> 'same' THEN news := TRUE;
        END IF;
        results := results || jsonb_build_object(
          'recordId', item->'recordId', 'version', item->'version', 'status', state, 'issues', to_jsonb(issues),
          'target', COALESCE(fields->'projectRef', fields->'courseRef', fields->'programmeRef'),
          'title', fields->'title', 'courseCode', fields->'courseCode', 'newCourse', new_course, 'changes', changes,
          'course', CASE WHEN course.course_offering_id IS NOT NULL THEN jsonb_build_object('courseOfferingId', course.course_offering_id,
            'courseCode', course.course_code, 'academicYear', course.academic_year, 'termCode', course.term_code) END
        );
      END LOOP;

      answer := jsonb_build_object('rows', to_jsonb(results), 'canConfirm', ready AND news AND stored.receipt_id IS NULL, 'receiptId', stored.receipt_id);
      RETURN answer || jsonb_build_object('outcome', 'checked', 'fingerprint', encode(sha256(convert_to(
        jsonb_build_array(p_actor, p_batch, p_offering, p_managers, answer)::text, 'UTF8')), 'hex'));
    END;
    $preview$;

    CREATE FUNCTION p32.confirm_import(p_actor UUID, p_batch JSONB, p_rows JSONB, p_offering UUID, p_managers JSONB, p_fingerprint TEXT)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $confirm$
    DECLARE
      interface TEXT := p_batch->>'interfaceId';
      source TEXT := p_batch->>'sourceSystem';
      year INTEGER := (p_batch->>'academicYear')::integer;
      term TEXT := p_batch->>'termCode';
      checked JSONB;
      receipt UUID;
      entry RECORD;
      course UUID;
      touched UUID[];
    BEGIN
      -- บทบาทคงที่จนจบ (ใช้ key เดียวกับการเปลี่ยนบทบาท) และยืนยันนำเข้า/จับคู่บุคคลทีละรายการ
      PERFORM pg_advisory_xact_lock_shared(32, 1);
      PERFORM pg_advisory_xact_lock(32, 4);
      PERFORM 1 FROM p32.users WHERE user_id = p_actor FOR SHARE;
      PERFORM 1 FROM p32.course_manager_assignments WHERE user_id = p_actor ORDER BY course_offering_id FOR SHARE;

      checked := p32.preview_import(p_actor, p_batch, p_rows, p_offering, p_managers);
      IF checked->>'outcome' <> 'checked' THEN RETURN checked; END IF;
      IF checked->>'receiptId' IS NOT NULL THEN
        RETURN jsonb_build_object('outcome', 'replayed', 'receiptId', checked->'receiptId');
      END IF;
      IF checked->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN RETURN jsonb_build_object('outcome', 'changed'); END IF;
      IF NOT (checked->>'canConfirm')::boolean THEN RETURN jsonb_build_object('outcome', 'not_ready'); END IF;

      INSERT INTO p32.import_batches (interface_id, source_system, batch_id, academic_year, term_code, digest, record_count, confirmed_by)
      VALUES (interface, source, p_batch->>'batchId', year, term, p_batch->>'digest', jsonb_array_length(p_rows), p_actor)
      RETURNING receipt_id INTO receipt;

      IF interface = 'IF01' THEN
        FOR entry IN SELECT * FROM p32.import_writes(p_rows, checked->'rows') ORDER BY n LOOP
          CONTINUE WHEN entry.fields->>'courseRef' IS NULL;
          course := entry.course;
          IF course IS NULL THEN
            INSERT INTO p32.course_offerings (course_code, academic_year, term_code)
            VALUES (entry.fields->>'courseCode', year, term)
            ON CONFLICT (course_code, academic_year, term_code) DO UPDATE SET term_code = EXCLUDED.term_code
            RETURNING course_offering_id INTO course;
            INSERT INTO p32.course_manager_assignments (course_offering_id, user_id)
            VALUES (course, p32.usable_account(p_managers->>(entry.fields->>'courseRef'), 'course_manager')) ON CONFLICT DO NOTHING;
          END IF;
          INSERT INTO p32.course_offering_refs (ref, course_offering_id, reference_version)
          VALUES (entry.fields->>'courseRef', course, entry.fields->>'referenceVersion')
          ON CONFLICT (ref) DO UPDATE SET reference_version = EXCLUDED.reference_version, updated_at = clock_timestamp();
        END LOOP;
      ELSE
        -- ทำทั้งชุดต่อคำสั่ง แพ็กใหญ่จึงไม่ช้าลงตามจำนวนยกกำลังสอง
        UPDATE p32.project_sources AS known SET proposal_version = (item.fields->>'proposalVersion')::integer,
          title = COALESCE(item.fields->>'title', known.title), document_ref = COALESCE(item.fields->>'documentRef', known.document_ref),
          approval_date = COALESCE((item.fields->>'approvalDate')::date, known.approval_date)
        FROM p32.import_writes(p_rows, checked->'rows') AS item
        WHERE known.source_system = source AND known.project_ref = item.fields->>'projectRef';

        WITH fresh AS MATERIALIZED (
          SELECT gen_random_uuid() AS project_id, item.* FROM p32.import_writes(p_rows, checked->'rows') AS item
          WHERE NOT EXISTS (SELECT 1 FROM p32.project_sources WHERE source_system = source AND project_ref = item.fields->>'projectRef')
        ), created AS (
          INSERT INTO p32.projects (project_id, course_offering_id, group_label)
          SELECT fresh.project_id, fresh.course, (fields->>'projectRef') || COALESCE(' · ' || (fields->>'title'), '') FROM fresh ORDER BY n
        )
        INSERT INTO p32.project_sources (project_id, source_system, project_ref, source_record_id, proposal_version, title, approval_date, document_ref)
        SELECT project_id, source, fields->>'projectRef', record_id, (fields->>'proposalVersion')::integer, fields->>'title',
          (fields->>'approvalDate')::date, fields->>'documentRef' FROM fresh;

        SELECT array_agg(known.project_id ORDER BY known.project_id) INTO touched
        FROM p32.import_writes(p_rows, checked->'rows') AS item
        JOIN p32.project_sources AS known ON known.source_system = source AND known.project_ref = item.fields->>'projectRef';

        INSERT INTO p32.person_refs (kind, ref)
        SELECT DISTINCT 'student', jsonb_array_elements_text(item.fields->'members') FROM p32.import_writes(p_rows, checked->'rows') AS item
        UNION SELECT 'staff', item.fields->>'advisor' FROM p32.import_writes(p_rows, checked->'rows') AS item
        ON CONFLICT (kind, ref) DO NOTHING;

        DELETE FROM p32.project_person_refs WHERE project_id = ANY (touched);
        INSERT INTO p32.project_person_refs (project_id, person_ref_id, relationship)
        SELECT known.project_id, person.person_ref_id, wanted.relationship
        FROM (
          SELECT item.fields->>'projectRef' AS project_ref, 'student' AS kind, 'student' AS relationship, jsonb_array_elements_text(item.fields->'members') AS ref
          FROM p32.import_writes(p_rows, checked->'rows') AS item
          UNION ALL SELECT item.fields->>'projectRef', 'staff', 'advisor', item.fields->>'advisor' FROM p32.import_writes(p_rows, checked->'rows') AS item
        ) AS wanted
        JOIN p32.project_sources AS known ON known.source_system = source AND known.project_ref = wanted.project_ref
        JOIN p32.person_refs AS person ON person.kind = wanted.kind AND person.ref = wanted.ref;
        PERFORM p32.sync_project_participants(touched);

        UPDATE p32.projects AS project SET group_label = known.project_ref || COALESCE(' · ' || known.title, '')
        FROM p32.project_sources AS known
        WHERE project.project_id = known.project_id AND known.project_id = ANY (touched)
          AND project.group_label <> known.project_ref || COALESCE(' · ' || known.title, '');
      END IF;

      INSERT INTO p32.import_records (interface_id, source_system, source_record_id, source_record_version, receipt_id, digest, data, course_offering_id)
      SELECT interface, source, item.record_id, item.version, receipt, item.digest, item.fields,
        COALESCE(item.course, (SELECT course_offering_id FROM p32.course_offering_refs WHERE ref = item.fields->>'courseRef'))
      FROM p32.import_writes(p_rows, checked->'rows') AS item;
      RETURN jsonb_build_object('outcome', 'saved', 'receiptId', receipt);
    END;
    $confirm$;

    CREATE FUNCTION p32.get_import_overview(p_actor UUID, p_role TEXT)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $overview$
      SELECT jsonb_build_object(
        'offerings', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('courseOfferingId', course_offering_id, 'courseCode', course_code,
            'academicYear', academic_year, 'termCode', term_code) ORDER BY academic_year DESC, term_code DESC, course_code)
          FROM p32.course_offerings WHERE p_role = 'course_manager' AND p32.manages_offering(p_actor, course_offering_id)
        ), '[]'),
        'batches', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('receiptId', receipt_id, 'batchId', batch_id, 'recordCount', record_count,
            'confirmedAt', confirmed_at, 'confirmedBy', confirmed_by) ORDER BY confirmed_at DESC)
          FROM (
            SELECT batch.receipt_id, batch.batch_id, batch.record_count, batch.confirmed_at, account.display_name AS confirmed_by
            FROM p32.import_batches AS batch JOIN p32.users AS account ON account.user_id = batch.confirmed_by
            WHERE p32.has_import_role(p_actor, p_role) AND CASE p_role WHEN 'system_admin' THEN batch.interface_id = 'IF01'
              ELSE batch.interface_id = 'IF02' AND EXISTS (
                SELECT 1 FROM p32.import_records AS record JOIN p32.course_manager_assignments AS mine USING (course_offering_id)
                WHERE record.receipt_id = batch.receipt_id AND mine.user_id = p_actor
              ) END
            ORDER BY batch.confirmed_at DESC LIMIT 20
          ) AS recent
        ), '[]')
      );
    $overview$;

    CREATE FUNCTION p32.list_import_people(p_actor UUID, p_role TEXT, p_waiting BOOLEAN, p_after UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $people$
      WITH mine AS MATERIALIZED (
        SELECT course_offering_id FROM p32.course_manager_assignments WHERE user_id = p_actor
      ), page AS (
        SELECT person.* FROM p32.person_refs AS person
        WHERE p32.has_import_role(p_actor, p_role) AND (NOT p_waiting OR person.user_id IS NULL)
          AND (p_after IS NULL OR (person.kind, person.ref) > (SELECT kind, ref FROM p32.person_refs WHERE person_ref_id = p_after))
          AND EXISTS (
            SELECT 1 FROM p32.project_person_refs AS wanted JOIN p32.projects AS project USING (project_id)
            WHERE wanted.person_ref_id = person.person_ref_id
              AND (p_role = 'system_admin' OR project.course_offering_id IN (SELECT course_offering_id FROM mine))
          )
        ORDER BY person.kind, person.ref LIMIT 51
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'personRefId', page.person_ref_id, 'kind', page.kind, 'ref', page.ref,
        'account', (SELECT jsonb_build_object('username', username, 'displayName', display_name) FROM p32.users WHERE user_id = page.user_id),
        'canLink', p_role = 'system_admin' OR (page.user_id IS NULL AND NOT EXISTS (
          SELECT 1 FROM p32.person_ref_events AS event WHERE event.person_ref_id = page.person_ref_id)),
        'projects', (SELECT jsonb_agg(project.group_label ORDER BY project.group_label)
          FROM p32.project_person_refs AS wanted JOIN p32.projects AS project USING (project_id)
          WHERE wanted.person_ref_id = page.person_ref_id
            AND (p_role = 'system_admin' OR project.course_offering_id IN (SELECT course_offering_id FROM mine)))
      ) ORDER BY page.kind, page.ref), '[]') FROM page;
    $people$;

    -- ผู้ดูแลรายวิชาจับคู่ครั้งแรกได้ครั้งเดียว หลังจากนั้นผู้ดูแลระบบเป็นผู้แก้หรือยกเลิกพร้อมเหตุผล
    CREATE FUNCTION p32.link_import_person(p_actor UUID, p_role TEXT, p_person UUID, p_username TEXT, p_reason TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $link$
    DECLARE
      person p32.person_refs;
      account UUID;
    BEGIN
      PERFORM pg_advisory_xact_lock_shared(32, 1);
      PERFORM pg_advisory_xact_lock(32, 4);
      PERFORM 1 FROM p32.course_manager_assignments WHERE user_id = p_actor ORDER BY course_offering_id FOR SHARE;
      IF NOT p32.has_import_role(p_actor, p_role) THEN RETURN 'not_found'; END IF;
      SELECT * INTO person FROM p32.person_refs WHERE person_ref_id = p_person FOR UPDATE;
      IF NOT FOUND THEN RETURN 'not_found'; END IF;

      IF p_role = 'course_manager' THEN
        IF NOT EXISTS (
          SELECT 1 FROM p32.project_person_refs AS wanted JOIN p32.projects AS project USING (project_id)
          WHERE wanted.person_ref_id = p_person AND p32.manages_offering(p_actor, project.course_offering_id)
        ) THEN RETURN 'not_found'; END IF;
        IF person.user_id IS NOT NULL OR EXISTS (SELECT 1 FROM p32.person_ref_events WHERE person_ref_id = p_person) THEN RETURN 'locked'; END IF;
        IF p_username IS NULL THEN RETURN 'invalid'; END IF;
      ELSIF p_reason IS NULL THEN RETURN 'invalid';
      END IF;

      IF p_username IS NOT NULL THEN
        PERFORM 1 FROM p32.users WHERE username = p_username FOR SHARE;
        account := p32.usable_account(p_username, CASE person.kind WHEN 'student' THEN 'student' ELSE 'advisor' END);
        IF account IS NULL THEN RETURN 'account_invalid'; END IF;
        IF p_role = 'course_manager' AND account = p_actor THEN RETURN 'own_account'; END IF;
        IF EXISTS (SELECT 1 FROM p32.person_refs WHERE kind = person.kind AND user_id = account AND person_ref_id <> p_person) THEN RETURN 'taken'; END IF;
      END IF;
      IF person.user_id IS NOT DISTINCT FROM account THEN RETURN 'saved'; END IF;

      UPDATE p32.person_refs SET user_id = account WHERE person_ref_id = p_person;
      INSERT INTO p32.person_ref_events (person_ref_id, user_id, reason, recorded_by) VALUES (p_person, account, p_reason, p_actor);
      PERFORM p32.sync_project_participants(ARRAY(SELECT project_id FROM p32.project_person_refs WHERE person_ref_id = p_person ORDER BY project_id));
      RETURN 'saved';
    END;
    $link$;

    REVOKE ALL ON TABLE p32.import_batches, p32.import_records, p32.course_offering_refs, p32.person_refs, p32.person_ref_events,
      p32.project_sources, p32.project_person_refs FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.has_import_role(UUID, TEXT), p32.manages_offering(UUID, UUID), p32.usable_account(TEXT, TEXT),
      p32.sync_project_participants(UUID[]), p32.import_writes(JSONB, JSONB), p32.preview_import(UUID, JSONB, JSONB, UUID, JSONB),
      p32.confirm_import(UUID, JSONB, JSONB, UUID, JSONB, TEXT), p32.get_import_overview(UUID, TEXT),
      p32.list_import_people(UUID, TEXT, BOOLEAN, UUID), p32.link_import_person(UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.preview_import(UUID, JSONB, JSONB, UUID, JSONB),
      p32.confirm_import(UUID, JSONB, JSONB, UUID, JSONB, TEXT), p32.get_import_overview(UUID, TEXT),
      p32.list_import_people(UUID, TEXT, BOOLEAN, UUID), p32.link_import_person(UUID, TEXT, UUID, TEXT, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.import_batches IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.import_batches) THEN
        RAISE EXCEPTION 'Imports exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.link_import_person(UUID, TEXT, UUID, TEXT, TEXT), p32.list_import_people(UUID, TEXT, BOOLEAN, UUID),
      p32.get_import_overview(UUID, TEXT), p32.confirm_import(UUID, JSONB, JSONB, UUID, JSONB, TEXT),
      p32.preview_import(UUID, JSONB, JSONB, UUID, JSONB), p32.sync_project_participants(UUID[]), p32.import_writes(JSONB, JSONB), p32.usable_account(TEXT, TEXT),
      p32.manages_offering(UUID, UUID), p32.has_import_role(UUID, TEXT);
    DROP TABLE p32.project_person_refs, p32.project_sources, p32.person_ref_events, p32.person_refs, p32.course_offering_refs,
      p32.import_records, p32.import_batches RESTRICT;
  `)
}
