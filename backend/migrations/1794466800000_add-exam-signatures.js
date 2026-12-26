// CFR-07.03–07.08: รับรองคำขอสอบแบบลงลายเซ็นใน ENG.P.03 และจำนวนสมาชิกสำหรับวางช่องของแบบฟอร์ม
// สำเนาที่ลงลายเซ็นเก็บใน exam_advisor_reviews เหมือน PDF ที่อาจารย์แนบเอง และใช้กฎรับรองเดิม
// ตารางนี้เพิ่มเฉพาะรหัสอ้างอิงที่พิมพ์ในเอกสาร ผู้ลงนาม และเวลา ต้นฉบับใน exam_requests ไม่ถูกแก้
export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.exam_signatures (
      reference UUID PRIMARY KEY,
      request_id UUID NOT NULL UNIQUE REFERENCES p32.exam_advisor_reviews (request_id) ON DELETE RESTRICT,
      signed_by UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      signed_at TIMESTAMPTZ NOT NULL CHECK (isfinite(signed_at))
    );
    REVOKE ALL ON TABLE p32.exam_signatures FROM PUBLIC, p32_app;

    -- จำนวนนักศึกษาในโครงงาน ให้เฉพาะที่ปรึกษาของโครงงาน คนอื่นได้ NULL
    CREATE FUNCTION p32.count_advised_students(p_actor UUID, p_project UUID)
      RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $members$
      SELECT (SELECT count(*)::INTEGER FROM p32.project_participants AS member
        WHERE member.project_id = p_project AND member.relationship = 'student')
      WHERE p32.is_active_advisor(p_actor) AND EXISTS (SELECT 1 FROM p32.project_participants AS assignment
        WHERE assignment.project_id = p_project AND assignment.user_id = p_actor AND assignment.relationship = 'advisor');
    $members$;

    -- ให้ข้อมูลเฉพาะที่ปรึกษาของโครงงาน และเฉพาะรูปลายเซ็นของผู้เรียกเอง
    CREATE FUNCTION p32.get_exam_signing_material(p_actor UUID, p_request UUID)
      RETURNS TABLE (outcome TEXT, document_pdf BYTEA, signature_image BYTEA, signer_name TEXT, signed_at TIMESTAMPTZ, signature_version TEXT, member_count INTEGER)
      LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $material$
    BEGIN
      SELECT req.form_pdf, u.display_name, p32.count_advised_students(p_actor, req.project_id)
      INTO document_pdf, signer_name, member_count
      FROM p32.exam_requests AS req
      JOIN p32.project_participants AS assignment ON assignment.project_id = req.project_id
        AND assignment.user_id = p_actor AND assignment.relationship = 'advisor'
      JOIN p32.users AS u ON u.user_id = assignment.user_id
      WHERE req.request_id = p_request AND p32.is_active_advisor(p_actor);
      IF NOT FOUND THEN outcome := 'not_found'; RETURN NEXT; RETURN; END IF;

      IF NOT p32.exam_request_awaits_advisor(p_request) THEN
        outcome := 'not_pending';
      ELSE
        SELECT s.image, s.uploaded_at::TEXT INTO signature_image, signature_version FROM p32.get_my_signature(p_actor) AS s;
        outcome := CASE WHEN signature_image IS NULL THEN 'signature_required' ELSE 'ready' END;
      END IF;
      IF outcome <> 'ready' THEN document_pdf := NULL; signer_name := NULL; END IF;
      signed_at := clock_timestamp();
      RETURN NEXT;
    END;
    $material$;

    CREATE FUNCTION p32.certify_exam_request_with_signature(
      p_actor UUID, p_request UUID, p_note TEXT, p_signed_pdf BYTEA,
      p_reference UUID, p_signed_at TIMESTAMPTZ, p_signature_version TIMESTAMPTZ
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $sign$
    DECLARE
      result TEXT;
    BEGIN
      -- ล็อกเดียวกับการถอนความยินยอมและการเปลี่ยนรูป รูปที่ถอนหรือเปลี่ยนระหว่างสร้างสำเนาจึงใช้รับรองไม่ได้
      PERFORM p32.lock_consent(p_actor);
      IF p_reference IS NULL OR NOT EXISTS (SELECT 1 FROM p32.get_my_signature(p_actor) AS s WHERE s.uploaded_at = p_signature_version) THEN
        RETURN 'signature_changed';
      END IF;
      -- เวลาที่พิมพ์ในเอกสารต้องเป็นเวลาของการรับรองครั้งนี้
      IF p_signed_at IS NULL OR p_signed_at NOT BETWEEN clock_timestamp() - INTERVAL '2 minutes' AND clock_timestamp() THEN
        RETURN 'expired';
      END IF;

      result := p32.record_exam_advisor_review(p_actor, p_request, 'certified', p_note, p_signed_pdf);
      IF result = 'saved' THEN
        INSERT INTO p32.exam_signatures (reference, request_id, signed_by, signed_at)
        VALUES (p_reference, p_request, p_actor, p_signed_at);
        RETURN 'approved';
      END IF;
      RETURN CASE result WHEN 'conflict' THEN 'not_pending' ELSE result END;
    END;
    $sign$;

    REVOKE ALL ON FUNCTION p32.count_advised_students(UUID, UUID), p32.get_exam_signing_material(UUID, UUID),
      p32.certify_exam_request_with_signature(UUID, UUID, TEXT, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.count_advised_students(UUID, UUID), p32.get_exam_signing_material(UUID, UUID),
      p32.certify_exam_request_with_signature(UUID, UUID, TEXT, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.exam_signatures IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.exam_signatures) THEN
        RAISE EXCEPTION 'Exam signatures exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.certify_exam_request_with_signature(UUID, UUID, TEXT, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ),
      p32.get_exam_signing_material(UUID, UUID), p32.count_advised_students(UUID, UUID);
    DROP TABLE p32.exam_signatures RESTRICT;
  `)
}
