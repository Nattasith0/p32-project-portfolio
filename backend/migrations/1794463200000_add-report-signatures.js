// CFR-07.03–07.05: อนุมัติรายงานแบบลงลายเซ็นในระบบ
// สำเนาที่ลงลายเซ็นเก็บใน report_approval_documents เหมือน PDF ที่อาจารย์แนบเอง และใช้กฎอนุมัติเดิม
// ตารางนี้เพิ่มเฉพาะรหัสอ้างอิงที่พิมพ์ในเอกสาร ผู้ลงนาม และเวลา ต้นฉบับใน report_versions ไม่ถูกแก้
export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.report_signatures (
      reference UUID PRIMARY KEY,
      evidence_id UUID NOT NULL UNIQUE REFERENCES p32.report_approval_documents (evidence_id) ON DELETE RESTRICT,
      signed_by UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      signed_at TIMESTAMPTZ NOT NULL CHECK (isfinite(signed_at))
    );
    REVOKE ALL ON TABLE p32.report_signatures FROM PUBLIC, p32_app;

    -- ให้ข้อมูลเฉพาะที่ปรึกษาของโครงงาน และเฉพาะรูปลายเซ็นของผู้เรียกเอง
    CREATE FUNCTION p32.get_report_signing_material(p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER)
      RETURNS TABLE (outcome TEXT, document_pdf BYTEA, signature_image BYTEA, signer_name TEXT, signed_at TIMESTAMPTZ, signature_version TEXT)
      LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $material$
    DECLARE
      latest_version INTEGER;
    BEGIN
      SELECT u.display_name INTO signer_name
      FROM p32.project_participants AS assignment JOIN p32.users AS u ON u.user_id = assignment.user_id
      WHERE assignment.user_id = p_actor AND assignment.project_id = p_project
        AND assignment.relationship = 'advisor' AND p32.is_active_advisor(p_actor);
      IF NOT FOUND THEN outcome := 'not_found'; RETURN NEXT; RETURN; END IF;

      SELECT v.version_number, v.document_pdf INTO latest_version, document_pdf FROM p32.report_versions AS v
      WHERE v.project_id = p_project AND v.round_number = p_round ORDER BY v.version_number DESC LIMIT 1;
      IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM p32.report_versions AS v
          WHERE v.project_id = p_project AND v.round_number = p_round AND v.version_number = p_version) THEN
        outcome := 'not_found';
      ELSIF p_version <> latest_version OR EXISTS (SELECT 1 FROM p32.report_reviews AS r
          WHERE r.project_id = p_project AND r.round_number = p_round AND r.version_number = p_version AND r.review_stage = 'advisor') THEN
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

    CREATE FUNCTION p32.approve_report_with_signature(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER,
      p_signed_pdf BYTEA, p_reference UUID, p_signed_at TIMESTAMPTZ, p_signature_version TIMESTAMPTZ
    ) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $sign$
    DECLARE
      result TEXT;
    BEGIN
      -- ล็อกเดียวกับการถอนความยินยอมและการเปลี่ยนรูป รูปที่ถอนหรือเปลี่ยนระหว่างสร้างสำเนาจึงใช้อนุมัติไม่ได้
      PERFORM p32.lock_consent(p_actor);
      IF p_reference IS NULL OR NOT EXISTS (SELECT 1 FROM p32.get_my_signature(p_actor) AS s WHERE s.uploaded_at = p_signature_version) THEN
        RETURN 'signature_changed';
      END IF;
      -- เวลาที่พิมพ์ในเอกสารต้องเป็นเวลาของการอนุมัติครั้งนี้
      IF p_signed_at IS NULL OR p_signed_at NOT BETWEEN clock_timestamp() - INTERVAL '2 minutes' AND clock_timestamp() THEN
        RETURN 'expired';
      END IF;

      result := p32.approve_report_with_pdf(p_actor, p_project, p_round, p_version, p_signed_pdf);
      IF result = 'approved' THEN
        INSERT INTO p32.report_signatures (reference, evidence_id, signed_by, signed_at)
        SELECT p_reference, d.evidence_id, p_actor, p_signed_at FROM p32.report_approval_documents AS d
        WHERE d.project_id = p_project AND d.round_number = p_round AND d.version_number = p_version;
      END IF;
      RETURN result;
    END;
    $sign$;

    REVOKE ALL ON FUNCTION p32.get_report_signing_material(UUID, UUID, SMALLINT, INTEGER),
      p32.approve_report_with_signature(UUID, UUID, SMALLINT, INTEGER, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_report_signing_material(UUID, UUID, SMALLINT, INTEGER),
      p32.approve_report_with_signature(UUID, UUID, SMALLINT, INTEGER, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.report_signatures IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.report_signatures) THEN
        RAISE EXCEPTION 'Report signatures exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP FUNCTION p32.approve_report_with_signature(UUID, UUID, SMALLINT, INTEGER, BYTEA, UUID, TIMESTAMPTZ, TIMESTAMPTZ),
      p32.get_report_signing_material(UUID, UUID, SMALLINT, INTEGER);
    DROP TABLE p32.report_signatures RESTRICT;
  `)
}
