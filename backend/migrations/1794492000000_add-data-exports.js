// FR-16.01–16.06, BRL-13: เตรียมและส่งแพ็ก IF03 จากข้อมูลจริงให้ P1P2 พร้อมประวัติการส่งและใบรับผล
// ส่งเฉพาะรหัสอ้างอิงของรายงานที่ที่ปรึกษารับรองและเล่มที่อนุมัติแล้ว ไม่อ่านค่าการเปิดชม Portfolio
export function up(pgm) {
  pgm.sql(`
    -- เก็บข้อความแพ็กตามที่ส่งจริง ไฟล์ที่ดาวน์โหลดและการส่งซ้ำจึงเหมือนครั้งแรกทุกตัวอักษร
    CREATE TABLE p32.export_batches (
      export_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      course_offering_id UUID NOT NULL REFERENCES p32.course_offerings (course_offering_id),
      batch_id TEXT NOT NULL UNIQUE,
      pack TEXT NOT NULL CHECK (octet_length(pack) BETWEEN 2 AND 10485760),
      checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
      record_count INTEGER NOT NULL CHECK (record_count BETWEEN 1 AND 5000),
      prepared_by UUID NOT NULL REFERENCES p32.users (user_id),
      prepared_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      state TEXT NOT NULL DEFAULT 'ready' CHECK (state IN ('ready', 'unknown', 'failed', 'waiting', 'accepted', 'rejected')),
      import_batch_id TEXT CHECK (char_length(import_batch_id) BETWEEN 1 AND 200),
      errors JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(errors) = 'array'),
      CHECK (state NOT IN ('waiting', 'accepted') OR import_batch_id IS NOT NULL)
    );
    CREATE INDEX export_batches_course_idx ON p32.export_batches (course_offering_id, prepared_at DESC);

    CREATE TABLE p32.export_records (
      export_id UUID NOT NULL REFERENCES p32.export_batches (export_id),
      project_id UUID NOT NULL REFERENCES p32.projects (project_id),
      record_version INTEGER NOT NULL CHECK (record_version > 0),
      digest TEXT NOT NULL,
      PRIMARY KEY (export_id, project_id)
    );
    CREATE INDEX export_records_project_idx ON p32.export_records (project_id, record_version DESC);

    CREATE TABLE p32.export_attempts (
      attempt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      export_id UUID NOT NULL REFERENCES p32.export_batches (export_id),
      channel TEXT NOT NULL CHECK (channel IN ('api', 'file')),
      requested_by UUID NOT NULL REFERENCES p32.users (user_id),
      started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      finished_at TIMESTAMPTZ,
      result TEXT CHECK (result IN ('unknown', 'failed', 'waiting', 'accepted', 'rejected')),
      code TEXT CHECK (code ~ '^[A-Z0-9_]{1,40}$'),
      CHECK ((finished_at IS NULL) = (result IS NULL))
    );
    CREATE INDEX export_attempts_export_idx ON p32.export_attempts (export_id, started_at DESC);

    -- หลักฐานหนึ่งชิ้นต่อขั้น ผูกกับโครงงาน จึงไม่นับซ้ำตามจำนวนสมาชิก (FR-16.05)
    CREATE FUNCTION p32.if03_source(p_actor UUID, p_offering UUID)
      RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $source$
    DECLARE
      answer JSONB;
    BEGIN
      IF NOT p32.manages_offering(p_actor, p_offering) THEN RETURN jsonb_build_object('outcome', 'forbidden'); END IF;

      WITH proof AS MATERIALIZED (
        SELECT signed.project_id, 'report_' || round AS milestone, signed.evidence_id, signed.version_number AS version
        FROM generate_series(1, 3) AS round
        CROSS JOIN LATERAL p32.signed_reports_for_course_manager(p_actor, NULL, round::smallint, NULL) AS signed
        UNION ALL
        SELECT * FROM (
          SELECT DISTINCT ON (request.project_id) request.project_id, 'thesis', decision.request_id, decision.version
          FROM p32.thesis_binding_decisions AS decision JOIN p32.exam_requests AS request USING (request_id)
          JOIN p32.projects AS project ON project.project_id = request.project_id AND project.course_offering_id = p_offering
          WHERE decision.outcome = 'approved'
          ORDER BY request.project_id, decision.decided_at DESC
        ) AS thesis
      )
      SELECT jsonb_build_object('outcome', 'ready', 'academicYear', course.academic_year, 'termCode', course.term_code,
        'projects', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'projectId', project.project_id, 'groupLabel', project.group_label, 'projectRef', known.project_ref,
            'evidence', COALESCE((
              SELECT jsonb_agg(jsonb_build_object('milestone', milestone, 'evidenceId', evidence_id, 'version', version) ORDER BY milestone)
              FROM proof WHERE proof.project_id = project.project_id
            ), '[]'),
            'latest', (
              SELECT jsonb_build_object('version', record_version, 'digest', digest) FROM p32.export_records AS sent
              WHERE sent.project_id = project.project_id ORDER BY record_version DESC LIMIT 1
            )
          ) ORDER BY project.group_label, project.project_id)
          FROM p32.projects AS project LEFT JOIN p32.project_sources AS known USING (project_id)
          WHERE project.course_offering_id = p_offering
        ), '[]'))
      INTO answer FROM p32.course_offerings AS course WHERE course.course_offering_id = p_offering;
      RETURN answer || jsonb_build_object('fingerprint', encode(sha256(convert_to(p_offering::text || answer::text, 'UTF8')), 'hex'));
    END;
    $source$;

    -- Backend สร้างข้อความแพ็กจาก if03_source ที่นี่ตรวจซ้ำว่าข้อมูลต้นทางและสิทธิ์ยังเหมือนตอนที่ผู้ดูแลเห็นตัวอย่าง
    CREATE FUNCTION p32.save_export(p_actor UUID, p_offering UUID, p_fingerprint TEXT, p_batch_id TEXT, p_pack TEXT, p_checksum TEXT, p_records JSONB)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '5s'
    AS $save$
    DECLARE
      source JSONB;
      previous p32.export_batches;
      created UUID;
    BEGIN
      PERFORM pg_advisory_xact_lock_shared(32, 1);
      -- เตรียมทีละแพ็กต่อรายวิชา และการถอนผู้ดูแลต้องรอหรือมาก่อน
      PERFORM 1 FROM p32.course_offerings WHERE course_offering_id = p_offering FOR NO KEY UPDATE;
      PERFORM 1 FROM p32.course_manager_assignments WHERE user_id = p_actor AND course_offering_id = p_offering FOR SHARE;
      source := p32.if03_source(p_actor, p_offering);
      IF source->>'outcome' <> 'ready' THEN RETURN source; END IF;
      IF source->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN RETURN jsonb_build_object('outcome', 'changed'); END IF;

      SELECT * INTO previous FROM p32.export_batches WHERE course_offering_id = p_offering ORDER BY prepared_at DESC LIMIT 1;
      IF FOUND AND previous.state <> 'rejected' AND previous.record_count = jsonb_array_length(p_records) AND NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_records) AS item("projectId" UUID, version INTEGER, digest TEXT)
        WHERE NOT EXISTS (SELECT 1 FROM p32.export_records AS sent
          WHERE sent.export_id = previous.export_id AND sent.project_id = item."projectId" AND sent.digest = item.digest)
      ) THEN RETURN jsonb_build_object('outcome', 'unchanged'); END IF;

      INSERT INTO p32.export_batches (course_offering_id, batch_id, pack, checksum, record_count, prepared_by)
      VALUES (p_offering, p_batch_id, p_pack, p_checksum, jsonb_array_length(p_records), p_actor) RETURNING export_id INTO created;
      INSERT INTO p32.export_records (export_id, project_id, record_version, digest)
      SELECT created, item."projectId", item.version, item.digest
      FROM jsonb_to_recordset(p_records) AS item("projectId" UUID, version INTEGER, digest TEXT);
      RETURN jsonb_build_object('outcome', 'saved', 'exportId', created);
    END;
    $save$;

    CREATE FUNCTION p32.read_export(p_actor UUID, p_export UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT jsonb_build_object('batchId', batch_id, 'pack', pack, 'checksum', checksum, 'recordCount', record_count, 'importBatchId', import_batch_id)
      FROM p32.export_batches WHERE export_id = p_export AND p32.manages_offering(p_actor, course_offering_id);
    $read$;

    -- เปิดรายการก่อนติดต่อ P1P2 ถ้า Backend หยุดกลางทาง สถานะจึงเป็น "ไม่ทราบผล" ไม่ใช่ "ยังไม่ส่ง"
    CREATE FUNCTION p32.start_export_attempt(p_actor UUID, p_export UUID, p_channel TEXT)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '5s'
    AS $start$
    DECLARE
      batch p32.export_batches;
      attempt UUID;
    BEGIN
      PERFORM pg_advisory_xact_lock_shared(32, 1);
      SELECT * INTO batch FROM p32.export_batches WHERE export_id = p_export FOR UPDATE;
      PERFORM 1 FROM p32.course_manager_assignments WHERE user_id = p_actor AND course_offering_id = batch.course_offering_id FOR SHARE;
      IF NOT p32.manages_offering(p_actor, batch.course_offering_id) THEN RETURN jsonb_build_object('outcome', 'not_found'); END IF;
      IF batch.state IN ('accepted', 'rejected') THEN RETURN jsonb_build_object('outcome', 'closed'); END IF;
      IF EXISTS (SELECT 1 FROM p32.export_attempts WHERE export_id = p_export AND finished_at IS NULL
        AND started_at > clock_timestamp() - INTERVAL '1 minute') THEN RETURN jsonb_build_object('outcome', 'busy'); END IF;

      INSERT INTO p32.export_attempts (export_id, channel, requested_by) VALUES (p_export, p_channel, p_actor) RETURNING attempt_id INTO attempt;
      IF p_channel = 'api' AND batch.state IN ('ready', 'failed') THEN
        UPDATE p32.export_batches SET state = 'unknown' WHERE export_id = p_export;
      END IF;
      RETURN jsonb_build_object('outcome', 'started', 'attemptId', attempt, 'pack', batch.pack, 'checksum', batch.checksum,
        'recordCount', batch.record_count, 'importBatchId', batch.import_batch_id);
    END;
    $start$;

    -- คืนสถานะล่าสุดของแพ็ก ผลที่มีใบรับแล้วไม่ถอยกลับเพราะการถามครั้งหลังไม่สำเร็จ
    CREATE FUNCTION p32.record_export_attempt(p_attempt UUID, p_result TEXT, p_code TEXT, p_import_batch_id TEXT, p_errors JSONB)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $record$
    DECLARE
      batch p32.export_batches;
    BEGIN
      SELECT owner.* INTO batch FROM p32.export_batches AS owner
      WHERE owner.export_id = (SELECT export_id FROM p32.export_attempts WHERE attempt_id = p_attempt) FOR UPDATE;
      UPDATE p32.export_attempts SET finished_at = clock_timestamp(), result = p_result, code = p_code
      WHERE attempt_id = p_attempt AND finished_at IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'Export attempt is not open'; END IF;

      IF batch.state IN ('accepted', 'rejected') OR (batch.state = 'waiting' AND p_result IN ('unknown', 'failed')) THEN RETURN batch.state; END IF;
      UPDATE p32.export_batches SET state = p_result, import_batch_id = COALESCE(p_import_batch_id, import_batch_id), errors = p_errors
      WHERE export_id = batch.export_id;
      RETURN p_result;
    END;
    $record$;

    CREATE FUNCTION p32.get_export_overview(p_actor UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $overview$
      WITH mine AS MATERIALIZED (
        SELECT * FROM p32.course_offerings WHERE p32.manages_offering(p_actor, course_offering_id)
      )
      SELECT jsonb_build_object(
        'offerings', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('courseOfferingId', course_offering_id, 'courseCode', course_code,
            'academicYear', academic_year, 'termCode', term_code) ORDER BY academic_year DESC, term_code DESC, course_code) FROM mine
        ), '[]'),
        'exports', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('exportId', recent.export_id, 'batchId', recent.batch_id, 'courseCode', recent.course_code,
            'academicYear', recent.academic_year, 'termCode', recent.term_code, 'recordCount', recent.record_count, 'state', recent.state,
            'preparedAt', recent.prepared_at, 'preparedBy', recent.display_name, 'importBatchId', recent.import_batch_id, 'errors', recent.errors,
            'lastAttempt', (
              SELECT jsonb_build_object('at', started_at, 'channel', channel, 'code', code) FROM p32.export_attempts
              WHERE export_id = recent.export_id ORDER BY started_at DESC LIMIT 1
            )) ORDER BY recent.prepared_at DESC)
          FROM (
            SELECT batch.*, mine.course_code, mine.academic_year, mine.term_code, account.display_name
            FROM p32.export_batches AS batch JOIN mine USING (course_offering_id) JOIN p32.users AS account ON account.user_id = batch.prepared_by
            ORDER BY batch.prepared_at DESC LIMIT 20
          ) AS recent
        ), '[]')
      );
    $overview$;

    REVOKE ALL ON TABLE p32.export_batches, p32.export_records, p32.export_attempts FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.if03_source(UUID, UUID), p32.save_export(UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB), p32.read_export(UUID, UUID),
      p32.start_export_attempt(UUID, UUID, TEXT), p32.record_export_attempt(UUID, TEXT, TEXT, TEXT, JSONB), p32.get_export_overview(UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.if03_source(UUID, UUID), p32.save_export(UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB), p32.read_export(UUID, UUID),
      p32.start_export_attempt(UUID, UUID, TEXT), p32.record_export_attempt(UUID, TEXT, TEXT, TEXT, JSONB), p32.get_export_overview(UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.export_batches IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.export_batches) THEN
        RAISE EXCEPTION 'Exports exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.get_export_overview(UUID), p32.record_export_attempt(UUID, TEXT, TEXT, TEXT, JSONB), p32.start_export_attempt(UUID, UUID, TEXT),
      p32.read_export(UUID, UUID), p32.save_export(UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB), p32.if03_source(UUID, UUID);
    DROP TABLE p32.export_attempts, p32.export_records, p32.export_batches RESTRICT;
  `)
}
