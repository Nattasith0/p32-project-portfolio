export function up(pgm) {
  pgm.sql(`
    CREATE SCHEMA p32_import_mock;

    CREATE TABLE p32_import_mock.batches (
      receipt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      interface_id TEXT NOT NULL,
      source_system TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      academic_year_id TEXT NOT NULL,
      term_id TEXT NOT NULL,
      reference_version TEXT NOT NULL,
      package_digest TEXT NOT NULL,
      confirmed_by UUID NOT NULL REFERENCES p32.users (user_id) ON DELETE RESTRICT,
      confirmed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

      CONSTRAINT mock_import_source_valid
        CHECK ((interface_id, source_system) IN (('IF01', 'P1P2'), ('IF02', 'P31'))),
      CONSTRAINT mock_import_batch_fields_valid
        CHECK (
          batch_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
          AND academic_year_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
          AND term_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
          AND reference_version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
        ),
      CONSTRAINT mock_import_batch_digest_valid
        CHECK (char_length(package_digest) = 64 AND package_digest ~ '^[0-9a-f]{64}$'),
      CONSTRAINT mock_import_confirmed_at_finite CHECK (isfinite(confirmed_at)),
      CONSTRAINT mock_import_batch_identity UNIQUE (interface_id, source_system, batch_id),
      CONSTRAINT mock_import_receipt_source UNIQUE (receipt_id, interface_id, source_system)
    );

    CREATE TABLE p32_import_mock.record_versions (
      receipt_id UUID NOT NULL,
      interface_id TEXT NOT NULL,
      source_system TEXT NOT NULL,
      source_record_id TEXT NOT NULL,
      source_record_version BIGINT NOT NULL,
      target_id TEXT NOT NULL,
      record_digest TEXT NOT NULL,

      CONSTRAINT mock_import_record_identity
        PRIMARY KEY (interface_id, source_system, source_record_id, source_record_version),
      CONSTRAINT mock_import_record_receipt_fk
        FOREIGN KEY (receipt_id, interface_id, source_system)
        REFERENCES p32_import_mock.batches (receipt_id, interface_id, source_system)
        ON DELETE RESTRICT,
      CONSTRAINT mock_import_batch_target_unique UNIQUE (receipt_id, target_id),
      CONSTRAINT mock_import_record_fields_valid
        CHECK (
          source_record_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
          AND source_record_version BETWEEN 1 AND 9007199254740991
          AND target_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$'
        ),
      CONSTRAINT mock_import_record_digest_valid
        CHECK (char_length(record_digest) = 64 AND record_digest ~ '^[0-9a-f]{64}$')
    );

    REVOKE ALL ON SCHEMA p32_import_mock FROM PUBLIC, p32_app;
    REVOKE ALL ON TABLE p32_import_mock.batches, p32_import_mock.record_versions
      FROM PUBLIC, p32_app;

    GRANT USAGE ON SCHEMA p32_import_mock TO p32_app;
    GRANT SELECT, INSERT ON TABLE p32_import_mock.batches, p32_import_mock.record_versions TO p32_app;
  `)
}

export function down(pgm) {
  pgm.sql(`
    LOCK TABLE p32_import_mock.batches, p32_import_mock.record_versions IN ACCESS EXCLUSIVE MODE;

    DO $migration$
    BEGIN
      IF EXISTS (SELECT 1 FROM p32_import_mock.batches) THEN
        RAISE EXCEPTION 'Refusing to drop non-empty mock import history';
      END IF;
    END;
    $migration$;

    DROP TABLE p32_import_mock.record_versions RESTRICT;
    DROP TABLE p32_import_mock.batches RESTRICT;
    DROP SCHEMA p32_import_mock RESTRICT;
  `)
}
