export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.list_student_report_projects(p_actor UUID, p_after UUID)
      RETURNS TABLE (
        project_id UUID, group_label TEXT, course_code TEXT, academic_year INTEGER, term_code TEXT
      )
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $projects$
      SELECT project.project_id, project.group_label, offering.course_code, offering.academic_year, offering.term_code
      FROM p32.project_participants AS member
      JOIN p32.users AS student ON student.user_id = member.user_id
      JOIN p32.user_roles AS role ON role.user_id = student.user_id AND role.role_code = 'student'
      JOIN p32.projects AS project ON project.project_id = member.project_id
      JOIN p32.course_offerings AS offering ON offering.course_offering_id = project.course_offering_id
      WHERE member.user_id = p_actor AND member.relationship = 'student'
        AND student.is_active AND student.email_verified_at IS NOT NULL
        AND (p_after IS NULL OR project.project_id > p_after)
      ORDER BY project.project_id
      LIMIT 21;
    $projects$;

    REVOKE ALL ON FUNCTION p32.list_student_report_projects(UUID, UUID) FROM PUBLIC, p32_app;
    GRANT EXECUTE ON FUNCTION p32.list_student_report_projects(UUID, UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.list_student_report_projects(UUID, UUID) RESTRICT;')
}
