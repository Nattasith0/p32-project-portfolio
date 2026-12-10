-- แบบข้อมูลสำหรับทดสอบใน PGlite ใช้ร่วมกับ course-scope.sql
CREATE TABLE p32.report_rounds (
  project_id uuid REFERENCES p32.projects (project_id),
  round_number smallint CHECK (round_number > 0),
  PRIMARY KEY (project_id, round_number)
);

CREATE TABLE p32.report_versions (
  project_id uuid,
  round_number smallint,
  version_number integer CHECK (version_number > 0),
  submitted_by uuid NOT NULL REFERENCES p32.users (user_id),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  document_key text NOT NULL UNIQUE CHECK (btrim(document_key) <> ''),
  PRIMARY KEY (project_id, round_number, version_number),
  FOREIGN KEY (project_id, round_number)
    REFERENCES p32.report_rounds (project_id, round_number)
);

CREATE TABLE p32.report_reviews (
  project_id uuid,
  round_number smallint,
  version_number integer,
  review_stage text CHECK (review_stage IN ('advisor', 'course_manager')),
  reviewed_by uuid NOT NULL REFERENCES p32.users (user_id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  decision text NOT NULL CHECK (decision IN ('approved', 'changes_requested')),
  feedback text,
  signature_evidence_ref text,
  PRIMARY KEY (project_id, round_number, version_number, review_stage),
  FOREIGN KEY (project_id, round_number, version_number)
    REFERENCES p32.report_versions (project_id, round_number, version_number),
  CHECK (
    (review_stage = 'advisor' AND decision = 'approved'
      AND signature_evidence_ref IS NOT NULL AND btrim(signature_evidence_ref) <> '')
    OR
    ((review_stage <> 'advisor' OR decision <> 'approved') AND signature_evidence_ref IS NULL)
  )
);
