-- โครงตารางสำหรับบทเรียนในฐานข้อมูลทดสอบแบบแยก
CREATE SCHEMA p32;

-- ใช้เฉพาะคอลัมน์ที่ repository ตรวจสิทธิ์เดิมอ่าน
CREATE TABLE p32.users (
  user_id uuid PRIMARY KEY,
  is_active boolean NOT NULL,
  email_verified_at timestamptz
);

CREATE TABLE p32.user_roles (
  user_id uuid REFERENCES p32.users (user_id),
  role_code text,
  PRIMARY KEY (user_id, role_code)
);

CREATE TABLE p32.course_offerings (
  course_offering_id uuid PRIMARY KEY,
  course_code text NOT NULL CHECK (btrim(course_code) <> ''),
  academic_year integer NOT NULL CHECK (academic_year > 0),
  term_code text NOT NULL CHECK (btrim(term_code) <> ''),
  UNIQUE (course_code, academic_year, term_code)
);

CREATE TABLE p32.projects (
  project_id uuid PRIMARY KEY,
  course_offering_id uuid NOT NULL REFERENCES p32.course_offerings (course_offering_id),
  group_label text NOT NULL CHECK (btrim(group_label) <> '')
);

CREATE INDEX projects_course_offering_idx ON p32.projects (course_offering_id);

CREATE TABLE p32.project_participants (
  project_id uuid REFERENCES p32.projects (project_id),
  user_id uuid REFERENCES p32.users (user_id),
  relationship text CHECK (relationship IN ('student', 'advisor')),
  PRIMARY KEY (project_id, user_id, relationship)
);

CREATE TABLE p32.course_manager_assignments (
  course_offering_id uuid REFERENCES p32.course_offerings (course_offering_id),
  user_id uuid REFERENCES p32.users (user_id),
  PRIMARY KEY (course_offering_id, user_id)
);
