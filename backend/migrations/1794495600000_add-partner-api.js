// CFR-01.02–01.04: ให้ P1P2 และ P3.1 ส่งแพ็กเข้ามาด้วย X-API-Key แพ็กรอคนตรวจเสมอ กุญแจส่งได้แต่ยืนยันนำเข้าไม่ได้
export function up(pgm) {
  pgm.sql(`
    -- เก็บเฉพาะ SHA-256 ของกุญแจสุ่ม 256 บิต กุญแจจริงแสดงครั้งเดียวตอนออก ออกและเพิกถอนด้วยคำสั่งของ p32_migrator เท่านั้น
    CREATE TABLE p32.partner_api_keys (
      key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      caller_system TEXT NOT NULL CHECK (caller_system IN ('P1P2', 'P31')),
      interfaces TEXT[] NOT NULL CHECK (interfaces <@ ARRAY['IF01', 'IF02']),
      key_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(key_hash) = 32),
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      expires_at TIMESTAMPTZ NOT NULL CHECK (isfinite(expires_at)),
      revoked_at TIMESTAMPTZ,
      last_used_at TIMESTAMPTZ,
      CHECK (expires_at > created_at AND expires_at <= created_at + INTERVAL '366 days')
    );

    -- content คือแพ็กที่ตัดเหลือช่องที่ตกลงแล้ว (import-pack.js) ลบทิ้งเมื่อยืนยันหรือไม่รับ
    CREATE TABLE p32.received_batches (
      received_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      interface_id TEXT NOT NULL CHECK (interface_id IN ('IF01', 'IF02')),
      source_system TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      academic_year INTEGER NOT NULL,
      term_code TEXT NOT NULL,
      digest TEXT NOT NULL,
      checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
      record_count INTEGER NOT NULL CHECK (record_count BETWEEN 1 AND 5000),
      content JSONB,
      key_id UUID NOT NULL REFERENCES p32.partner_api_keys (key_id),
      received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      rejected_by UUID REFERENCES p32.users (user_id),
      rejected_at TIMESTAMPTZ,
      reject_reason TEXT CHECK (char_length(reject_reason) BETWEEN 1 AND 500),
      UNIQUE (interface_id, source_system, batch_id),
      CHECK (num_nulls(rejected_by, rejected_at, reject_reason) IN (0, 3)),
      CHECK (rejected_at IS NULL OR content IS NULL)
    );
    CREATE INDEX received_batches_waiting_idx ON p32.received_batches (received_at) WHERE content IS NOT NULL;

    -- ใช้กับทุกทางนำเข้า: แพ็กที่ตอบผู้ส่งไปแล้วว่าไม่รับ หรือรหัสเดียวกันแต่เนื้อหาต่าง นำเข้าจากไฟล์ไม่ได้
    CREATE FUNCTION p32.close_received_batch()
      RETURNS TRIGGER LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $close$
    DECLARE
      sent p32.received_batches;
    BEGIN
      SELECT * INTO sent FROM p32.received_batches
      WHERE interface_id = NEW.interface_id AND source_system = NEW.source_system AND batch_id = NEW.batch_id FOR UPDATE;
      IF NOT FOUND THEN RETURN NEW; END IF;
      IF sent.rejected_at IS NOT NULL THEN RAISE EXCEPTION 'Batch was rejected' USING ERRCODE = 'P3202'; END IF;
      IF sent.digest <> NEW.digest THEN RAISE EXCEPTION 'Batch content differs' USING ERRCODE = 'P3201'; END IF;
      UPDATE p32.received_batches SET content = NULL WHERE received_id = sent.received_id;
      RETURN NEW;
    END;
    $close$;
    CREATE TRIGGER import_batches_close_received BEFORE INSERT ON p32.import_batches
      FOR EACH ROW EXECUTE FUNCTION p32.close_received_batch();

    CREATE FUNCTION p32.authenticate_partner(p_hash BYTEA)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $authenticate$
    DECLARE
      caller p32.partner_api_keys;
    BEGIN
      SELECT * INTO caller FROM p32.partner_api_keys
      WHERE key_hash = p_hash AND revoked_at IS NULL AND expires_at > clock_timestamp();
      IF NOT FOUND THEN RETURN NULL; END IF;
      UPDATE p32.partner_api_keys SET last_used_at = clock_timestamp()
      WHERE key_id = caller.key_id AND (last_used_at IS NULL OR last_used_at < clock_timestamp() - INTERVAL '1 minute');
      RETURN jsonb_build_object('keyId', caller.key_id, 'system', caller.caller_system, 'interfaces', caller.interfaces);
    END;
    $authenticate$;

    -- ใบรับผลตามซองกลาง
    CREATE FUNCTION p32.import_receipt(p_received p32.received_batches)
      RETURNS JSONB LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $receipt$
      SELECT jsonb_build_object(
        'import_batch_id', p_received.received_id,
        'status', CASE WHEN p_received.rejected_at IS NOT NULL THEN 'rejected' WHEN done.confirmed_at IS NOT NULL THEN 'committed' ELSE 'preview' END,
        'accepted_count', CASE WHEN p_received.rejected_at IS NULL THEN p_received.record_count ELSE 0 END,
        'rejected_count', CASE WHEN p_received.rejected_at IS NULL THEN 0 ELSE p_received.record_count END,
        'checksum', p_received.checksum,
        'committed_at', to_char(done.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'errors', CASE WHEN p_received.rejected_at IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('row', 0, 'field', 'batch', 'message', p_received.reject_reason)) END
      )
      FROM (SELECT) AS one LEFT JOIN p32.import_batches AS done ON done.interface_id = p_received.interface_id
        AND done.source_system = p_received.source_system AND done.batch_id = p_received.batch_id;
    $receipt$;

    -- ใช้ล็อกเดียวกับการยืนยันนำเข้า แพ็กรหัสเดียวกันจากไฟล์และ API จึงไม่ซ้อนกัน
    CREATE FUNCTION p32.receive_import_batch(p_key UUID, p_batch JSONB, p_content JSONB, p_checksum TEXT)
      RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '5s'
    AS $receive$
    DECLARE
      caller p32.partner_api_keys;
      stored p32.received_batches;
      imported TEXT;
    BEGIN
      PERFORM pg_advisory_xact_lock(32, 4);
      SELECT * INTO caller FROM p32.partner_api_keys
      WHERE key_id = p_key AND revoked_at IS NULL AND expires_at > clock_timestamp() FOR SHARE;
      IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'unauthenticated'); END IF;
      IF caller.caller_system <> p_batch->>'sourceSystem' OR NOT p_batch->>'interfaceId' = ANY (caller.interfaces) THEN
        RETURN jsonb_build_object('outcome', 'forbidden');
      END IF;

      SELECT * INTO stored FROM p32.received_batches
      WHERE interface_id = p_batch->>'interfaceId' AND source_system = p_batch->>'sourceSystem' AND batch_id = p_batch->>'batchId';
      IF FOUND THEN
        IF stored.digest <> p_batch->>'digest' THEN RETURN jsonb_build_object('outcome', 'conflict'); END IF;
        RETURN jsonb_build_object('outcome', 'known', 'receipt', p32.import_receipt(stored));
      END IF;
      SELECT digest INTO imported FROM p32.import_batches
      WHERE interface_id = p_batch->>'interfaceId' AND source_system = p_batch->>'sourceSystem' AND batch_id = p_batch->>'batchId';
      IF imported <> p_batch->>'digest' THEN RETURN jsonb_build_object('outcome', 'conflict'); END IF;
      IF imported IS NULL AND (SELECT count(*) FROM p32.received_batches WHERE source_system = caller.caller_system AND content IS NOT NULL) >= 100 THEN
        RETURN jsonb_build_object('outcome', 'full');
      END IF;

      INSERT INTO p32.received_batches (interface_id, source_system, batch_id, academic_year, term_code, digest, checksum, record_count, content, key_id)
      VALUES (p_batch->>'interfaceId', p_batch->>'sourceSystem', p_batch->>'batchId', (p_batch->>'academicYear')::integer, p_batch->>'termCode',
        p_batch->>'digest', p_checksum, jsonb_array_length(p_content->'rows'), CASE WHEN imported IS NULL THEN p_content END, p_key)
      RETURNING * INTO stored;
      RETURN jsonb_build_object('outcome', CASE WHEN imported IS NULL THEN 'created' ELSE 'known' END, 'receipt', p32.import_receipt(stored));
    END;
    $receive$;

    CREATE FUNCTION p32.get_partner_receipt(p_key UUID, p_received UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $status$
      SELECT p32.import_receipt(sent) FROM p32.received_batches AS sent
      JOIN p32.partner_api_keys AS caller ON caller.caller_system = sent.source_system AND sent.interface_id = ANY (caller.interfaces)
      WHERE sent.received_id = p_received AND caller.key_id = p_key AND caller.revoked_at IS NULL AND caller.expires_at > clock_timestamp();
    $status$;

    -- IF02 เปิดได้เมื่อดูแลรายวิชาในภาคเรียนนั้น และแพ็กไม่มีโครงงานของรายวิชาที่ตนไม่ได้ดูแล
    CREATE FUNCTION p32.can_review_import(p_actor UUID, p_received p32.received_batches)
      RETURNS BOOLEAN LANGUAGE plpgsql STABLE SET search_path TO pg_catalog, pg_temp
    AS $review$
    DECLARE
      mine UUID[];
    BEGIN
      IF p_received.content IS NULL THEN RETURN FALSE; END IF;
      IF p_received.interface_id = 'IF01' THEN RETURN p32.has_import_role(p_actor, 'system_admin'); END IF;
      IF NOT p32.has_import_role(p_actor, 'course_manager') THEN RETURN FALSE; END IF;
      mine := ARRAY(SELECT course_offering_id FROM p32.course_manager_assignments WHERE user_id = p_actor);
      RETURN EXISTS (
        SELECT 1 FROM p32.course_offerings WHERE course_offering_id = ANY (mine)
          AND academic_year = p_received.academic_year AND term_code = p_received.term_code
      ) AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_received.content->'rows') AS item(value)
        LEFT JOIN p32.course_offering_refs AS named ON named.ref = item.value->'data'->>'courseRef'
        LEFT JOIN p32.project_sources AS known ON known.source_system = p_received.source_system AND known.project_ref = item.value->'data'->>'projectRef'
        LEFT JOIN p32.projects AS project ON project.project_id = known.project_id
        WHERE named.course_offering_id <> ALL (mine) OR project.course_offering_id <> ALL (mine)
      );
    END;
    $review$;

    -- ผู้ดูแลระบบเห็นว่ามี IF02 ค้างอยู่แต่เปิดเนื้อหาไม่ได้ ใช้ติดตามแพ็กที่ไม่มีผู้ดูแลรายวิชาคนใดเห็น
    CREATE FUNCTION p32.list_received_batches(p_actor UUID, p_role TEXT)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT COALESCE(jsonb_agg(jsonb_build_object('receivedId', sent.received_id, 'interfaceId', sent.interface_id, 'sourceSystem', sent.source_system,
        'batchId', sent.batch_id, 'academicYear', sent.academic_year, 'termCode', sent.term_code, 'recordCount', sent.record_count,
        'receivedAt', sent.received_at, 'canOpen', p_role = 'course_manager' OR sent.interface_id = 'IF01') ORDER BY sent.received_at), '[]')
      FROM p32.received_batches AS sent
      WHERE sent.content IS NOT NULL AND p32.has_import_role(p_actor, p_role) AND CASE p_role
        WHEN 'system_admin' THEN TRUE ELSE sent.interface_id = 'IF02' AND p32.can_review_import(p_actor, sent) END;
    $list$;

    CREATE FUNCTION p32.read_received_batch(p_actor UUID, p_received UUID)
      RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $read$
      SELECT sent.content FROM p32.received_batches AS sent WHERE sent.received_id = p_received AND p32.can_review_import(p_actor, sent);
    $read$;

    CREATE FUNCTION p32.reject_received_batch(p_actor UUID, p_received UUID, p_reason TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '2s'
    AS $reject$
    DECLARE
      sent p32.received_batches;
    BEGIN
      PERFORM pg_advisory_xact_lock_shared(32, 1);
      PERFORM pg_advisory_xact_lock(32, 4);
      PERFORM 1 FROM p32.course_manager_assignments WHERE user_id = p_actor ORDER BY course_offering_id FOR SHARE;
      SELECT * INTO sent FROM p32.received_batches WHERE received_id = p_received FOR UPDATE;
      IF NOT FOUND OR NOT p32.can_review_import(p_actor, sent) THEN RETURN 'received_not_found'; END IF;
      UPDATE p32.received_batches SET content = NULL, rejected_by = p_actor, rejected_at = clock_timestamp(), reject_reason = p_reason
      WHERE received_id = p_received;
      RETURN 'saved';
    END;
    $reject$;

    REVOKE ALL ON TABLE p32.partner_api_keys, p32.received_batches FROM PUBLIC, p32_app;
    REVOKE ALL ON FUNCTION p32.close_received_batch(), p32.import_receipt(p32.received_batches), p32.can_review_import(UUID, p32.received_batches),
      p32.authenticate_partner(BYTEA), p32.receive_import_batch(UUID, JSONB, JSONB, TEXT), p32.get_partner_receipt(UUID, UUID),
      p32.list_received_batches(UUID, TEXT), p32.read_received_batch(UUID, UUID), p32.reject_received_batch(UUID, UUID, TEXT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.authenticate_partner(BYTEA), p32.receive_import_batch(UUID, JSONB, JSONB, TEXT), p32.get_partner_receipt(UUID, UUID),
      p32.list_received_batches(UUID, TEXT), p32.read_received_batch(UUID, UUID), p32.reject_received_batch(UUID, UUID, TEXT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.partner_api_keys, p32.received_batches IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.partner_api_keys) THEN
        RAISE EXCEPTION 'Partner keys or received batches exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP TRIGGER import_batches_close_received ON p32.import_batches;
    DROP FUNCTION p32.reject_received_batch(UUID, UUID, TEXT), p32.read_received_batch(UUID, UUID), p32.list_received_batches(UUID, TEXT),
      p32.can_review_import(UUID, p32.received_batches), p32.get_partner_receipt(UUID, UUID), p32.receive_import_batch(UUID, JSONB, JSONB, TEXT),
      p32.import_receipt(p32.received_batches), p32.authenticate_partner(BYTEA), p32.close_received_batch();
    DROP TABLE p32.received_batches, p32.partner_api_keys RESTRICT;
  `)
}
