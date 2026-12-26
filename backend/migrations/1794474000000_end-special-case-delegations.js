// FR-14.05–14.06: ผู้รับมอบบันทึกกรณีพิเศษต้องเป็นที่ปรึกษาหรือกรรมการสอบของโครงงานนั้น
// เมื่อถูกถอนจากทั้งสองหน้าที่ การมอบหมายสิ้นสุดถาวร กลับเข้ามาใหม่ต้องมอบหมายใหม่ กรณีและประวัติเดิมคงอยู่
// แถวประวัติที่ระบบสิ้นสุดให้ มี user_id และ assigned_by เป็น NULL ส่วนที่ผู้ดูแลถอนเองยังมี assigned_by
const CAN_RECORD = (projectRule) => `
    CREATE OR REPLACE FUNCTION p32.can_record_special_case(p_actor UUID, p_project UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $scope$
      SELECT EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project))
        OR (
          p_actor = p32.special_case_recorder(p_project) AND EXISTS (
            SELECT 1 FROM p32.users AS account JOIN p32.user_roles AS role USING (user_id)
            WHERE account.user_id = p_actor AND account.is_active AND account.email_verified_at IS NOT NULL
              AND role.role_code IN ('advisor', 'examiner')
          )${projectRule}
        ) IS TRUE;
    $scope$;`

const SET_RECORDER = (lockPlaces, projectRule) => `
    CREATE OR REPLACE FUNCTION p32.set_special_case_recorder(p_actor UUID, p_project UUID, p_username TEXT)
      RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $delegate$
    DECLARE recorder UUID;
    BEGIN
      IF p_project IS NULL OR NOT EXISTS (
        SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project)
      ) THEN RETURN 'not_found'; END IF;${lockPlaces}
      PERFORM project_id FROM p32.projects WHERE project_id = p_project FOR UPDATE;
      IF NOT EXISTS (SELECT 1 FROM p32.continuation_projects(p_actor, 'course_manager', p_project)) THEN RETURN 'not_found'; END IF;

      IF p_username IS NOT NULL THEN
        SELECT account.user_id INTO recorder FROM p32.users AS account
        WHERE account.username = p_username AND account.is_active AND account.email_verified_at IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM p32.user_roles AS role WHERE role.user_id = account.user_id AND role.role_code IN ('advisor', 'examiner')
          )${projectRule};
        IF NOT FOUND THEN RETURN 'invalid'; END IF;
      END IF;
      IF p32.special_case_recorder(p_project) IS DISTINCT FROM recorder THEN
        INSERT INTO p32.special_case_delegations (project_id, user_id, assigned_by) VALUES (p_project, recorder, p_actor);
      END IF;
      RETURN 'saved';
    END;
    $delegate$;`

