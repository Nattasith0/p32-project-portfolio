export function up(pgm) {
  pgm.sql(`
    CREATE TABLE p32.report_notification_reads (
      user_id UUID REFERENCES p32.users (user_id),
      project_id UUID,
      round_number SMALLINT,
      version_number INTEGER,
      event_kind TEXT CHECK (event_kind IN ('submitted', 'changes_requested', 'advisor_approved')),
      PRIMARY KEY (user_id, project_id, round_number, version_number, event_kind),
      FOREIGN KEY (project_id, round_number, version_number)
        REFERENCES p32.report_versions (project_id, round_number, version_number) ON DELETE CASCADE
    );

    REVOKE ALL ON TABLE p32.report_notification_reads FROM PUBLIC, p32_app;

    CREATE FUNCTION p32.active_report_notifications(p_actor UUID, p_project UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, round_number SMALLINT, version_number INTEGER,
        event_kind TEXT, occurred_at TIMESTAMPTZ
      )
      LANGUAGE sql STABLE
      SET search_path TO pg_catalog, pg_temp
    AS $events$
      SELECT pending.project_id, pending.group_label, round.number, pending.version_number,
        'submitted'::TEXT, pending.submitted_at
      FROM (VALUES (1::SMALLINT), (2::SMALLINT), (3::SMALLINT)) AS round(number)
      CROSS JOIN LATERAL p32.pending_advisor_reports(p_actor, p_project, round.number, NULL) AS pending
      UNION ALL
      SELECT project.project_id, project.group_label, latest.round_number, latest.version_number,
        'changes_requested'::TEXT, review.reviewed_at
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = student.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id
      CROSS JOIN LATERAL (
        SELECT DISTINCT ON (version.round_number) version.round_number, version.version_number
        FROM p32.report_versions AS version
        WHERE version.project_id = project.project_id AND version.round_number BETWEEN 1 AND 3
        ORDER BY version.round_number, version.version_number DESC
      ) AS latest
      JOIN p32.report_reviews AS review
        ON review.project_id = project.project_id AND review.round_number = latest.round_number
        AND review.version_number = latest.version_number AND review.review_stage = 'advisor'
        AND review.decision = 'changes_requested'
      WHERE member.user_id = p_actor AND member.relationship = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
        AND (p_project IS NULL OR project.project_id = p_project)
      UNION ALL
      SELECT approved.project_id, approved.group_label, round.number, approved.version_number,
        'advisor_approved'::TEXT, approved.approved_at
      FROM (VALUES (1::SMALLINT), (2::SMALLINT), (3::SMALLINT)) AS round(number)
      CROSS JOIN LATERAL p32.signed_reports_for_course_manager(p_actor, p_project, round.number, NULL) AS approved
      WHERE NOT EXISTS (
        SELECT 1 FROM p32.report_reviews AS review
        WHERE review.project_id = approved.project_id AND review.round_number = round.number
          AND review.version_number = approved.version_number AND review.review_stage = 'course_manager'
      );
    $events$;

    CREATE FUNCTION p32.list_unread_report_notifications(p_actor UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, round_number SMALLINT, version_number INTEGER,
        event_kind TEXT, occurred_at TIMESTAMPTZ
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $list$
      SELECT event.*
      FROM p32.active_report_notifications(p_actor, NULL) AS event
      WHERE NOT EXISTS (
        SELECT 1 FROM p32.report_notification_reads AS receipt
        WHERE receipt.user_id = p_actor AND receipt.project_id = event.project_id
          AND receipt.round_number = event.round_number AND receipt.version_number = event.version_number
          AND receipt.event_kind = event.event_kind
      )
      ORDER BY event.occurred_at DESC, event.project_id, event.round_number, event.version_number, event.event_kind
      LIMIT 21;
    $list$;

    CREATE FUNCTION p32.mark_report_notification_read(
      p_actor UUID, p_project UUID, p_round SMALLINT, p_version INTEGER, p_event TEXT
    )
      RETURNS BOOLEAN
      LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $mark$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM p32.active_report_notifications(p_actor, p_project) AS event
        WHERE event.project_id = p_project AND event.round_number = p_round
          AND event.version_number = p_version AND event.event_kind = p_event
      ) THEN
        RETURN FALSE;
      END IF;

      INSERT INTO p32.report_notification_reads (user_id, project_id, round_number, version_number, event_kind)
      VALUES (p_actor, p_project, p_round, p_version, p_event)
      ON CONFLICT DO NOTHING;

      RETURN TRUE;
    END;
    $mark$;

    REVOKE ALL ON FUNCTION p32.active_report_notifications(UUID, UUID),
      p32.list_unread_report_notifications(UUID),
      p32.mark_report_notification_read(UUID, UUID, SMALLINT, INTEGER, TEXT)
      FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_unread_report_notifications(UUID),
      p32.mark_report_notification_read(UUID, UUID, SMALLINT, INTEGER, TEXT)
      TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    DROP FUNCTION p32.mark_report_notification_read(UUID, UUID, SMALLINT, INTEGER, TEXT);
    DROP FUNCTION p32.list_unread_report_notifications(UUID);
    DROP FUNCTION p32.active_report_notifications(UUID, UUID);
    DROP TABLE p32.report_notification_reads;
  `)
}
