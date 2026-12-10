export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.get_course_report_submission_status(p_actor UUID, p_offering UUID, p_round SMALLINT)
      RETURNS JSONB
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $export$
      SELECT jsonb_build_object(
        'courseCode', offering.course_code, 'academicYear', offering.academic_year, 'termCode', offering.term_code,
        'projects', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'groupLabel', project.group_label,
            'versionNumber', signed.version_number,
            'approvedAt', signed.approved_at,
            'reviewedAt', review.reviewed_at
          ) ORDER BY project.group_label, project.project_id)
          FROM p32.projects AS project
          LEFT JOIN p32.signed_reports_for_course_manager(p_actor, NULL, p_round, NULL) AS signed
            ON signed.project_id = project.project_id
          LEFT JOIN p32.report_reviews AS review
            ON review.project_id = project.project_id AND review.round_number = p_round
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

    REVOKE ALL ON FUNCTION p32.get_course_report_submission_status(UUID, UUID, SMALLINT) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.get_course_report_submission_status(UUID, UUID, SMALLINT) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.get_course_report_submission_status(UUID, UUID, SMALLINT)')
}