export function up(pgm) {
  pgm.sql(`
    ALTER TABLE p32.special_case_delegations ALTER COLUMN assigned_by DROP NOT NULL;
    ALTER TABLE p32.special_case_delegations ADD CONSTRAINT special_case_delegations_system_end_check
      CHECK (assigned_by IS NOT NULL OR user_id IS NULL);

    -- ที่ปรึกษาปัจจุบัน หรือประธาน/กรรมการในกำหนดสอบฉบับล่าสุดของคำขอสอบ พร้อมบทบาทที่ตรงกัน
    -- ไม่ดูสถานะบัญชี การระงับบัญชีชั่วคราวจึงไม่ทำให้การมอบหมายสิ้นสุดถาวร
    CREATE FUNCTION p32.is_special_case_candidate(p_user UUID, p_project UUID)
      RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp
    AS $candidate$
      SELECT EXISTS (
        SELECT 1 FROM p32.project_participants AS place
        JOIN p32.user_roles AS role ON role.user_id = place.user_id AND role.role_code = 'advisor'
        WHERE place.project_id = p_project AND place.user_id = p_user AND place.relationship = 'advisor'
      ) OR EXISTS (
        SELECT 1 FROM p32.exam_requests AS req
        JOIN p32.exam_schedule_members AS place ON place.request_id = req.request_id
        JOIN p32.user_roles AS role ON role.user_id = place.user_id AND role.role_code = 'examiner'
        WHERE req.project_id = p_project AND place.user_id = p_user AND place.member_role IN ('chair', 'member')
          AND place.revision = (SELECT max(latest.revision) FROM p32.exam_schedule_revisions AS latest WHERE latest.request_id = req.request_id)
      );
    $candidate$;
${CAN_RECORD(' AND p32.is_special_case_candidate(p_actor, p_project)')}
${SET_RECORDER(`

      -- รอการถอนที่กำลังทำอยู่ให้จบก่อน และให้การถอนที่มาทีหลังเห็นการมอบหมายนี้ ล็อกก่อนแถวโครงงานเพื่อไม่ให้รอกันเป็นวง
      IF p_username IS NOT NULL THEN
        PERFORM 1 FROM p32.user_roles AS role JOIN p32.users AS account USING (user_id)
        WHERE account.username = p_username AND role.role_code IN ('advisor', 'examiner') ORDER BY role.role_code FOR SHARE OF role;
        PERFORM 1 FROM p32.project_participants AS place JOIN p32.users AS account USING (user_id)
        WHERE account.username = p_username AND place.project_id = p_project AND place.relationship = 'advisor' FOR SHARE OF place;
        PERFORM 1 FROM p32.exam_requests WHERE project_id = p_project ORDER BY request_id FOR SHARE;
      END IF;`, ' AND p32.is_special_case_candidate(account.user_id, p_project)')}

    CREATE FUNCTION p32.end_special_case_delegations(p_project UUID, p_user UUID)
      RETURNS VOID LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp
    AS $end$
    DECLARE
      target UUID;
      recorder UUID;
    BEGIN
      FOR target IN
        SELECT DISTINCT project_id FROM p32.special_case_delegations
        WHERE (p_project IS NULL OR project_id = p_project) AND (p_user IS NULL OR user_id = p_user) ORDER BY project_id
      LOOP
        recorder := p32.special_case_recorder(target);
        CONTINUE WHEN recorder IS NULL OR p32.is_special_case_candidate(recorder, target);
        PERFORM project_id FROM p32.projects WHERE project_id = target FOR UPDATE;
        recorder := p32.special_case_recorder(target);
        IF recorder IS NOT NULL AND NOT p32.is_special_case_candidate(recorder, target) THEN
          INSERT INTO p32.special_case_delegations (project_id, user_id, assigned_by) VALUES (target, NULL, NULL);
        END IF;
      END LOOP;
    END;
    $end$;

    CREATE FUNCTION p32.end_removed_special_case_recorder()
      RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
    AS $trigger$
    BEGIN
      IF TG_TABLE_NAME = 'exam_schedule_revisions' THEN
        PERFORM p32.end_special_case_delegations(req.project_id, NULL) FROM p32.exam_requests AS req WHERE req.request_id = NEW.request_id;
      ELSIF TG_TABLE_NAME = 'project_participants' THEN
        PERFORM p32.end_special_case_delegations(OLD.project_id, OLD.user_id);
      ELSE
        PERFORM p32.end_special_case_delegations(NULL, OLD.user_id);
      END IF;
      RETURN NULL;
    END;
    $trigger$;

    -- ตรวจตอน commit เพื่อให้การเขียนรายชื่อใหม่ทั้งชุดที่ยังมีคนเดิมไม่ถือว่าเป็นการถอน
    CREATE CONSTRAINT TRIGGER end_special_case_recorder AFTER DELETE OR UPDATE ON p32.project_participants
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION p32.end_removed_special_case_recorder();
    CREATE CONSTRAINT TRIGGER end_special_case_recorder AFTER DELETE OR UPDATE ON p32.user_roles
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION p32.end_removed_special_case_recorder();
    CREATE CONSTRAINT TRIGGER end_special_case_recorder AFTER INSERT ON p32.exam_schedule_revisions
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION p32.end_removed_special_case_recorder();

    REVOKE ALL ON FUNCTION p32.is_special_case_candidate(UUID, UUID), p32.end_special_case_delegations(UUID, UUID),
      p32.end_removed_special_case_recorder() FROM PUBLIC, p32_app;

    -- การมอบหมายเดิมที่ผู้รับไม่ได้อยู่ในโครงงานแล้วสิ้นสุดตั้งแต่ตอนลง
    SELECT p32.end_special_case_delegations(NULL, NULL);
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32.special_case_delegations IN ACCESS EXCLUSIVE MODE;
    DO $guard$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32.special_case_delegations WHERE assigned_by IS NULL) THEN
        RAISE EXCEPTION 'Delegations ended by the system exist. Preserve them before reverting';
      END IF;
    END;
    $guard$;
    DROP TRIGGER end_special_case_recorder ON p32.exam_schedule_revisions;
    DROP TRIGGER end_special_case_recorder ON p32.user_roles;
    DROP TRIGGER end_special_case_recorder ON p32.project_participants;
    DROP FUNCTION p32.end_removed_special_case_recorder(), p32.end_special_case_delegations(UUID, UUID);
${CAN_RECORD('')}
${SET_RECORDER('', '')}
    DROP FUNCTION p32.is_special_case_candidate(UUID, UUID);
    ALTER TABLE p32.special_case_delegations DROP CONSTRAINT special_case_delegations_system_end_check;
    ALTER TABLE p32.special_case_delegations ALTER COLUMN assigned_by SET NOT NULL;
  `)
}
