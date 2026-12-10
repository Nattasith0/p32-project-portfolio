export function up(pgm) {
  pgm.sql(`
    CREATE FUNCTION p32.can_read_engse212_forms(p_actor UUID)
      RETURNS BOOLEAN
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO pg_catalog, pg_temp
    AS $forms$
      SELECT EXISTS (
        SELECT 1
        FROM p32.course_offerings AS offering
        CROSS JOIN LATERAL p32.course_content_scope(p_actor, offering.course_offering_id) AS scope
        WHERE offering.course_code = 'ENGSE212'
          AND offering.academic_year = 2569
          AND offering.term_code = '2'
      );
    $forms$;

    REVOKE ALL ON FUNCTION p32.can_read_engse212_forms(UUID) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION p32.can_read_engse212_forms(UUID) TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql('DROP FUNCTION p32.can_read_engse212_forms(UUID)')
}
