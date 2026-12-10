export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.get_course_report_progress_summary(p_actor UUID, p_offering UUID, p_round SMALLINT)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $export$
      SELECT jsonb_build_object(
        'courseCode', offering.course_code, 'academicYear', offering.academic_year, 'termCode', offering.term_code,
        'projects', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'groupLabel', signed.group_label, 'versionNumber', signed.version_number,
            'approvedAt', signed.approved_at, 'reviewedAt', review.reviewed_at,
            'progressSummary', version.progress_summary, 'nextSteps', version.next_steps
          ) ORDER BY signed.group_label, signed.project_id)
          FROM p32.signed_reports_for_course_manager(p_actor, NULL, p_round, NULL) AS signed
          JOIN p32.projects AS project ON project.project_id = signed.project_id
          JOIN p32.report_versions AS version
            ON version.project_id = signed.project_id AND version.round_number = p_round
            AND version.version_number = signed.version_number
          LEFT JOIN p32.report_reviews AS review
            ON review.project_id = signed.project_id AND review.round_number = p_round
            AND review.version_number = signed.version_number
            AND review.review_stage = 'course_manager' AND review.decision = 'reviewed'
          WHERE project.course_offering_id = offering.course_offering_id
        ), '[]'::jsonb)
      )
      FROM p32.course_content_scope(p_actor, p_offering) AS scope
      JOIN p32.course_offerings AS offering USING (course_offering_id)
      WHERE scope.can_manage AND offering.course_offering_id = p_offering
        AND p_round BETWEEN 1 AND 3;
    $export$;

    REVOKE ALL ON FUNCTION p32.get_course_report_progress_summary(UUID, UUID, SMALLINT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_course_report_progress_summary(UUID, UUID, SMALLINT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.get_course_report_progress_summary(UUID, UUID, SMALLINT)')
}
