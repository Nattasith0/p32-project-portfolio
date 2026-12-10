> ประวัติก่อนจัดเอกสารวันที่ 2 ธันวาคม 2569 เก็บข้อความและผลตรวจตามวันที่เดิม ลิงก์สัมพัทธ์ปรับตามตำแหน่งใหม่
> งานปัจจุบันให้ดู [เช็กลิสต์หลัก](../remaining-work-checklist.md) และ [ผลล่าสุด](../progress.md)

# P32 — สถานะงานและประวัติพัฒนา

## สถานะล่าสุด 2 ธันวาคม 2569 — HIST-03 รายงาน 3 รอบ

- **พัฒนาแล้ว:** นักศึกษาสมาชิกปัจจุบันเปิดและดาวน์โหลดต้นฉบับกับฉบับรับรองของรายงานทุกรุ่นในรอบ 1–3 ได้ รวมรอบที่พ้นกำหนดส่ง
  - Backend: migration `1794384000000_add-student-report-version-files.js` และ `GET .../versions/:versionNumber/pdf`, `/signed-pdf`
  - Frontend: ปุ่มดาวน์โหลดใน `ReportVersionHistory`
- **ผลรันวันที่ 2 ธันวาคม 2569** บน HEAD `55e6804` บวกงานค้างใน working tree
  - Backend 542/542 และ HTTP/PGlite 55/55
  - IF03 exit 0
  - Frontend 82/82 และ lint, typecheck, build exit 0
  - ตรวจเบราว์เซอร์ด้วยฐาน PGlite แยก ไฟล์ 8 รายการตรงรุ่นและชนิด
  - Codex ตรวจ Backend ซ้ำไม่พบข้อบกพร่องของโค้ด
- **ข้อจำกัด:** ยังไม่ทดสอบ PostgreSQL จริง ช่วงรับจริงอยู่ใน PLAN-12 และยังไม่ commit/push
- **งานถัดไป:** HIST-02/05 ส่วนที่เหลือ แล้ว HIST-01/04 ของคำขอ สอบ แก้หลังสอบ และเล่ม รายละเอียดอยู่ที่ จุดพัก

## สถานะ 1 ธันวาคม 2569 — หลัง SRS และอัปเดตแผน

รอบนี้อัปเดตเฉพาะแผนตามข้อสรุปผู้ใช้ ไม่พัฒนาระบบ เปลี่ยนฐานข้อมูล รันชุดทดสอบ/โจมตี หรือ stage/commit/push ผลทดสอบในประวัติด้านล่างเป็นหลักฐานของวันที่และ revision เดิม ไม่ใช่ผลตรวจโค้ดวันนี้

- **เอกสารล่าสุด:** พบ SRS 0.3 `SRS-T11.docx` และ `SRS-T11.pdf` ที่ผู้ใช้บันทึกใหม่วันที่ 1 ธันวาคม 2569; Word เปลี่ยนจากไฟล์ฉบับปรับหน้าที่เคยตรวจ 69 หน้า/110 ข้อ รอบแผนนี้เทียบเฉพาะข้อกำหนดที่เกี่ยวข้อง ไม่ได้ตรวจหน้า/สารบัญ/ความสอดคล้อง PDF ปัจจุบันทั้งชุด ไม่มีการแก้ SRS ออกฉบับ 1.0 หรือจัดส่ง D07 ในรอบนี้
- **ไม่เพิ่มขอบเขตจากการปรับหน้า:** รอบแก้ถ้อยคำ/ลดหน้าไม่มีการเพิ่ม ตัด หรือเปลี่ยนข้อความข้อกำหนดเดิม การยืนยันความต้องการไม่ถือว่าฟังก์ชันพัฒนาเสร็จ
- **เริ่มพัฒนาถัดไป (ณ 1 ธันวาคม):** PLAN-15 / HIST-01–05 ตรวจของเดิมและทำประวัติพร้อมไฟล์ทุกฉบับของกลุ่มให้ครบ เริ่มจากรายงาน 3 รอบ แล้วต่อคำขอ/เล่มตามสิทธิ์ ส่วนเส้นทางเปิด PDF รายฉบับของรายงานทำเสร็จแล้ววันที่ 2 ธันวาคม ดูสถานะล่าสุดด้านบน
- **ทำได้โดยไม่รอคู่ทีม:** ช่วงรับ/ส่งค้างที่คงรอบต้นทาง รับรองคำขอสอบและผลตรวจภายนอก ประเมินทำต่อและข้อยกเว้น เช็กลิสต์เล่ม 5 หมวด I ตามวันอนุมัติ และตรวจรับหลักฐานส่งเล่ม ใช้ข้อมูลสมมติพัฒนาผู้ชม Portfolio; เก็บ Dashboard/ประวัติ/ส่งออก UI โค้ดอ่านง่าย คู่มือและการติดตั้งทดสอบ จากนั้นตรวจ ทดสอบ และโจมตีใน lab ตามลำดับ
- **รอคู่ทีม:** Login กลาง IF01–IF03 รหัส/สัญญา/ช่องทาง/สิทธิ์/receipt วิธีรับและเพิกถอนสถานะนักศึกษาจริง รวมการทดสอบร่วม คุยสัญญาและทดสอบ adapter เป็นส่วนทำคู่ขนานได้เมื่อข้อมูลพร้อม ไม่รอทุกทีมพร้อมกัน
- **รออาจารย์/มหาวิทยาลัยหรือข้อมูลจริง:** ผู้ใช้ยังไม่ทราบจุดใช้ระบบระยะแรก แม่ข่าย/ผู้ดูแล และระยะเก็บ/ลบข้อมูล; เกณฑ์ `>=80%` กับคำว่าเกิน 80% รอรับรองการตีความตาม TBD-15; คงกำหนดรายวิชาที่มีแล้วและรอเฉพาะเวลา/วันประกาศผล/อนุมัติรายกรณีที่ขาด ก่อนเปิดจริงต้องมีผู้ใช้จริง UAT และผู้รับมอบ
- **คำตอบหลัก 1–12:** รวมใน SRS ล่าสุดแล้ว ไม่ถามเรื่องผู้ชมรายคน วิธีรับหลักฐานส่งเล่ม หรือหมวดตรวจเล่มใหม่ การแบ่งงานต่อจากนี้คือณัฐสิทธิ์ออกแบบ/พัฒนา ฐิติภัทร์เอกสาร/ข้อมูล/ทดสอบ ทั้งสองร่วมทบทวน และคงผู้ทำจริงของผลงานเดิม
- **งานพัก:** LINE/อีเมล การจัดส่งเอกสารเพิ่มเติมและอัป Git รอผู้ใช้สั่ง ไม่เพิ่มตัวสแกนคัดลอก/AI ตรวจเอกสาร เครื่องมือเซ็นบังคับ การอนุมัติวิชาการอัตโนมัติ หรือสหกิจศึกษา

อ่าน [แผนปัจจุบันและลำดับพัฒนา](../development-roadmap.md#ready-now) · [งานรอคู่ทีม](../development-roadmap.md#waiting-for-teams) · [งานรอรายวิชา/มหาวิทยาลัย](../development-roadmap.md#waiting-for-course) · [เช็กลิสต์แยกทุกระยะ](../remaining-work-checklist.md)

ส่วนด้านล่างเป็นประวัติเดิม คงวันที่ รายละเอียด ผลตรวจ และผู้ทำจริงไว้ตามเดิม ไม่ใช้สถานะย้อนหลังแทนการตรวจรอบปัจจุบัน

### ประวัติเดิม

อัปเดตล่าสุด 14 พฤศจิกายน 2569 (Asia/Bangkok)

## จุดที่ทำค้างไว้


- ระยะ 6 เปิด FR06 คำขอทำโครงงานต่อและ FR07 คำขอสอบ ENG.P.03 บนเครื่องพัฒนาแล้ว เพิ่ม FR08 ตรวจเอกสารและบันทึกสิทธิ์สอบพร้อมหลักฐาน และ FR09 บันทึกกรรมการและกำหนดสอบแล้ว FR10 บันทึกผลสอบและแนบเอกสารประเมินพร้อมสิทธิ์มอบหมายผ่านแล้ว FR11 ส่งฉบับแก้ไขและตรวจรายข้อโดยที่ปรึกษาผ่านชุดทดสอบแล้ว FR12 ส่งเล่ม ตรวจตามเช็กลิสต์ และรับรองตามฉบับผ่านบนเครื่องพัฒนาแล้ว FR13 ส่วนอนุมัติเข้าเล่มหรือส่งกลับตามฉบับที่รับรองผ่านแล้ว FR14 บันทึกกรณีพิเศษและผลตามหลักฐานผ่านบนเครื่องพัฒนาแล้ว เส้นทางรวม FR06–FR14 ที่พร้อมผ่าน HTTP แล้ว ระยะ 7 บันทึกผลงานและเลือกแสดงในตัวอย่างส่วนตัวได้ แนบ PDF และบันทึกตัวเลือกเปิดชมผลงานกับ PDF แยกกันได้แล้ว การเปิดให้บัญชีอื่นชมรอวิธียืนยันสถานะนักศึกษาและสิทธิ์ผู้ชม [คู่มือ FR06](../api/continuation-requests.md) · [คู่มือ FR07](../api/exam-requests.md)
- ระยะ 5 ทดสอบประกาศพร้อมรูป ปฏิทิน กำหนดส่ง และเอกสารรายวิชา PDF บน Chrome กับ `p32_dev` ผ่านแล้ว เปิดรายงานครบ 3 รอบบนเครื่องพัฒนาแล้ว พร้อมประวัติแยกรอบและกำหนดส่งจากปฏิทิน ลงกำหนดจริง ENGSE212 เทอม 2/2569 ในฐานพัฒนาแล้ว รอเวลาและกติกาปิดรับเมื่อส่งล่าช้า ระยะ 4 ผ่านการทดสอบเส้นทางรายงานรอบแรกด้วยข้อมูลสมมติแล้ว ระยะ 3 ผ่านงานแพ็กจำลองที่ checkpoint `1a7c682` ส่วนการเชื่อมจริงพักรอ P1/P2 และ P31 ยืนยันสัญญา
- Checkpoint `c8e3ec5` เก็บบทเรียนสิทธิ์และผลตรวจ Chrome ของระยะ 2
- พัก [ขั้นตอนออกบัญชีจริง](../auth.md#ร่างขั้นตอนออกบัญชี-p32) ไว้จนทีมกลางยืนยันว่าใครรับผิดชอบการออกบัญชี ยืนยันอีเมล และกู้รหัสผ่าน บัญชีทดสอบ P32 ใช้สำหรับพัฒนาและสาธิต
- Checkpoint `d6a6b8d` เก็บหน้าค้นหาบัญชีและฟอร์มจัดการบทบาท
- บทเรียน [สิทธิ์ตามรายวิชาและโครงงาน](../scoped-authorization.md) อยู่ใน repo ใต้ backend/examples/scoped-authorization ใช้ตัวตรวจสิทธิ์ Backend เดิม และรันผ่าน 13 ข้อรวม SQL บน PGlite ผู้ดูแลดูทุกกลุ่มในรายวิชาที่ได้รับมอบหมาย การเชื่อม API และฐานข้อมูลจริงรอแบบจับคู่ IF01/IF02
- Checkpoint `3afa803` เก็บ API อ่านบทบาทและผลตรวจ PostgreSQL จริง
- ผู้พัฒนารันชุดทดสอบ HTTP/runtime เฉพาะส่วนผ่าน 45 ข้อ และ Backend ทั้งชุดผ่าน 497 ข้อ ตาม attachment 262706cc-e97a-4dcf-b820-c3017b9e4732 ผู้ช่วยเทียบไฟล์ประกอบทั้งแปดตรงตัวอย่าง
- Native runtime ผ่านแล้ว: statement_timeout 5058 ms, lock_timeout 2088 ms และ role/audit unchanged; เป็นเวลาสังเกต ไม่ใช่ benchmark/idle timeout/browser test
- ผู้พัฒนารัน check-role-change-http.js ผ่าน: Role change HTTP/database checks passed; test sessions, roles and audit rolled back. และ exit 0 วันที่ 4 พฤศจิกายน 2569
- Native HTTP checker ใช้ runtime จริงสำหรับ no-op บน connection แยก ส่วน effective advisor/course_manager assign/no-op/revoke ใช้ SQL/repository จริงใน transaction ที่ rollback; ตรวจ audit สี่รายการ, guards/หลายบทบาท/last-admin/missing target และ session/role/audit cleanup แล้ว ไม่อ้างว่า effective changes ผ่าน native runtime COMMIT หรือ browser UI แล้ว
- ผู้ช่วยเทียบโค้ด/tests/checkers ทั้ง 16 ไฟล์ใน checkpoint นี้ตรงตัวอย่างหลังปรับ BOM/line endings/บรรทัดว่างท้ายไฟล์
- Frontend role-catalog API client สามไฟล์อยู่ในโครงการจริงตรงตัวอย่างแล้ว ผู้พัฒนาส่ง tests 34/0, lint 0 warnings/errors และ typecheck exit 0
- หน้า readonly /admin/roles ห้าไฟล์อยู่ในโครงการจริงตรงตัวอย่างแล้ว ผู้พัฒนาส่ง tests 34/0, lint 0 warnings/errors, typecheck และ default Turbopack build ผ่าน สร้างเส้นทาง /, /admin/roles, /_not-found สำเร็จ
- Browser กับ Backend จริงยืนยันแล้ว: ผู้พัฒนาส่งภาพรายการครบ 6 บทบาทและหน้าปฏิเสธสิทธิ์ตามกรณี Admin/Student ที่ตรวจ และยืนยันผ่านข้อความว่า anonymous เห็นลิงก์ Login และ refresh อยู่ /admin/roles พร้อมผลตามสิทธิ์เดิม ทั้งสี่กรณีครบ; browser fixtures เดิมผ่าน 12 กลุ่มแยกจากผลจริง
- APIค้นหาบัญชี: GET /api/v1/admin/users ผ่าน guards/DTO/cursor/no-store/runtime READ ONLY และ native HTTP/cleanup รวม auth/role-change regressionแล้ว เก็บ checkpoint18ไฟล์เป็น0a6d0f3 ผู้พัฒนายืนยัน working tree clean
- Frontend API client สำหรับค้นหาบัญชีและอ่านบทบาทสี่ไฟล์อยู่ในโครงการจริงตรงกับชุดตัวอย่าง ผู้พัฒนาส่งผล tests 41/0, lint 0 warnings/errors และ typecheck สร้าง route types สำเร็จ
- หน้าค้นหาบัญชีและอ่านบทบาทใน /admin/roles อยู่ในโครงการจริง ผู้พัฒนารัน tests 41/0, lint, typecheck และ Turbopack build ผ่าน ภาพทดสอบยืนยันว่า Admin ค้นหา student_demo และเห็นบทบาทนักศึกษา ส่วนบัญชีนักศึกษาถูกปฏิเสธสิทธิ์
- ฟอร์มมอบหมายและถอนบทบาทอยู่ในโครงการจริง ผู้พัฒนารัน tests 46/0, lint, typecheck และ Turbopack build ผ่าน ตรวจการปฏิเสธสิทธิ์และการบันทึกผ่านเบราว์เซอร์กับ Backend จริงแล้ว
- ผลอ่าน audit ของ student_demo ตามลำดับเวลาแสดง revoke student, assign advisor, revoke advisor และ assign student แต่ละรายการมีรหัสประวัติแยกกัน ภาพล่าสุดแสดงว่าคืนบทบาท student สำเร็จ เหลือบทบาทเดียวตามค่าเริ่มต้น รอบนี้ใช้ยืนยันการบันทึกและถอนจริง ส่วนการคงหลายบทบาทตรวจไว้ในชุดทดสอบ Backend

### ประวัติก่อนตรวจ repository กับ PostgreSQL จริง


- จุดพักล่าสุด: ผู้พัฒนาขอพักหลังเพิ่ม role-change.repository.js และ role-change.repository.test.js; ผู้ช่วยเทียบเนื้อหาจริงทั้งสองไฟล์ตรงกับตัวอย่างที่ทดสอบแล้ว (เทียบโดยปรับ line endings)
- ผลที่ผู้พัฒนาส่งผ่าน attachment 809005a2-18df-4047-b2a3-d82cdf3ebf84: npm test Backend 311 tests/pass 311/fail 0/skipped 0 duration 11017.4032 ms รวม repository ใหม่ 8 ข้อ
- Checkpoint ล่าสุดที่ยืนยัน: 9d8c30f (guarded role changes + atomic audit), working tree สะอาดก่อนเพิ่ม repository; ยังไม่ได้รับผลยืนยัน commit ของ repository ล่าสุด
- Repository เรียกฟังก์ชันด้วย parameters และคืน changed/auditId; ผ่าน unit tests แล้ว แต่ยังไม่ได้ตรวจ repository กับ p32_dev ผ่านสคริปต์ rollback หรือเชื่อม HTTP API
- เริ่มครั้งถัดไป: ตรวจสถานะ Git, ตรวจ repository กับ PostgreSQL จริงแบบ READ COMMITTED/rollback พร้อม timeout แล้วเก็บ checkpoint ก่อนต่อ validation/service/error mapping และ API
- ระยะ 2 ยังเหลือ: บริหารบทบาทผ่าน Backend/หน้าจอและทดสอบครบเส้นทาง, ขั้นตอนบัญชีจริง/สมัคร/ยืนยันอีเมล/กู้คืนรหัสผ่าน, ทวนอีเมลที่อนุญาตและนโยบายรหัสผ่าน, browser wrong password/expired session/network failure และเวลารอฐานข้อมูล ส่วนการผูกบุคคล/สถานะนักศึกษา/ขอบเขตวิชาและโครงงานต้องเชื่อมข้อมูลกับระยะ 3–4 ตามลำดับ
- Login กลางยังเป็นแผนรองรับภายหลังตามที่ตกลง ไม่เพิ่ม SSO เป็นงานที่ต้องทำก่อนฟังก์ชันหลัก P32

### ประวัติก่อนจุดพักหลังเพิ่ม repository


- Checkpoint ล่าสุดที่ยืนยัน: 5fda2e8 (ตาราง user_role_audit), working tree สะอาดก่อนเริ่มฟังก์ชัน
- Migration 1793762107856_create-user-role-change-function.js ผ่าน Applied 1/exit 0 บน p32_dev; ตรวจ owner/SECURITY DEFINER/search_path/ACL แล้ว p32_app EXECUTE ได้โดยตารางยัง SELECT-only
- ผู้พัฒนาใช้ p32_app ตรวจ assign/repeat/revoke/repeat ได้ true/false/true/false มี audit เฉพาะการเปลี่ยนจริง และ rollback เหลือ audit ทดสอบ 0
- ตรวจ ROLE_CHANGE_FORBIDDEN ของ actor นักศึกษา และ LAST_SYSTEM_ADMIN เมื่อมีผู้ดูแลพร้อมใช้หนึ่งคนแล้ว หลัง rollback บทบาทเดิมยังอยู่
- ตรวจ lock จริงสอง connections แล้ว: B ได้ ROLE_CHANGE_BUSY ขณะ A ถือ key (32,1) โดยตรง จากนั้นปล่อย A และ B รับ key ได้ true พร้อม rollback; native cleanup ก่อนหน้า audit ทดสอบ=0 และ advisor ทดสอบ=0 ดูลำดับและขอบเขตใน migrations.md
- ตัวอย่างผ่าน 21 กลุ่มใน PGlite รวม audit failure rollback และ guards; ไม่ถือว่าทดสอบทุกกรณีซ้ำบนฐานจริงหรือมี HTTP role-change API แล้ว
- งานถัดไป: เก็บ checkpoint ฟังก์ชัน/เอกสาร แล้วทำ repository/service/HTTP API ที่ส่ง actor จาก session และ request_id จาก server พร้อม Origin/CSRF/role guards, timeout และ error mapping; สิทธิ์ตามการกระทำ/รายวิชา/โครงงานและบัญชีจริงยังเหลือ

### ประวัติก่อนเพิ่มฟังก์ชันเปลี่ยนบทบาท


- Checkpoint การย้าย Frontend ยืนยันแล้ว: 9627f8b (Next.js + TypeScript), working tree สะอาดก่อนเริ่มงาน audit
- ระยะ 2: migration 1793757955992_create-user-role-audit.js รันกับ p32_dev ผ่าน Applied 1/exit 0; เจ้าของ p32_migrator และ p32_app อ่าน audit ได้อย่างเดียว ตรวจทั้ง privilege flags และ INSERT ที่ถูกปฏิเสธจริงแล้ว
- ผู้พัฒนาทดสอบด้วย p32_migrator เพิ่มประวัติ assign ได้หนึ่งแถว และ invalid_action ถูก user_role_audit_action_valid ปฏิเสธ; ROLLBACK สำเร็จ remaining_test_audits=0 ไม่มีการมอบหมายบทบาทจริง
- ตัวอย่าง migration ผ่าน 15 กลุ่มตรวจใน PGlite PostgreSQL 18.6 แบบ in-memory; ดูขอบเขตและผลตรวจฐานจริงแยกกันใน migrations.md
- งานถัดไป: เก็บ checkpoint ตาราง audit/เอกสาร แล้วพัฒนาช่องทางมอบหมายและถอนบทบาทที่ตรวจผู้ดำเนินการและบันทึกประวัติใน transaction เดียวกัน; p32_app ยังไม่มีสิทธิ์เขียน audit หรือ user_roles และยังไม่มี API เปลี่ยนบทบาท

### ประวัติก่อนเพิ่มตาราง audit

- ผู้พัฒนายืนยัน checkpoint เดิมแล้ว: b3efba4 (Frontend Login/Logout), f47fbd8 (authorization/role catalog) และ working tree สะอาดก่อนเริ่มย้าย framework
- งานปัจจุบัน: ย้าย Frontend จาก Vite/JavaScript เป็น Next.js 16.4.5 + TypeScript strict โดยคง Node.js/Express และ PostgreSQL; แยก app/layout.tsx, app/page.tsx และ Client Components แล้ว ดูขั้นตอนและผลตรวจที่ frontend-next-migration.md
- ผลตรวจโครงการจริงหลังย้าย: tests 23 ผ่าน/0 ไม่ผ่าน, TypeScript strict, lint, production build และ Next dev smoke exit 0; dependency Frontend audit 0 vulnerabilities; browser Next production -> Express/crypto กับข้อมูลจำลองผ่านและ source SHA256 ตรงโครงการจริง ไม่ได้รัน PostgreSQL ซ้ำหลังย้าย
- ผู้พัฒนายืนยันวันที่ 4 พฤศจิกายน 2569 ว่าใช้งานผ่านแล้วหลังย้าย Next.js + TypeScript ตามขั้นตอนทดลองที่ส่งให้; เป็นผลยืนยันจากผู้พัฒนา ไม่ใช่การรันสคริปต์ตรวจ PostgreSQL ซ้ำโดยผู้ช่วย
- งานถัดไป: ตรวจ staged files และเก็บ checkpoint การย้าย ก่อนกลับไปทำ API มอบหมาย/ถอนบทบาทพร้อม audit; ยังไม่ได้ยืนยัน commit การย้าย
- หลังย้ายและตรวจเสร็จ: เก็บ checkpoint การย้าย แล้วกลับไปพัฒนา API มอบหมาย/ถอนบทบาทพร้อม audit และสิทธิ์ฐานข้อมูล ตามระยะ 2 เดิม; การตรวจสิทธิ์รายวิชา/โครงงานและกระบวนการบัญชีจริงยังเหลือ

### ประวัติก่อนย้าย framework (3 พฤศจิกายน 2569)


- ผู้พัฒนาส่งผล browser ตามลำดับทดสอบบัญชีจริงในระบบพัฒนา: student_demo ได้ JSON FORBIDDEN/คุณไม่มีสิทธิ์ดำเนินการนี้ และ admin_demo ได้ roles ครบ 6 รายการ (advisor/course_manager/examiner/portfolio_viewer/student/system_admin) โดยแต่ละรายการมี roleCode/roleName ตรง contract จึงยืนยัน happy path ของ API role catalog กับข้อมูล PostgreSQL จริงแล้ว เมื่อรวมผล curl ไร้ cookie ก่อนหน้าเป็นครบกรณีหลัก 401/403/200 ตามโค้ด
- ผู้พัฒนารัน check-auth-http.js หลังเชื่อม authorization/roles ผ่านห้า endpoints (/login-csrf, /login, /me, /csrf และ /logout) กับ PostgreSQL จริง พร้อม rollback/exit 0 แล้ว; git diff --check ไม่มีข้อผิดพลาด และยืนยัน .env/.env.migrations/.env.seed ถูก ignore ครบ
- ผู้ช่วยตรวจ Frontend ปัจจุบัน: API tests 15 ผ่าน/0 ไม่ผ่าน, lint และ build exit 0; ชุด Logout API tests ที่เตรียมไว้ 8 ข้อทดสอบกับ authApi.js จริงผ่านแล้ว แต่ยังต้องเพิ่มไฟล์ test/logoutApi.test.js เข้าโครงการก่อน checkpoint
- ขั้นถัดไป: เก็บสอง commit ตามลำดับ Frontend Login/Logout แล้ว Backend authorization/role catalog พร้อมเอกสาร โดยตรวจ staged filenames ก่อน commit แต่ละชุด; ยังไม่ได้ยืนยัน commit ทั้งสอง หลังจากนั้นจึงออกแบบ API มอบหมาย/ถอนบทบาทพร้อม audit และสิทธิ์ฐานข้อมูล

### บันทึกก่อนหน้า

รายการต่อไปนี้บันทึกสถานะในเวลาทดสอบแต่ละรอบ ให้ใช้สถานะล่าสุดด้านบนสำหรับงานที่ยังเหลือ

- ผู้พัฒนาคัดลอกชุดเชื่อมครบ 6 ไฟล์แล้ว ผู้ช่วยตรวจ SHA256 ตรงกับชุดที่ทบทวนทุกไฟล์ และรัน node --test ในโปรเจคจริงหลังคัดลอกได้ 303/pass 303/fail 0 duration 14606.5147 ms/exit 0; tests ใช้ fixtures ข้อมูลจำลอง ไม่อ่าน .env หรือเชื่อมฐานจริง ผลเก็บใน role-app-wiring/actual-test-output.txt
- ผู้พัฒนาส่ง curl GET http://127.0.0.1:3001/api/v1/admin/roles จาก server จริงโดยไม่มี cookie: 401/AUTH_REQUIRED, Cache-Control no-store, WWW-Authenticate Session realm P32 และ X-Request-Id ตรง request_id ใน JSON จึงยืนยันการลงทะเบียน endpoint และปฏิเสธคำขอไร้ session แล้ว ยังรอผล Admin 200/Student 403 กับข้อมูล PostgreSQL จริง

- ผู้พัฒนาส่ง suite จาก attachment aec88de6-812d-4396-a022-6100890a40a0: 289 tests/pass 289/fail 0 duration 5687.694 ms รวม roles controller/router ใหม่ 15 cases ผู้ช่วยอ่าน source และตรวจ SHA256 ทั้ง 4 ไฟล์ตรงตัวอย่างแล้ว ยังไม่มีการลงทะเบียน role router ใน app/server จริง
- เตรียมชุดเชื่อม app/server แล้ว: createApp รับ authorizationService/roleService และประกอบ role router ที่ /api/v1/admin/roles ก่อน 404 พร้อม Origin guard; server สร้าง services ด้วย pool เดิม ปรับ createApp callers ใน auth tests สองไฟล์และ check-auth-http.js ให้ครบ พร้อม roles.app.test.js ใหม่ 14 cases
- ชุดที่เสนอในสำเนาทดสอบผ่าน regression Backend ทั้งหมด 303/0 duration 5705.5621 ms ใช้ JWT/cookie/app/services จริงกับ query executor/session rows จำลอง ไม่อ่าน .env หรือเชื่อม PostgreSQL ผลนี้เป็นของตัวอย่างที่เชื่อมแล้ว ยังไม่ได้คัดลอก 6 ไฟล์เข้าโปรเจคจริงหรือยืนยัน endpoint กับฐานจริง

- ผู้พัฒนาส่ง suite จาก attachment 08cb6d08-098e-43f3-a2d5-42357e046898: 274 tests/pass 274/fail 0 duration 5337.5397 ms รวม multi-role advisor/course_manager ใหม่ 4 cases ผู้ช่วยอ่าน source จริงและยืนยันไฟล์ test ตรงตัวอย่างแล้ว
- เตรียม roles.controller.js/roles.routes.js และ tests ใหม่ 15 รายการ (controller 5/router HTTP 10) ในโฟลเดอร์ตัวอย่างแล้ว Router ใช้ requireSession → requireRoles(['system_admin']) ครอบโมดูล และ GET / คืน roles DTO; ตัวอย่างผ่านรวม roles repository/service เป็น 23/0 duration 700.3144 ms ใช้ repos/services จริงกับข้อมูลจำลอง ไม่อ่าน .env หรือเชื่อม PostgreSQL
- ยังไม่คัดลอก controller/router/tests ใหม่เข้าระบบจริง และยังไม่ประกอบ router กับ app.js/server.js จึงยังไม่มี endpoint /api/v1/admin/roles บน server จริง ขั้นต่อไปให้ผู้พัฒนาเพิ่มทั้ง 4 ไฟล์และรัน suite ก่อนเชื่อม app/server

- ผู้พัฒนาส่ง suite จาก attachment 6b7cacb4-dd18-4cf1-8939-a6dcc07431aa: 270 tests/pass 270/fail 0 duration 6155.5267 ms รวม roles repository/service ใหม่ 8 tests ผู้ช่วยอ่านโค้ดจริงและตรวจ SHA256 ของทั้งสามไฟล์ตรงตัวอย่าง ยังไม่มี controller/router หรือ endpoint role catalog ใน app/server
- ผู้พัฒนายืนยันเพิ่มเติมว่าอาจารย์อาจเป็นผู้ดูแลวิชาได้ด้วย: บัญชีเดียวรับ advisor และ course_manager พร้อมกันได้ตามการมอบหมาย user_roles รองรับหลายแถวต่อ user_id อยู่แล้ว การเป็นอาจารย์/ที่ปรึกษาไม่ให้ course_manager อัตโนมัติ และการดูแลวิชาจำกัดวิชาที่ได้รับมอบหมาย ส่วน scope ยังรอพัฒนากับข้อมูลธุรกิจ ไม่ขยายสิทธิ์ system_admin ของ API จัดการบัญชี
- เตรียม authorization.multirole.test.js เพิ่ม 4 cases (advisor+course_manager ใช้ทั้งสอง, advisor ไม่ได้ course_manager เอง, course_manager ไม่ได้ advisor เอง, คู่บทบาทวิชาการไม่ให้ system_admin); ตัวอย่างผ่าน 4 รวม service เดิมเป็น 17/0 duration 173.9555 ms ยังไม่ได้คัดลอก test ใหม่เข้าโปรเจคจริง และไม่ได้เพิ่มบทบาทให้บัญชีใดในฐานจริง

- ผู้พัฒนาส่ง npm.cmd test รอบแก้ไฟล์ขาดจาก attachment 69bb1306-8dbb-47f6-8d32-5941e90958bb: tests 262/pass 262/fail 0 duration 5344.6491 ms ผู้ช่วยอ่าน middleware จริงและตรวจ SHA256 ของ middleware/test/service ตรงตัวอย่างที่ตรวจแล้ว ปิดปัญหา missing middleware file ได้ ยังไม่ผูก middleware กับ API ธุรกิจจริง
- บทเรียนถัดไปเตรียมโมดูล roles สำหรับ API เป้าหมาย GET /api/v1/admin/roles เฉพาะ system_admin: roles.repository อ่าน role_code/role_name เรียงรหัส และ roles.service คืน roleCode/roleName เท่านั้น มี tests ตัวอย่างใหม่ 8/0 duration 153.9114 ms; code ยังอยู่ในโฟลเดอร์ตัวอย่าง ยังไม่เพิ่มในโปรเจคจริง และ controller/router/app/server ยังไม่เชื่อม API นี้

- ผล middleware รอบแรกจาก attachment 9620c58d-51dd-41b7-8d0b-ca227953186a: tests 249 / pass 248 / fail 1 (5948.2408 ms); source inspection พบ service export ROLE_CODES แล้วและ test ตรงตัวอย่าง แต่ยังไม่มี backend/src/modules/authorization/authorization.middleware.js ทำให้โมดูล tests ใหม่โหลดไม่ได้ ยังไม่ใช่ผลของ 14 cases ใหม่ รอผู้พัฒนาคัดลอก source ที่ขาดและรันใหม่

- ผู้พัฒนารัน node --env-file=.env scripts/check-authorization-service.js ได้ Authorization service database checks passed; read-only transaction rolled back. / exit 0 วันที่ 3 พฤศจิกายน 2569; อ่านสคริปต์จริงแล้วจึงบันทึก service/repository กับ PostgreSQL จริงผ่านตามกรณีใน helper ไม่ใช่การบังคับสิทธิ์ของ routes ธุรกิจ
- เตรียมบทเรียน authorization.middleware.js และ tests ใหม่ 14 รายการในโฟลเดอร์ตัวอย่าง พร้อมเปลี่ยน ROLE_CODES ใน service ให้ export เพื่อใช้กฎบทบาทชุดเดียวกัน middleware ตรวจ request.auth.userId หลัง requireSession, กฎกำหนดใน Backend, true เท่านั้นจึง next, false เป็น 403/FORBIDDEN, ไม่มีตัวตนเป็น 401/AUTH_REQUIRED และ error ส่งต่อ
- ผลตัวอย่าง middleware ผ่าน HTTP fixture กับ Express/session middleware จริงและ repository จำลอง: ใหม่ 14 รวม repository/service เป็น 34/0 duration 760.1807 ms ตรวจ no-store/request IDs, ปฏิเสธบทบาทปลอมจาก body/query/header, ไม่มี admin bypass, ผล service ไม่ใช่ boolean, query failure, กฎไม่เปลี่ยนตาม caller mutation และอ่านบทบาทใหม่ทุกคำขอ ยังไม่ได้คัดลอก middleware/test หรือแก้ export ในโปรเจคจริง และยังไม่ผูก business routes

- ผู้พัฒนาส่งผล npm.cmd test จาก attachment 83bbcc62-91f5-4e96-b52d-005132338af9: ผ่าน 248 ไม่ผ่าน 0 duration 8944.1495 ms รวม authorization service ใหม่ 13 tests ผู้ช่วยอ่าน source จริงและตรวจ SHA256 ว่า service/test ตรงตัวอย่างที่ทบทวนแล้ว ยังไม่ผูก routes
- เตรียม scripts/check-authorization-service.js ในโฟลเดอร์ตัวอย่างแล้ว โดยต่อจากสคริปต์ repository ที่ผ่านจริง คง guards local p32_app/p32_dev/nonsuper/READ ONLY/ROLLBACK และ host(inet_server_addr()); ตรวจ decision บทบาทที่มี/ไม่มี, admin ไม่ข้าม advisor/student, role claims เพิ่มเติมไม่มอบสิทธิ์, malformed input ไม่ query และบัญชีไม่พบไม่ผ่าน node --check ผ่านแล้ว ยังไม่ได้คัดลอกหรือรัน helper ใหม่กับฐานจริง

- ผู้พัฒนารัน check-authorization-repository.js หลังใช้ host(inet_server_addr()) แล้วได้ Authorization repository database checks passed; read-only transaction rolled back. / exit 0 วันที่ 3 พฤศจิกายน 2569; ผู้ช่วยอ่าน source จริงยืนยันเงื่อนไข local p32_app/p32_dev/nonsuper/read-only ยังอยู่ครบ จึงบันทึก demo roles/missing account/invalid UUID parameter กับ PostgreSQL จริงผ่านแล้ว
- ขั้นต่อไปเตรียม authorization.service.js และ authorization.service.test.js ในโฟลเดอร์ตัวอย่างแล้ว: hasAnyRole ใช้ userId ที่ตรวจตัวตนและ allowedRoles ที่ Backend กำหนด อ่านบทบาทใหม่จาก repository ไม่มี admin bypass; ตรวจ UUID/role policy/ผลลัพธ์ repository และไม่กลืน query error ตัวอย่าง service tests 13/0 รวม repository เป็น 20/0 duration 143.784 ms ยังไม่ได้เขียน service/test ใหม่เข้าโปรเจคจริงหรือผูก middleware/routes

- ผลตรวจฐานจริงรอบแรกของ authorization repository: ผู้พัฒนารันสคริปต์แล้วหยุดที่ database target and read-only transaction / exit 1; จึงยังไม่ถือว่าตรวจ repository กับ PostgreSQL ผ่าน
- พบข้อผิดพลาดในตัวอย่าง SQL ของผู้ช่วย: inet_server_addr()::text มี netmask ในผลลัพธ์ จึงเทียบกับ loopback IP แบบไม่มี netmask ไม่ตรง อ้างอิง PostgreSQL 18 Network Address Functions; แก้ตัวอย่างเป็น host(inet_server_addr()) และ syntax ผ่านแล้ว รอผู้พัฒนาเปลี่ยนบรรทัดนี้และรันซ้ำ ไม่ลดเงื่อนไข local/nonsuper/read-only

- ผู้พัฒนาส่งผล npm.cmd test จาก attachment dee3d5df-888c-4fed-a225-cc5ffb77b1f8: ผ่าน 235 ไม่ผ่าน 0 duration 8705.287 ms รวม authorization repository ใหม่ 7 tests; ผู้ช่วยอ่าน source จริงทั้ง repository/test และยืนยันพฤติกรรมตรงบทเรียนแล้ว ยังไม่มีหลักฐาน SQL ของ repository ใหม่นี้กับ PostgreSQL จริง
- บทเรียนถัดไปเตรียม scripts/check-authorization-repository.js แล้ว: บังคับ local p32_app/p32_dev/nonsuper, transaction REPEATABLE READ READ ONLY, อ่านบทบาท demo ตาม seed, บัญชีไม่พบ และ UUID ผิดรูปแบบผ่าน parameter พร้อม savepoint/rollback; node --check ผ่านในโฟลเดอร์ตัวอย่าง ยังไม่ได้รันกับฐานจริงหรือคัดลอกสคริปต์เข้าโปรเจค

- กลับมาพัฒนา 3 พฤศจิกายน 2569: เริ่มบทเรียนสิทธิ์ตามบทบาท ขั้นแรกอ่านบทบาทของบัญชีจาก p32.user_roles โดยใช้ userId ที่ตรวจตัวตนแล้ว แยกโมดูล authorization ออกจาก auth; ผู้ช่วยอ่าน migrations/repositories/session middleware/routes/app จริงแล้ว ไม่มี migration เพิ่ม
- เตรียมตัวอย่าง authorization.repository.js และ authorization.repository.test.js ในโฟลเดอร์ authorization-roles แล้ว; unit tests ใหม่ 7/0 (125.6388 ms) ใช้ query executor จำลอง ตรวจ parameter binding, หลายบทบาท/ข้อมูลที่คืน, ผลว่าง, predicate บัญชี active/verified, ไม่ cache ข้ามการเรียก, query failure และ dependency guard ยังไม่ใช่การรัน SQL กับ PostgreSQL จริง
- โค้ดสองไฟล์นี้ยังไม่ได้เขียนเข้าโปรเจคจริง ผู้พัฒนาจะเพิ่มตามบทเรียนในแชทแล้วรัน npm.cmd test; ยังไม่เชื่อมการตรวจสิทธิ์กับ routes ไม่เพิ่มสิทธิ์ให้ผู้ใช้ และยังไม่ถือว่าป้องกันการเข้าถึงข้ามโครงงานแล้ว

- แนวทางที่ผู้พัฒนายืนยันเพิ่มเติม: ทำบัญชีภายในและระบบ P32 ให้ครบตามแผนก่อน พร้อมเตรียมจุดเชื่อม Login กลาง เมื่อเชื่อมจริงและทดสอบแล้วจึงปิด local login ที่ Backend; บันทึกการแยกตัวตน/session/สิทธิ์และข้อมูลรอยืนยันไว้ใน docs/central-login-plan.md แล้ว ยังไม่มีโค้ดตัวเชื่อมหรือค่าตั้งสลับโหมด งานถัดไปยังเป็นสิทธิ์ตามบทบาท ไม่ย้ายไปทำ SSO ก่อน

- จุดพัก 3 พฤศจิกายน 2569: ผู้พัฒนายืนยันชัดเจนว่า กดออกจากระบบ → รีเฟรช → ยังเห็นฟอร์ม Login ถูกต้อง; ก่อนหน้านี้ยืนยัน Login แล้วรีเฟรชยังเห็นบัญชี จึงบันทึก happy path Login/refresh/Logout/refresh ผ่านตามผลผู้พัฒนา ไม่รวม session หมดอายุ เครือข่ายล้มเหลว หรือสิทธิ์รายโครงงาน
- ผู้พัฒนาขอพักตรงนี้ ยังไม่เริ่มโค้ดระบบสิทธิ์ งานรอบถัดไปคือวางตารางสิทธิ์ตามบทบาท/การกระทำ/ความเกี่ยวข้อง และพัฒนาการตรวจสิทธิ์พื้นฐานที่ Backend

- งานออกแบบล่าสุดตามภาพอ้างอิงของผู้พัฒนา: ปรับหน้า Login สองคอลัมน์ โทนกรมท่า/ทอง การ์ดขวา รายการแนะนำระบบซ้าย ไม่มีภาพตกแต่งขนาดใหญ่ แยก LoginPage/AppIcon และเพิ่มแสดง/ซ่อนรหัสผ่าน มือถือแสดงฟอร์มก่อนข้อมูลแนะนำและใช้สี focus ที่เห็นชัด; เขียน 8 ไฟล์ UI ที่สำรองและตรวจ SHA256 แล้ว ไม่มีการเปลี่ยน auth API หรือ Backend
- หลักฐานหลังปรับ UI ในโปรเจคจริง: API tests 15/0 (206.868 ms), npm.cmd run lint exit 0 และ build สุดท้าย 29 modules/194 ms (index-U239VYQX.js, index-BkDRxQgo.css) ผ่าน
- UI verification เพิ่มเติม: Chrome headless โปรไฟล์แยกกับ API จำลองผ่าน desktop layout, Tab ข้ามช่อง, แสดง/ซ่อนรหัสผ่าน, รหัสผิด/ล้างช่อง, กัน submit ซ้ำ, คงช่องว่างรหัสผ่าน, login/reload/logout/reload, /me ล้มเหลวและลิงก์ลองใหม่; กว้าง 1440/1024/768/390/320 ไม่ล้นแนวนอน รูป desktop/mobile และ results.json อยู่ในโฟลเดอร์ตรวจงาน login-design/visual-check; ผลนี้ไม่ใช่การทดสอบใหม่กับ PostgreSQL จริง
- อ่านพบ LogoutButton/CSS และจุดเชื่อมใน App อยู่ในโปรเจคจริงแล้ว แต่ยังไม่ได้รับผล browser logout จากผู้พัฒนา และ frontend/test ยังมีเพียง authApi/loginApi สองไฟล์; tests logout ใหม่ 8 รายการจากบทเรียนก่อนยังไม่ถูกคัดลอกเข้าโปรเจค

- สถานะล่าสุด Frontend: อ่าน LoginForm/SessionStatus/App จริงแล้ว ผู้ใช้ให้แก้ App.jsx โดยตรงเพราะขาด SessionStatus ใน JSX ผู้ช่วยสำรอง/ตรวจ SHA256 ก่อนเขียนและคืน component พร้อม props; โปรเจคจริงผ่าน API tests 15/0 (200.7883 ms), lint exit 0 และ build 24 modules/217 ms
- Browser login หลักฐาน 3 พฤศจิกายน 2569: ภาพผู้พัฒนาแสดง เข้าสู่ระบบแล้ว: นักศึกษาทดสอบ และไม่แสดงฟอร์ม login; ผู้พัฒนายืนยันรีเฟรชแล้วยังอยู่หน้าเดิม จึงบันทึก happy path login และการตรวจ session หลังโหลดใหม่ผ่านตามหลักฐานนี้ ยังไม่ได้ยืนยัน browser wrong password, expired session, logout หรือ network failure
- บทเรียน logout: ตรวจ Backend GET /csrf และ POST /logout เดิมแล้ว เตรียม logout client, LogoutButton/CSS และจุดเชื่อม App ในโฟลเดอร์ตัวอย่าง frontend-logout; API mock tests 23/0 (211.8256 ms) รวม logout ใหม่ 8 รายการ, lint exit 0 และ build 26 modules/217 ms ผ่าน ยังไม่ได้คัดลอกลงแอปจริงหรือทดสอบ browser logout; ถ้าได้รับ 401 ถือว่า session ใช้งานไม่ได้แล้ว ส่วน network/403/500 ต้องแสดงข้อผิดพลาดและคงสถานะหน้าจอเดิมจนตรวจได้

- ผลบทเรียนย้ายสถานะ 3 พฤศจิกายน 2569: ผู้ช่วยอ่าน App.jsx จริงแล้วมี sessionState/useEffect และส่ง props ให้ SessionStatus; ผู้พัฒนาส่ง API tests 15/0 (160.3477 ms), lint 0 warnings/0 errors และ build 22 modules/177 ms (index-BtZwetES.js) ผ่าน ยังไม่ได้รับผลสถานะใน browser หลังปรับ
- บทเรียนถัดไป: เตรียม LoginForm.jsx/LoginForm.css และจุดเชื่อม App ในโฟลเดอร์ตัวอย่างแยก มีการกันส่งซ้ำด้วย ref, loading/error, คงช่องว่างรหัสผ่านและตรวจความยาว Unicode, ใช้ login API เดิมและแจ้ง App เมื่อสำเร็จ; ตัวอย่างผ่าน API tests 15/0 (351.683 ms), lint exit 0 และ build 24 modules/242 ms (index-CzkhFHlb.js) ยังไม่ได้คัดลอกฟอร์มเข้าโปรเจคจริงหรือทดสอบปฏิสัมพันธ์ผ่าน browser

- บทเรียนปัจจุบัน: อธิบายว่าบัญชีภายใน P32 แยกจากข้อมูลนำเข้าและ SSO; บัญชี demo เป็นข้อมูลทดสอบ ส่วนวิธีออกบัญชี/สมัคร/เปิดใช้งานจริงยังต้องตกลง แนะนำพิจารณาการเชิญหรือเปิดใช้จากรายชื่อที่ตรวจสอบแล้ว ไม่ให้ผู้สมัครเลือกสิทธิ์เอง ยังไม่ได้ถือเป็นนโยบายที่อนุมัติแล้ว
- เตรียมตัวอย่างย้าย sessionState และการเรียก /me จาก SessionStatus ไป App เพื่อให้ LoginForm ใช้สถานะร่วมกัน ตัวอย่างในโฟลเดอร์แยกผ่าน API tests 15/0 (171.5963 ms), lint exit 0 และ build 22 modules/217 ms; ยังไม่ได้คัดลอก App/SessionStatus ตัวอย่างลงโปรเจคจริงและยังไม่มี browser verification ของการย้ายนี้
- ตรวจ Figma ทั้ง 6 frames แล้วไม่มีหน้า login ใช้ dashboard 2:601 อ้างอิงโทนกรมท่า/ทองและการ์ดของเดิมสำหรับหน้าที่จะเพิ่ม ไม่ได้หมายความว่าได้สร้าง login frame ใน Figma แล้ว

- งานล่าสุด 3 พฤศจิกายน 2569: เชื่อม protected POST /api/v1/auth/logout แล้ว ผู้ช่วยตรวจ router/app/dependencies และสคริปต์ฐานจริงตรงกับตัวอย่างที่ตรวจไว้ ผู้พัฒนารันได้ Auth HTTP/database checks passed (/me, /csrf and /logout); test data rolled back. และ LASTEXITCODE 0 รวม denied requests ไม่เปลี่ยน session/ไม่ล้าง cookie, logout เฉพาะปัจจุบัน, JWT เดิมใช้ API ต่อไม่ได้ อีก session ยังใช้ได้ และ rollback/cleanup
- งานปัจจุบันหลัง checkpoint: เชื่อม Origin ใน createApp แล้ว suite 102 ผ่าน/0 ไม่ผ่านและ check-auth-http.js ผ่าน/exit 0; ผู้พัฒนาส่งผล curl POST /api/v1/auth/me บน server จริงวันที่ 3 พฤศจิกายน 2569: ไม่มี Origin/foreign Origin ได้ 403/ORIGIN_NOT_ALLOWED และ Origin http://localhost:5173 ได้ 404/NOT_FOUND พร้อม no-store/request IDs ตรงกัน
- งาน CSRF ปัจจุบัน: มี GET /csrf และ middleware ที่บังคับกับ POST /logout แล้ว Origin อยู่หน้า auth router ตามด้วย requireSession/requireCsrf/logout controller; ยังไม่ใช่การป้องกัน login CSRF ก่อนมี session หรือการบังคับกับ routes ธุรกิจที่ยังไม่มี
- งานปัจจุบันหลัง checkpoint dbf82d9: ผู้ใช้อนุญาตแก้โดยตรงหลัง tests ขาด AuthApiError export และ build ขาด SessionStatus default export; ตรวจพบ authApi.js ยังเป็นรุ่นเดิม ขณะที่โค้ด API ใหม่อยู่ใน SessionStatus.jsx ผู้ช่วยสำรองสองไฟล์ก่อนแก้ ย้ายเนื้อหา API ไป authApi.js และคืน React component ใน SessionStatus.jsx พร้อมตรวจ SHA256 ก่อน/หลัง; รันในโปรเจคจริงได้ 15 tests ผ่าน/0 ไม่ผ่าน duration 239.4503 ms, npm run lint exit 0 และ build 22 modules/164 ms (index-CGpiS6Ov.js) ผ่าน ยังไม่มีฟอร์ม login หรือผล browser login
- หลักฐานก่อนเริ่มรอบนี้: auth.middleware.test.js ใช้ createApp จริงแล้ว ผลผู้พัฒนาส่ง suite 94 ผ่าน/0 ไม่ผ่าน duration 2520.5126 ms; server จริงเคยตรวจ health 200, /me ไม่มี cookie 401, ไม่พบเส้นทาง 404 แล้ว
- งานล่าสุด: ผู้พัฒนารัน syntax และ check-session-auth.js ได้ JWT/session database checks passed/exit 0; ผู้ช่วยอ่าน source จริง ยืนยัน tests อยู่ใน transaction ก่อน ROLLBACK และตรวจ session cleanup/ข้อมูลบัญชีหลัง rollback แล้ว
- ผลล่าสุดผู้พัฒนารัน npm.cmd test ณ 3 พฤศจิกายน 2569: ผ่าน 228 ไม่ผ่าน 0 duration 7620.0705 ms และ LASTEXITCODE 0 ตาม attachment a02bab2a-136f-432d-bec2-abd44fc30578; สคริปต์ HTTP/PostgreSQL จริงห้า endpoints ผ่านและ rollback/exit 0 แล้ว ส่วน browser/TLS/production/load verification ยังไม่ทำ
- README/docs/auth อัปเดตตาม Backend HTTP login และผล 228 tests/HTTP PostgreSQL ห้า endpoints อยู่ใน commit dbf82d9 แล้ว ส่วนการอัปเดต progress หลังยืนยัน commit นี้ให้รวมใน checkpoint รอบ Frontend ถัดไป
- ผู้พัฒนาส่งผล session repository checks ผ่าน/exit 0 และ npm db:seed:check preflight ผ่าน/exit 0 หลังคืน scripts แล้ว
- revokeSession มีแล้วและผู้ช่วยอ่าน source/script จริง; syntax และสคริปต์ฐานจริงผ่าน/exit 0 ครอบคลุมเจ้าของผิด/ไม่พบ/ครั้งแรก/ซ้ำไม่เปลี่ยนเวลา/หมดอายุ พร้อม rollback และตรวจ cleanup
- findActiveSession และ check-session-repository.js มีแล้ว; syntax ผ่าน และสคริปต์ฐานจริงผ่าน/exit 0 ครอบคลุม session ปกติ/เจ้าของผิด/ไม่พบ/หมดอายุ/บัญชีปิด/เพิกถอน พร้อม rollback และตรวจข้อมูลบัญชีเดิม
- createSession มีแล้วและผู้ช่วยอ่าน source; ผู้พัฒนารัน checks ผ่าน/exit 0 ด้วย p32_app บน p32_dev ตรวจค่าที่บันทึก/คืนกลับและหลัง rollback ไม่เหลือ UUID ทดสอบ
- ลำดับพัฒนาของเรา: **ระยะ 2 บัญชีและสิทธิ์ผู้ใช้**
- ทำแล้ว: บัญชี/บทบาท, Argon2id, seed, validation/repository/service ตรวจ credentials และตาราง auth_sessions พร้อมผล SQL tests ตามหลักฐานด้านล่าง
- npm test ล่าสุดตามผลผู้พัฒนาผ่าน 228 ไม่ผ่าน 0 รวม cookie helper 6/cookie reader 7/auth middleware 10/API error handler 9/Origin middleware 8/CSRF controller 6/CSRF middleware 10/logout controller 8/login CSRF helper 12/login CSRF cookie helper 10/login CSRF controller 7/login CSRF middleware 11/IP rate limiter 12/login input 11/account limiter 12/login controller 13/auth repository 4/full-app login 8 tests; credentials/startSession/getCsrfToken และ JWT/session กับฐานจริงผ่านตามกรณีที่ระบุแล้ว
- Backend login/session/cookie/CSRF/JSON และ IP/account quotas มีแล้ว พร้อม HTTP/PostgreSQL checks; ยังเหลือหน้า login, browser/TLS verification และสิทธิ์ตามบทบาท/ขอบเขตข้อมูล ก่อนปิดระยะ 2
- checkpoint ล่าสุด: `dbf82d9` — `feat: add protected HTTP login and rate limits`; ผู้พัฒนาส่งรายการ staged 29 ไฟล์ตรงกับชุดที่กำหนด/whitespace check ไม่มี error/.env ทั้งสามถูก ignore และยืนยัน working tree clean กับ log วันที่ 3 พฤศจิกายน 2569
- การอัปเดตเช็กลิสต์หลัง commit dbf82d9 อยู่ในชุดงาน Frontend รอบใหม่; ผล working tree clean ข้างต้นอ้างถึงก่อนอัปเดตเช็กลิสต์นี้
- สอนดูฐานใน VS Code แล้ว แต่ยังไม่ได้รับผลยืนยันการเชื่อมต่อ จึงไม่ใช้เป็นหลักฐานทดสอบระบบ

### ลำดับงานที่บันทึกก่อน checkpoint หน้าจัดการบทบาท

1. API role catalog ผ่าน tests โปรเจคจริง 303/0 และผลผู้พัฒนาจากระบบจริง: ไร้ cookie AUTH_REQUIRED, Student FORBIDDEN, Admin roles 6 รายการ; ทวน check-auth-http.js หลังเปลี่ยน dependencies ด้วย .env และ .env.seed ให้ได้ผ่าน/rollback/exit 0
2. ตรวจ git diff --check, git status --short และการ ignore backend/.env, backend/.env.migrations, backend/.env.seed แล้วจัด checkpoint ของไฟล์ที่ตรวจแล้วตามสถานะ Git จริง
3. ต่อระบบมอบหมาย/เพิกถอนบทบาทพร้อมตรวจอำนาจและ audit history โดยออกแบบสิทธิ์ฐานข้อมูลให้พอดีกับงาน p32_app ปัจจุบันยังมีเพียง SELECT บน roles/user_roles จึงยังไม่มี API เปลี่ยนบทบาทใช้งานได้
4. เพิ่มการตรวจความเกี่ยวข้องรายวิชา/โครงงานพร้อมตาราง/API ธุรกิจ; หลายบทบาทได้ตามที่ได้รับมอบหมาย และ system_admin ไม่ได้สิทธิ์อนุมัติทางวิชาการอัตโนมัติ
5. พัฒนาการออกบัญชีจริง/ยืนยันอีเมล/กู้บัญชี และเก็บกรณีหมดอายุ/เครือข่ายล้มเหลว; เตรียม Login กลางตามแผนแยกโดยไม่ข้ามงานหลัก P32

## ภาพรวมลำดับพัฒนา 10 ระยะ ณ จุดพัก

ดู [เช็กลิสต์งานที่เหลือตามระยะ](../remaining-work-checklist.md) สำหรับติ๊กงานค้างและเช็กว่าต้องรอข้อมูลจากใคร

| ระยะ | งานหลัก | สถานะ |
|---|---|---|
| 1 | พื้นฐานโครงการ | โครง Frontend/Backend/ฐานข้อมูลใช้งานได้ มี RTM ฉบับพัฒนาแล้ว รอทวนเอกสารออกแบบและผลตรวจรับ |
| 2 | บัญชีและสิทธิ์ผู้ใช้ | ระบบบัญชีทดสอบและการจัดการบทบาทผ่านบนเครื่องพัฒนา กฎสิทธิ์ตามขอบเขตผ่านในบทเรียน งานบัญชีจริงและตัวเชื่อม Login กลางรอข้อสรุปของทีมกลาง |
| 3 | รับข้อมูล IF01/IF02 | ผ่านครบสำหรับข้อมูลจำลอง ตั้งแต่ preview ยืนยัน ใบรับผล การรับรุ่นใหม่ และให้ IF02 ใช้รายวิชาจาก IF01 บน PostgreSQL ในเครื่อง รอคู่ทีมยืนยันสัญญาและทดสอบแพ็กจริง |
| 4 | ส่ง–ตรวจรายงานครบหนึ่งรอบ | ผ่านการทดสอบบนเบราว์เซอร์ครบทั้งสามบทบาท รวมข้อมูลความก้าวหน้าและ PDF ฉบับรับรอง |
| 5 | ข้อมูลรายวิชาและรายงานครบ 3 รอบ | ประกาศ ปฏิทิน เอกสาร และรายงานครบ 3 รอบผ่านการทดสอบบนเครื่องพัฒนา ลงกำหนด ENGSE212 ภาคเรียน 2/2569 ในฐานพัฒนาแล้ว ผู้ใช้ยืนยันปิดรอบเดิมและส่งงานค้างในช่วงรับถัดไปได้; หลังรอบ3รับเฉพาะข้อยกเว้นที่ปรึกษา ผู้ใช้ยืนยันแล้ว; ใช้วันเวลาจริงก่อนทดสอบ ตาม PLAN-12/LATE-01–03 |
| 6 | คำขอ ข้อมูลสอบ แก้ไข และตรวจเล่ม | FR06–FR12, FR13 ส่วนอนุมัติเข้าเล่ม และ FR14 ผ่านบนเครื่องพัฒนา เส้นทางรวมผ่าน HTTP ด้วยข้อมูลทดสอบ ส่วนตรวจรับฉบับสมบูรณ์รอข้อมูลรายวิชา |
| 7 | Digital Portfolio | จัดการผลงาน แนบ PDF และบันทึกตัวเลือกเปิดชมได้ การเปิดให้ผู้อื่นชมรอการยืนยันสถานะและสิทธิ์ผู้ชม |
| 8 | ส่งข้อมูล IF03 | สร้างแพ็กและทดสอบใบรับผลกับการส่งซ้ำบนเครื่องได้ รอยืนยันสัญญาและสิทธิ์กับ P1/P1P2 |
| 9 | Dashboard แจ้งเตือน ไฟล์ ประวัติ และรายงาน | Dashboard และแจ้งเตือนรายงานภายในเว็บพร้อมบนเครื่องพัฒนา ส่งออก XLSX, PDF และเปิดหน้าพิมพ์ตามสิทธิ์ได้ เพิ่มประวัติ Portfolio และ checksum สำหรับไฟล์ดาวน์โหลดแล้ว ส่วน LINE/อีเมลพักไว้ |
| 10 | ทดสอบรวม ติดตั้ง สำรอง–กู้คืน และส่งมอบ | กำลังพัฒนาและทดสอบในเครื่อง ผ่านการซ้อมรายงานและทดลองติดตั้งกับกู้คืนแล้ว สถานะโครงการยังส่งมอบไม่ได้จนกว่าจะเชื่อมและทดสอบกับคู่ทีมจริง รวมถึงผ่านเกณฑ์ตรวจรับ |

ตารางนี้เป็นลำดับพัฒนาของเรา ไม่ใช่เปอร์เซ็นต์สำเร็จหรือสถานะตามสัปดาห์ปฏิทิน

## วิธีใช้เช็กลิสต์

- `[x]` หมายถึงงานย่อยนั้นมีโค้ดหรือผลตรวจตามข้อความและหลักฐานที่ระบุแล้ว
- `[ ]` หมายถึงยังไม่เสร็จ ยังไม่เริ่ม หรือยังไม่มีหลักฐานผ่าน; อ่านหมายเหตุประกอบ
- แยกการมีโค้ด การผ่าน syntax การผ่าน unit test และการผ่านฐานข้อมูล/API จริงออกจากกัน
- ผล mock หรือไฟล์ทดสอบไม่ใช้ยืนยันว่าเชื่อม API กับคู่ทีมจริงสำเร็จ
- ทำเครื่องหมายตามผลจริงและวันที่ตรวจ; การผ่านบางรายการยังไม่ใช่การผ่านทั้งระยะหรือทั้งระบบ
- ผู้พัฒนาแก้และรันโค้ดเองตามบทเรียน; ผู้ช่วยอ่านตรวจและปรับไฟล์เช็กลิสต์ตามผลที่ได้รับ
- ไม่ใส่รหัสผ่าน token API key หรือข้อมูลบุคคลจริงลงในเช็กลิสต์และหลักฐานใน Git

## แหล่งอ้างอิงและความหมายของแผน

- ข้อเสนอฉบับลงนาม: `SE02_P32_ครบลายเซ็น.pdf`
- ส่วน 3.3 หน้าเอกสาร 12–13: P32-FR01–P32-FR18
- หน้าเอกสาร 14–15: P32-CFR01–P32-CFR03 และ P32-NFR01–P32-NFR07
- ส่วน 4: ขอบเขต ผู้ใช้ และกระบวนการของระบบ
- ส่วน 9.1 ตาราง 9.1 หน้าเอกสาร 34–35: กรอบแผน 16 สัปดาห์
- Master V1.1 และข้อกำหนดกลางใช้ทวนมาตรฐานร่วม/คู่เชื่อม; ร่างสัญญายังมีประเด็นรอยืนยัน
- ลำดับพัฒนา 10 ระยะด้านล่างเป็นการจัดงานเพื่อพัฒนาและสอนทีละส่วน ไม่ใช่การคัดตารางเวลาในข้อเสนอโดยตรง

| ช่วงในแผน 16 สัปดาห์ | กลุ่มงานตามเอกสาร |
|---|---|
| 1–2 | ขอบเขต บทบาท สัญญา IF01–IF03 ออกแบบ และโครงระบบกับสิทธิ์ |
| 3–4 | รับข้อมูล ข้อมูลรายวิชา ส่ง–ตรวจรายงาน และรุ่นเอกสาร |
| 5–6 | คำขอ ข้อมูลสอบ ผลสอบ การแก้ไข เช็กลิสต์ เข้าเล่ม และกรณีพิเศษ |
| 7–8 | Portfolio, IF03, Dashboard แจ้งเตือน รายงาน และเชื่อมงานหลัก |
| 9–10 | ทดสอบกระบวนการรวม สิทธิ์ ไฟล์ คู่เชื่อม และแก้ข้อผิดพลาด |
| 11–12 | ทดสอบการใช้งาน ประสิทธิภาพ รายงาน ติดตั้ง และสำรอง–กู้คืน |
| 13–14 | ปรับปรุงจากผลทดสอบและตรวจซ้ำส่วนที่ได้รับผลกระทบ |
| 15–16 | คู่มือ รายงาน หลักฐานทดสอบ สาธิต และส่งมอบ |

งานปัจจุบันสอดคล้องกับกลุ่มเตรียมโครงระบบและสิทธิ์ของช่วง 1–2
ยังไม่ถือว่าสิ่งส่งมอบของช่วง 1–2 เสร็จครบ และยังไม่ได้ยืนยันวันเริ่ม/กำหนดส่งจริงตามปฏิทินรายวิชา

## ระยะ 1 — พื้นฐานโครงการ

- [x] มีโครง Frontend React/JSX + Vite และ Backend Node.js + Express
- [x] มี Git repository และ checkpoint การพัฒนา
- [x] มีธีมอ้างอิงและต้นแบบ Figma 6 หน้าจอ ตามที่ผู้พัฒนารายงาน; ยังไม่ได้หมายถึง React ครบ 6 หน้า
- [x] แยก AppHeader และส่วนแสดงสถานะ API
- [x] มี health API และ Vite proxy; health API นี้ยังไม่ตรวจ PostgreSQL
- [x] เชื่อม PostgreSQL ผ่าน connection pool ด้วย `p32_app` และตรวจ SELECT ได้
- [x] แยกบัญชี PostgreSQL `p32_app` กับ `p32_migrator`; ถอนสิทธิ์เกินจำเป็นตามผลตรวจในบทเรียน
- [x] มี migrations สร้าง schema `p32` และประวัติใน `p32_meta`
- [x] มีตัวรัน migration ที่ตรวจบัญชี/ฐานปลายทางและปฏิเสธ superuser
- [x] ตรวจการรัน migration แรกซ้ำแล้วได้ Applied 0
- [x] Frontend lint และ build ผ่านบน Node.js 22.23.4 ตามผลที่รายงาน
- [ ] ตรวจ UI health อีกครั้งบน runtime ปัจจุบัน รวมเปิด Backend กลับมาแล้วกู้สถานะได้
- [x] จัด [RTM ฉบับพัฒนา](../requirements-traceability.md) เทียบข้อเสนอฉบับลงนาม ครบ FR/CFR/NFR พร้อมหลักฐานและสถานะรายข้อ
- [ ] ทวน C1/C2, ERD และ UI Flow ให้ตรงกับโค้ดและสถานะล่าสุด

## ระยะ 2 — บัญชีและสิทธิ์ผู้ใช้ (พร้อมส่งต่อระยะ 3 ด้วยข้อมูลจำลอง)

### งานก่อนเริ่มระยะ 3 ด้วยข้อมูลจำลอง

1. เสร็จแล้ว ตรวจวันที่ 9 พฤศจิกายน 2569 ว่า db:seed:check ผ่านด้วย p32_migrator บน p32_dev แบบอ่านอย่างเดียว โหมด production ทั้ง check และ seed ถูกปฏิเสธ รวมถึง development ที่ปิด seed และการใช้ p32_app ทั้งสี่กรณี exit 1 ตรวจไฟล์ค่าตั้งจริงทั้งห้าเส้นทางแล้วว่า Git ignore และไม่อยู่ในรายการ tracked ส่วนไฟล์ตัวอย่างทั้งสี่ยังอยู่ใน Git
2. ร่างฝั่ง P32 เสร็จแล้วใน [แผน Login กลาง](../central-login-plan.md#ร่างข้อตกลงตัวตนสำหรับระยะ-2) มีเจ้าของข้อมูล หลักจับคู่ และเกณฑ์ CENTRAL-01 ถึง CENTRAL-07 ทวนชุด session และบทบาทเดิมผ่าน 25 ข้อ ส่วน protocol และการทดสอบตัวเชื่อมจริงรอทีมกลาง
3. เกณฑ์ส่งต่อฝั่ง P32 เสร็จแล้ว กำหนด [PREVIEW-01 ถึง PREVIEW-08](../integration/course-offering-mapping.md#เกณฑ์-preview-สำหรับเริ่มระยะ-3) แยกข้อมูลตัวตนจาก IF01/IF02 และระบุวิธีจัดการเมื่อรหัสวิชาหาย ไม่พบ ข้ามเทอม หรือขัดแย้งกัน

เมื่อทวนเงื่อนไขทั้งสามข้อแล้ว ให้เริ่มระยะ 3 ด้วย fixtures/mock และตัวตรวจ preview การรับแพ็กจริงและการจับคู่โครงงานกับรายวิชาทำในระยะ 3 ส่วนการบังคับสิทธิ์ใน API รายงานตรวจเมื่อสร้างเส้นทางรายงานในระยะ 4

งานที่รอข้อสรุป Login กลาง ได้แก่ สมัครหรือเชิญบัญชีจริง ยืนยันอีเมล และกู้รหัสผ่าน หากส่วนกลางรับผิดชอบให้ P32 เชื่อมกระบวนการกลาง หากต้องมีบัญชี P32 สำหรับใช้งานจริงให้กลับมาพิจารณาร่างแบบเชิญ ผลตรวจ Chrome ในเครื่องและกฎสิทธิ์ PGlite เป็นหลักฐานสำหรับสภาพแวดล้อมพัฒนา การตรวจ HTTPS และการสลับโหมดให้ทำก่อนเปิดใช้ระบบรวม

### ตารางบัญชีและบทบาท

ดู [ตารางสิทธิ์ตามบทบาทและขอบเขต](../permission-matrix.md) สำหรับเมนูและ API ที่เปิดใช้ พร้อมเงื่อนไขโครงงาน รายวิชา/ภาคเรียน การมอบหมาย และเลขรุ่น

- [x] ตาราง user_role_audit และผลตรวจฐานจริง เก็บใน checkpoint 5fda2e8
- [x] ฟังก์ชัน change_user_role พร้อม atomic audit/guards และผลตรวจ native advisory contention/release เก็บใน checkpoint 9d8c30f; HTTP mutation route ประกอบแล้วในงานชุดปัจจุบัน
- [x] Role-change repository และ unit tests ใหม่ 8 ข้ออยู่ในโครงการ; suite รวม 311/0 วันที่ 4 พฤศจิกายน 2569
- [x] ตรวจ role-change repository ผ่าน PostgreSQL จริงด้วย check-role-change-repository.js: checks passed/test data rolled back/exit 0 วันที่ 4 พฤศจิกายน 2569
- [x] เก็บ checkpoint repository/test/native-check script และเอกสารแล้ว: 62a86f0 ผู้พัฒนายืนยัน clean/log
- [x] Validation แยก body สี่ฟิลด์จาก server context และ service/error mapping พร้อม tests ใหม่ 20 ข้อ; suite ณ เพิ่ม service ผ่าน 331/0
- [x] ตรวจ service ผ่าน PostgreSQL จริงด้วย check-role-change-service.js และตรวจ repository ซ้ำหลังแยก helper: ผ่าน/rollback/exit 0 ทั้งคู่
- [x] เก็บ checkpoint validation/service/tests/shared checker และเอกสารแล้ว: 9a7e527 ผู้พัฒนายืนยัน clean/log
- [x] เพิ่ม controller เปลี่ยนบทบาทและ tests ลงโครงการจริง: focused 17/0 และ suite รวม 348/0 ตามผลผู้พัฒนา
- [x] เพิ่ม runtime repository ห่อ transaction/timeout บน client เดียว: ผู้พัฒนารัน focused 19/0 และ suite 367/0 แล้ว ตัวอย่าง integration PGlite ผ่าน 8 กลุ่ม
- [x] ตรวจ check-role-change-runtime.js กับ PostgreSQL จริง: no-op/forbidden, statement_timeout 5058 ms และ lock_timeout 2088 ms ด้วย SQL อ่าน, roles/audit unchanged, exit 0 ตามผลผู้พัฒนา
- [x] เพิ่ม router เพิ่ม–ถอนบทบาท/JSON helper กลางและ tests ลงโครงการจริง: ผู้พัฒนาส่ง focused 34/0 และ full suite 390/0
- [x] คัดลอก app/server/callers หกไฟล์และตรวจ suite จริง: ผู้พัฒนาส่ง 398/0 และไฟล์ตรงตัวอย่าง
- [x] ตรวจ check-auth-http.js regression หลังเพิ่ม roleChangeService: ผู้พัฒนาส่งห้า auth endpoints ผ่าน/rollback/exit 0
- [x] ตรวจ HTTP role-change กับ PostgreSQL จริงผ่าน check-role-change-http.js: ผู้พัฒนาส่ง checks passed; test sessions, roles and audit rolled back. และ exit 0; ขอบเขต runtime no-op/effective rollback แยกตามบันทึกด้านบน
- [x] เก็บ checkpoint controller/runtime/router/app wiring/checkers และเอกสาร 20 ไฟล์: 3b733f2 ผู้พัฒนายืนยัน working tree clean/log
- [x] เพิ่ม Frontend role-catalog API client/type/tests สามไฟล์: ผู้พัฒนาส่ง Frontend 34/0, lint 0 warnings/errors และ typecheck exit 0; source ตรงตัวอย่าง
- [x] เพิ่มหน้า readonly /admin/roles ห้าไฟล์และตรวจโครงการจริง: ผู้พัฒนาส่ง Frontend 34/0, lint 0 warnings/errors, typecheck และ default Turbopack production build ผ่าน
- [x] ยืนยันหน้า /admin/roles กับ Backend จริง: สองภาพแสดงรายการ 6 บทบาท/หน้าปฏิเสธสิทธิ์ และผู้พัฒนายืนยัน anonymous/Login กับ refresh ผ่านแล้ว
- [x] เก็บ checkpoint Frontend role catalog/UI และเอกสาร11ไฟล์: 22da0a2 ผู้พัฒนายืนยัน working tree clean/log
- [x] เพิ่ม user-search validation/repository และ tests สี่ไฟล์ลงโครงการ: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง focused19/0 และ full417/0; SQLในฐานแยก PGlite9กลุ่มผ่าน ยังไม่มี native search check
- [x] คัดลอก user-search.service.js และ tests: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง Service15/0 และ suite432/0; SQL+serviceในฐานแยก14กลุ่ม ไม่ใช่ native PostgreSQL
- [x] Account search native READ ONLY check สองไฟล์: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนารัน check-user-search.js ผ่าน/read-only transaction rolled back/exit0 วันที่4พฤศจิกายน2569; ยังไม่ใช่ HTTP authorization/deadline หรือ benchmark
- [x] เก็บ checkpoint พื้นฐานค้นหาบัญชี8ไฟล์และเอกสาร3ไฟล์: ca2bb6d; เอกสาร role catalog ที่ค้างเก็บแยก ee38781 ผู้พัฒนายืนยัน working tree clean/log
- [x] คัดลอก/ตรวจ user-search.runtime.repository.js และ tests: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง unit14/0 และ full446/0 ยังไม่ประกอบ app/server และยังไม่มีผล runtime/timeout จริง
- [x] คัดลอก/รัน check-user-search-runtime.js: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง statement_timeout5229ms/lock_timeout2121ms, User search runtime database checks passed; read-only transactions closed. และ exit0; ตรวจ normal read/SQLerror/reset/discard/cleanup แล้ว ไม่ใช่ HTTP/idle/client-timeout/network-failure benchmark
- [x] คัดลอก user-search.controller.js/routes.js และ tests2ไฟล์: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง focused23/0 และ full469/0 ยังไม่ใช่การลงทะเบียน route ใน app/server
- [x] คัดลอก app/server/callers7ไฟล์: ผู้ช่วยเทียบ hash ตรงตัวอย่าง ผู้พัฒนาส่ง app/auth regression46/0 และ full475/0 เพิ่ม app integration6กรณีและตรวจ required dependencyแล้ว ยังไม่ใช่ native HTTPหลังประกอบ
- [x] คัดลอก/รัน check-user-search-http.js และ native regression auth/role change: ผู้พัฒนาส่งข้อความสำเร็จ/rollback และexit0ครบทั้ง3คำสั่งหลังประกอบชุดใหม่ ผู้ช่วยเทียบ checkerตรงตัวอย่างแล้ว
- [x] HTTPค้นหาบัญชี: controller/routes/guards/session/system_admin/no-store/error mapping/runtime read deadline และ HTTP/database checks ผ่านตาม475testsและผลnativeทั้ง3ตัวตรวจ ยังไม่ใช่ browserหน้าจอใหม่หรือbenchmark
- [x] เก็บ checkpoint APIค้นหาหลังca2bb6d/ee38781: source/tests/checkers15ไฟล์และเอกสาร3ไฟล์ รวม18ไฟล์ เป็น0a6d0f3 ผู้พัฒนายืนยัน stagedlist/commit/working tree cleanแล้ว
- [x] คัดลอก user-roles validation/repository/tests4ไฟล์: ผู้ช่วยเทียบhashตรงตัวอย่าง ผู้พัฒนาส่งfocused12/0/full487/0แล้ว รองรับinactive/หลายบทบาทและแยกบัญชีไม่มีบทบาทจากบัญชีหาย ยังไม่มีService/runtime/HTTP/nativeของendpointใหม่
- [x] คัดลอก Service อ่านบทบาทและ tests สองไฟล์ ผู้พัฒนาส่งผล 7/0 และชุดรวม 494/0
- [x] คัดลอก HTTP และ runtime แปดไฟล์ ผู้พัฒนารันชุดเฉพาะ 45/0 และ Backend 497/0
- [x] ตรวจค้นหาบัญชีและอ่านบทบาทผ่าน HTTP กับ PostgreSQL จริง สคริปต์แสดงข้อความผ่านทั้งสอง route พร้อม rollback และ exit code 0
- [x] เก็บ checkpoint งานอ่านบทบาท 19 ไฟล์ที่ `3afa803` และยืนยัน working tree สะอาด
- [x] คัดลอก Frontend API client ค้นหาและอ่านบทบาทสี่ไฟล์ ตรงกับตัวอย่างและผู้พัฒนารัน tests 41/0, lint และ typecheck
- [x] คัดลอกหน้าค้นหาบัญชีและบทบาทปัจจุบัน แล้วตรวจด้วยบัญชีทดสอบผ่าน Backend จริง
- [x] เชื่อมฟอร์มมอบหมายและถอนบทบาทพร้อมเหตุผล การยืนยัน และทดสอบในเบราว์เซอร์
- [x] ประกอบ HTTP API เปลี่ยนบทบาทพร้อม guards/error mapping/runtime timeout: checkpoint3b733f2 และผล native HTTP/rollback ที่ผู้พัฒนายืนยันแล้ว; effective mutation ใน native runtime COMMIT และ browser ฟอร์มยังไม่ใช่หลักฐานของตัวตรวจนั้น

- [x] สร้าง `p32.users` พร้อมอีเมล เวลายืนยันอีเมล และสถานะบัญชี
- [x] สร้าง `p32.roles` พร้อมรายการบทบาทภายใน 6 รายการ
- [x] สร้าง `p32.user_roles` รองรับหนึ่งบัญชีหลายบทบาท พร้อมผู้มอบหมายและเวลา
- [x] ทดสอบห้ามเปิดบัญชีขณะที่ `email_verified_at` ยังเป็น NULL
- [x] ทดสอบจำลองยืนยันอีเมลและเปิดใช้บัญชีสำเร็จ แล้ว rollback ข้อมูลทดสอบ
- [x] ตรวจ `p32_app` มี SELECT/INSERT/UPDATE บน users แต่ไม่มี DELETE
- [x] ตรวจ `p32_app` มีเฉพาะ SELECT บน roles และ user_roles
- [x] ทดสอบหนึ่งบัญชีมี advisor และ examiner ได้
- [x] ทดสอบบทบาทซ้ำถูกปฏิเสธด้วย `user_roles_pkey`
- [x] ทดสอบบทบาทไม่มีอยู่ถูกปฏิเสธด้วย `user_roles_role_fk`
- [x] ตรวจ rollback แล้วไม่เหลือบัญชีทดสอบจากชุดตรวจข้างต้น

### รหัสผ่าน

- [x] ติดตั้งและตรึง `argon2@0.45.1`; ทดสอบโหลดไลบรารีได้
- [x] มี `src/security/password.js` สำหรับ hash และ verify ด้วย Argon2id
- [x] Unit test รหัสถูก/ผิด, salt, ช่องว่าง และข้อมูลผิดประเภท ผ่าน 4 รายการ ไม่ผ่าน 0
- [x] `npm audit --omit=dev` รายงาน 0 vulnerabilities ณ 1 พฤศจิกายน 2569
- [ ] กำหนดและทดสอบนโยบายรหัสผ่านสำหรับขั้นตอนสมัคร/กู้บัญชีจริง

### ข้อมูลสมมติและ seed

- [x] มี `.env.seed.example` รหัสผ่านว่างและปิด seed โดยค่าเริ่มต้น
- [x] ไฟล์ค่าทดสอบส่วนตัวถูก Git ignore และตรวจแล้ว
- [x] Preflight โหมด check ผ่านด้วย development, local host, p32_migrator และ p32_dev; exit 0
- [x] โหมด check ปฏิเสธ p32_app, ปิด seed และจำลอง production; exit 1 ครบสามกรณี
- [x] มีข้อมูลสมมติสองบัญชีพร้อม UUID คงที่ และแสดงตารางข้อมูลได้
- [x] มีโมดูล transaction สำหรับ seed และผู้พัฒนารัน node --check ผ่าน
- [x] เชื่อมโหมด seed เข้าคำสั่งหลักโดยให้ check กลับออกก่อนเรียกส่วนบันทึก; ตรวจโค้ดและ syntax แล้ว
- [x] ตรวจโหมด check หลังเชื่อมโมดูลผ่านด้วย npm db:seed:check พร้อมข้อความ preflight และ exit 0 ณ 2 พฤศจิกายน 2569
- [x] ทดสอบ guard โหมด seed: p32_app/ปิด seed/จำลอง production ถูกปฏิเสธพร้อม exit 1 ทั้งสามกรณี ณ 2 พฤศจิกายน 2569
- [x] ตรวจฐานก่อนทดสอบ rollback: p32_migrator บน p32_dev พบ users = 0 และ user_roles = 0
- [x] ทดสอบบทบาทบัญชีที่สองผิด: เกิด 23503 และหลังทดสอบ users/user_roles กลับเป็น 0 ทั้งคู่ ณ 2 พฤศจิกายน 2569; ยังไม่ได้รับ exit code ของคำสั่ง
- [x] รันสร้างสองบัญชีและบทบาทได้ครบในฐานพัฒนา: created ทั้งคู่, exit 0 และ SELECT ยืนยันสถานะ/บทบาท/ผู้มอบหมาย ณ 2 พฤศจิกายน 2569
- [x] รันซ้ำได้ unchanged ทั้งคู่, exit 0; เปรียบเทียบทุกคอลัมน์ users/user_roles กับสำเนาชั่วคราวก่อนรันได้ t ทั้งคู่ รวม UUID/hash/เวลา/บทบาท โดยไม่พิมพ์ hash ณ 2 พฤศจิกายน 2569
- [x] ทดสอบชื่อบัญชี/รหัสผ่าน/บทบาทขัดแย้ง: error code ตรงกรณีและ exit 1 ทั้งสาม; เปรียบเทียบทุกคอลัมน์หลังทดสอบได้ users_unchanged/roles_unchanged = t ทั้งคู่ ณ 2 พฤศจิกายน 2569
- [x] ทดสอบ lock contention โดยอีก connection ถือ advisory lock (32, 1): seed ได้ DEV_SEED_BUSY/exit 1; หลังปล่อยด้วย ROLLBACK ได้ unchanged ทั้งคู่/exit 0 ณ 2 พฤศจิกายน 2569; ไม่ใช่การแข่งสร้างบัญชีใหม่ด้วย seed สองโปรเซส
- [x] เพิ่ม npm db:seed และปรับคู่มือ development-seed.md; อ่านตรวจคำสั่งและเนื้อหาจริงแล้ว ณ 2 พฤศจิกายน 2569
- [x] ปรับรายการสถานะและตำแหน่งลิงก์ใน README ให้ตรงกับ seed ที่ทำแล้ว; อ่านไฟล์จริงยืนยัน ณ 2 พฤศจิกายน 2569
- [x] ตรวจ staged 7 ไฟล์และ whitespace แล้ว commit ebc4a7c; ผู้พัฒนายืนยัน working tree clean ณ 2 พฤศจิกายน 2569

บัญชี seed ใช้อีเมลสมมติและจำลองสถานะยืนยันอีเมลเฉพาะฐานพัฒนา
ยังไม่ใช่หลักฐานว่ากระบวนการยืนยันอีเมลจริงทำงานแล้ว

### สมัคร เข้าสู่ระบบ และสิทธิ์ API

- [x] Auth repository ค้นบัญชีด้วย parameterized query ผ่าน p32_app; ทดสอบพบ/ไม่พบ/ข้อความคล้าย SQL injection ผ่านและ exit 0 ณ 2 พฤศจิกายน 2569; เป็นการทดสอบผ่าน CLI ยังไม่มี HTTP endpoint
- [x] ตัวตรวจข้อมูลเข้าสู่ระบบและ unit tests 6 รายการผ่าน: รูปแบบ/ฟิลด์/ชนิด/ไม่เปลี่ยน password/ขอบเขตความยาว/Unicode; เคยพบ import ซ้ำระหว่างบทเรียนและแก้แล้ว ผลล่าสุดรวมใน suite 126 ผ่าน/0 ไม่ผ่าน ณ 3 พฤศจิกายน 2569
- [x] แก้ชื่อค่าคงที่ประกาศซ้ำ และยืนยัน tests ผ่านหลังใช้เพดานรหัสผ่านร่วม: รวม 10 ผ่าน ไม่ผ่าน 0 ณ 2 พฤศจิกายน 2569
- [x] Auth service ตรวจ credentials/สถานะบัญชี โดยคืนเฉพาะ userId/username/displayName หรือ null; tests ใหม่ 7 ผ่าน รวม 17 ผ่าน ณ 2 พฤศจิกายน 2569; ยังไม่สร้าง session
- [x] ทดสอบ validation/service/repository ร่วมกับบัญชี seed ในฐานจริงผ่าน p32_app บน p32_dev: student_demo รหัสผ่านถูก/ผิด/ไม่พบบัญชีและฟิลด์ผลลัพธ์ ผ่านข้อความ checks passed/exit 0 ณ 2 พฤศจิกายน 2569
- [x] ปรับ docs/auth.md/README ให้ตรงกับส่วนตรวจ credentials และผล 17 tests/การตรวจฐานจริงแล้ว; ผู้ช่วยอ่านยืนยัน ณ 2 พฤศจิกายน 2569
- [x] ตรวจ staged ครบ 11 ไฟล์/whitespace และ commit 52276bd; ผู้พัฒนายืนยัน working tree clean ณ 2 พฤศจิกายน 2569
- [x] Migration ตาราง auth_sessions ใช้สำเร็จ Applied 1/exit 0 และตรวจสิทธิ์ p32_app ครบ 9 รายการตรงตามแบบ ณ 2 พฤศจิกายน 2569
- [x] เขียน migration 1793591551835_create-auth-sessions.js แล้ว; ผู้ช่วยอ่าน source จริงตรงกับแบบ และ syntax/preflight ผ่านพร้อม exit 0 ณ 2 พฤศจิกายน 2569
- [x] สร้าง/เพิกถอน session จริงผ่าน p32_app ใน transaction: INSERT 1/UPDATE 1, flags ตามคาด; SQL กรอง session ใช้งานได้เหลือ 0 และ rollback แล้ว session ทดสอบเหลือ 0 ณ 2 พฤศจิกายน 2569; ยังไม่ใช่ HTTP logout
- [x] ทดสอบ UPDATE expires_at ถูกปฏิเสธจริงด้วย p32_app และ INSERT expires_at เท่ากับ created_at ผิด auth_sessions_expiration_valid; savepoint/rollback และ UUID ทดสอบเหลือ 0 ณ 2 พฤศจิกายน 2569
- [x] ทดสอบ CSRF digest ผิดรูปแบบ/FK user ไม่มีอยู่/expires_at เป็น infinity/revoked_at ก่อน created_at ถูกปฏิเสธตาม constraint ทั้ง 4; จำนวนแถวก่อนและหลัง rollback เป็น 0 ณ 2 พฤศจิกายน 2569; ไม่ได้ทดสอบค่า finite ทุกคอลัมน์ทุกรูปแบบ
- [x] ปรับคู่มือ migrations/auth/README ให้ตรงกับตาราง session/ACL/ผล SQL tests แล้ว; ผู้ช่วยอ่านยืนยัน ณ 2 พฤศจิกายน 2569
- [x] ตรวจ staged ครบ 5 ไฟล์/whitespace และ commit eda6f35; ผู้พัฒนายืนยัน working tree clean ณ 2 พฤศจิกายน 2569
- [x] Seed ใช้เพดานร่วม 1024; check/รันซ้ำบัญชีเดิมผ่าน exit 0; เกินเพดานของ admin/student ถูกปฏิเสธ exit 1 ทั้งคู่ พร้อมคู่มือช่วง 15–1024 ณ 2 พฤศจิกายน 2569
- [ ] API และหน้าสมัครบัญชี พร้อมตรวจข้อมูลและกติกาเปรียบเทียบอีเมล
- [ ] ตรวจรายการอีเมลทดสอบ/โดเมนที่อนุญาตฝั่ง Backend ตามสภาพแวดล้อม
- [ ] ส่งและตรวจลิงก์ยืนยันอีเมลที่ใช้ครั้งเดียวและหมดอายุ พร้อมจำกัดความถี่
- [ ] ขั้นตอนกู้บัญชี/ตั้งรหัสผ่านใหม่สำหรับบัญชีจริง พร้อมลิงก์ใช้ครั้งเดียว หมดอายุ และทดสอบความปลอดภัยตามนโยบายบัญชี
- [x] API และหน้าเข้าสู่ระบบมีแล้ว พร้อมข้อความผิดพลาดที่จำกัดข้อมูล; ผล browser ในสภาพแวดล้อมพัฒนาได้รับการยืนยัน ส่วนกรณีผิดพลาด/หมดอายุ/เครือข่ายและ TLS ตรวจตามรายการที่ยังค้าง
- [x] ติดตั้ง jose 6.2.15 และตรวจ SignJWT/jwtVerify โหลดได้; แก้ dependency ของเครื่องมือด้วย scoped glob override แล้ว audit รวม 0/tests 34 ผ่าน และ migration preflight/up รันซ้ำ Applied 0/exit 0 ณ 2 พฤศจิกายน 2569
- [x] มี jwt.js ส่วน signSession/verifySession ผู้ช่วยอ่าน source จริงและผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569; ดูผล unit/ฐานจริงแยกด้านล่าง ยังไม่เชื่อม HTTP
- [x] JWT helper tests ใหม่ 12 ผ่าน รวม suite 46 ผ่าน ณ 2 พฤศจิกายน 2569: claims/DTO/canonical UUID/หมดอายุ/token ถูกแก้/key ผิด/metadata ผิด/claims หายและผิดรูปแบบ/token ผิด/ข้อมูลสร้างผิด/clock failure; ผู้ช่วยอ่าน tests จริง ยังไม่ใช่ JWT ร่วมกับฐานจริงหรือ HTTP
- [x] มี Session authentication service เชื่อม JWT กับ active session และตรวจ owner/id/expiry ก่อนคืน DTO ภายใน; ผู้ช่วยอ่าน source และผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569; ผล unit/ฐานจริงแยกตามรายการถัดไป
- [x] Session authentication service tests ใหม่ 8 ผ่าน รวม suite 54 ผ่าน ณ 2 พฤศจิกายน 2569: DTO/lookup, JWT ผิดไม่ query, ไม่พบ session, id/owner/expiry ไม่ตรง, หมดอายุไม่ query, repository/JWT errors และ dependency guards; JWT จริงกับ Repository จำลอง ผู้ช่วยอ่าน tests แล้ว
- [x] ตรวจ Session Auth Service/JWT ร่วมกับฐานจริง: local nonsuperuser p32_app/p32_dev, token ปกติได้ DTO ที่กำหนด; JWT ผิด/เจ้าของผิด/expiry ไม่ตรง/บัญชีปิด/JWT หมดอายุ/เพิกถอนถูกปฏิเสธ; หลังเปิดบัญชีกลับใน savepoint ใช้ได้ และหลังเพิกถอน JWT ยังตรวจผ่านแต่ authentication คืน null; script passed/exit 0 พร้อม rollback/UUID cleanup/เปรียบเทียบข้อมูลบัญชี ณ 2 พฤศจิกายน 2569
- [x] ปรับ README/docs/auth/docs/migrations ให้ตรงกับ JWT helper/Session Auth Service/54 tests/ผลฐานจริง และเหตุผลของ scoped glob override ณ 2 พฤศจิกายน 2569; ยังไม่ระบุว่า HTTP ทำงานแล้ว
- [x] ตรวจ Git และเก็บ checkpoint ของ JWT/dependency ก่อนเชื่อม cookie/HTTP: b6f49e5 ผู้พัฒนายืนยัน clean/log แล้ว ก่อน checkpoint 073db47 ของ cookie/HTTP
- [x] มี readAuthConfig ตรวจ environment/กุญแจแยกกัน/canonical web origin/HTTPS policy และกำหนด cookie HttpOnly/SameSite=Lax/path=/, Secure ตาม HTTPS, __Host- เมื่อ Secure โดยไม่มี Domain; ผู้ช่วยอ่าน source และผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569
- [x] Auth config tests ใหม่ 10 ผ่าน รวม suite 64 ผ่าน ณ 2 พฤศจิกายน 2569; ตรวจ dev/test loopback HTTP, HTTPS/cookie policy, input ไม่เปลี่ยน และปฏิเสธ environment/key/origin/production HTTP ที่ผิด ผู้ช่วยอ่าน tests จริงแล้ว
- [x] ผู้พัฒนาสร้าง JWT/CSRF secrets สุ่มแยกกันเฉพาะเครื่องด้วยคำสั่งที่ไม่แสดงค่าและปฏิเสธเขียนทับ แล้ว readAuthConfig ผ่าน: development/origin localhost:5173/cookie p32_session_dev HttpOnly=true Secure=false SameSite=lax path=/; ผู้ช่วยตรวจเฉพาะ env.example ว่า keys ยังว่าง ณ 2 พฤศจิกายน 2569 ไม่อ่าน .env ดิบ
- [x] เชื่อม auth config validation ก่อน listen ใน server.js; ผู้พัฒนาตรวจ syntax ผ่าน/exit 0, จำลอง key ซ้ำและ production HTTP ใน process แยกได้ข้อความปฏิเสธ/exit 1 ทั้งสองกรณี และ npm run dev เปิดที่ 127.0.0.1:3001 สำเร็จ ณ 2 พฤศจิกายน 2569 ผู้ช่วยอ่าน source จริง
- [x] มี Cookie helper สำหรับ set/clear รับ cookie policy ที่ผ่าน validation ส่ง expiresAt เดิมและคงชื่อ/path/security flags ตอน clear; ผู้ช่วยอ่าน source และผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569 ยังไม่ยืนยันพฤติกรรมด้วย tests
- [x] Cookie helper tests ใหม่ 6 ผ่าน รวม suite 70 ผ่าน ณ 2 พฤศจิกายน 2569: ตรวจ set/clear headers ผ่าน Express สำหรับ dev/HTTPS policy, config ผิด, token/expiry ผิดก่อนเขียน, response ผิด และแยกข้อมูลจาก mutation; ผู้ช่วยอ่าน tests จริง ไม่ใช่ browser/TLS test
- [x] ติดตั้ง cookie 2.0.1 เป็น direct dependency แบบตรึงรุ่น ผู้พัฒนาส่งผล list/import parseCookie ผ่าน/audit 0/suite 70 ผ่าน ณ 2 พฤศจิกายน 2569 ผู้ช่วยอ่าน package.json และ parser source จริง
- [x] มี Session cookie reader ใช้ parseCookie อ่านทีละคู่และปฏิเสธชื่อซ้ำ พร้อม header 8192-byte/token 4096-character limit และ JWT format guard; ผู้ช่วยอ่าน source และผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569 ยังไม่ยืนยันพฤติกรรมด้วย reader tests
- [x] Session cookie reader tests ใหม่ 7 ผ่าน รวม suite 77 ผ่าน ณ 2 พฤศจิกายน 2569: ชื่อ cookie/ถอดรหัส/header ผิดหรือไม่พบ/ชื่อซ้ำ/token ผิด/ขอบเขตขนาด และอ่าน cookie ที่ส่งกลับผ่าน Express HTTP fixture; ไม่ใช่ browser cookie storage
- [x] มี Request context และ auth middleware เชื่อม cookie reader กับ Session Auth Service: request ID ที่ server สร้าง, no-store, 401 แบบ code/message/request_id และเก็บผลใน request.auth เมื่อผ่าน; ผู้ช่วยอ่าน source และผู้พัฒนาตรวจ syntax ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569
- [x] HTTP middleware tests ใหม่ 8 ผ่าน รวม suite 85 ผ่าน ณ 2 พฤศจิกายน 2569: ผ่าน/401 ที่กำหนด, ไม่ query เมื่อ cookie/JWT ผิด, server request IDs, forwarding errors, ล้าง auth context และ dependency guards; ใช้ JWT จริง/Repository จำลอง/error handler fixture ยังไม่ใช่ production error handler หรือ HTTP กับฐานจริง
- [x] มี Safe API error handler จริง: generic 500/known parser 400/413/415, request ID fallback, no-store, log เฉพาะ code/request ID และคง response เมื่อ logger ล้มเหลว; ผู้ช่วยอ่าน source ผู้พัฒนาตรวจ syntax ผ่าน/exit 0 และส่งผล tests ผ่าน ณ 2 พฤศจิกายน 2569
- [x] Safe API error handler tests ใหม่ 9 กรณีผ่านตามผลผู้พัฒนา รวม suite 94 ผ่าน/0 ไม่ผ่าน duration 4715.9473 ms; parser จริง/known metadata/fallback ID/logger failure/headersSent/logger guard ยังไม่ได้ประกอบ app/router จริง
- [x] เปลี่ยน auth.middleware.test.js ให้ใช้ createApiErrorHandler จริงและตรวจ logs เฉพาะ code/request ID แล้ว; ผู้ช่วยอ่าน source และผลผู้พัฒนารัน suite 94 ผ่าน/0 ไม่ผ่าน duration 5333.8137 ms ยังใช้ session repository จำลอง
- [x] มี auth controller/router: getCurrentUser ส่งเฉพาะ userId/username/displayName และ createAuthRouter กำหนด GET /me ผ่าน requireSession; ผู้ช่วยอ่าน source และผู้พัฒนาส่งผล syntax ไม่มี error/LASTEXITCODE 0 ยังไม่มีผล HTTP tests ของสองไฟล์นี้
- [x] HTTP fixture เรียก auth router/controller จริงแล้ว: แก้จาก /private เป็น /api/v1/auth/me และตัด handlerCalls; ผู้ช่วยอ่าน source ผลผู้พัฒนารัน suite 94 ผ่าน/0 ไม่ผ่าน duration 3208.3803 ms ยังใช้ repository จำลองและยังไม่ได้ประกอบ app จริง
- [x] มี createApp ประกอบ requestContext/health/auth/404/error handler และ server โหลด config ก่อน pool แล้วประกอบ session dependencies จริง ผู้ช่วยอ่าน source; ผู้พัฒนาส่ง curl health 200, /me ไม่มี cookie 401 และไม่พบเส้นทาง 404 พร้อม request IDs/no-store สำหรับ 401/404 ไม่มี X-Powered-By ในผลตอบกลับ ยังไม่ยืนยัน active session กับฐานจริงผ่าน HTTP
- [x] auth.middleware.test.js ใช้ createApp จริงแทนประกอบ app ใน fixture แล้ว ผู้ช่วยอ่าน source และผลผู้พัฒนารัน suite 94 ผ่าน/0 ไม่ผ่าน duration 2520.5126 ms; มี HTTP success/rejection/error paths แต่ repository ยังจำลอง
- [x] scripts/check-auth-http.js ผ่านตามผลผู้พัฒนาวันที่ 3 พฤศจิกายน 2569/exit 0 ผู้ช่วยอ่าน source: actual local p32_app/p32_dev nonsuper, /me 200 และ 401 กรณี no cookie/malformed/wrong owner/revoked, ephemeral keys/port, client เดียวกับ transaction, ปิด HTTP ก่อน ROLLBACK และตรวจ session UUID ไม่เหลือ/ฟิลด์บัญชีที่เลือกเหมือนเดิม ไม่ใช่ HTTP login/browser/TLS/benchmark
- [x] JWT ใน HttpOnly cookie พร้อมตรวจ signature/issuer/audience/type/เวลาและ active session ในฐานข้อมูล; การตรวจค่าตั้งติดตั้งจริงและเทียบเกณฑ์รวมตาม Master ยังอยู่ในงานตรวจรับ
- [x] Session สำหรับ logout/เพิกถอน: expiry/บัญชีถูกระงับผ่าน service/SQL checks วันที่ 2 พฤศจิกายน 2569 และ protected HTTP logout ผ่านฐานจริงวันที่ 3 พฤศจิกายน 2569; ยังไม่ใช่ browser flow
- [x] Origin/GET csrf/CSRF middleware/logout controller มี tests และเชื่อม router แล้ว; ผลล่าสุด 126 ผ่าน/0 ไม่ผ่าน สคริปต์ฐานจริงยืนยัน denied requests ไม่เปลี่ยน snapshot และ logout ไม่กระทบอีก session
- [x] Session repository: createSession พร้อมผลทดสอบฐานจริงผ่าน/exit 0; ใช้ client transaction เดียว ไม่คืน csrf_token_hash และ rollback แล้วไม่เหลือ UUID ทดสอบ ณ 2 พฤศจิกายน 2569
- [x] findActiveSession พร้อมสคริปต์ตรวจกรณี session ปกติ/เจ้าของผิด/ไม่พบ/หมดอายุ/บัญชีปิด/เพิกถอน และคืนข้อมูลบัญชีเดิมด้วย rollback; syntax และสคริปต์ฐานจริงผ่าน/exit 0 ณ 2 พฤศจิกายน 2569
- [x] revokeSession พร้อมทดสอบขอบเขตเจ้าของ ผลครั้งแรก/ซ้ำและเวลาเดิม เพิกถอน session หมดอายุ และ cleanup; สคริปต์ฐานจริงผ่าน/exit 0 ณ 2 พฤศจิกายน 2569
- [x] คู่มือ session repository ใน docs/auth.md/README ตรงกับ source และผลตรวจ; ผู้ช่วยอ่านยืนยัน ณ 2 พฤศจิกายน 2569
- [x] คืน db:seed:check และตรวจ scripts db:seed:check/db:seed/db:check:sessions จาก package.json; ผลตรวจ repository และ seed preflight ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569
- [x] ตรวจ staged ครบ 6 ไฟล์/whitespace และ commit 7c8bafa; ผู้พัฒนายืนยัน working tree clean ณ 2 พฤศจิกายน 2569
- [x] CSRF helper ผูก session/บัญชี/กุญแจ Backend ด้วย HMAC-SHA256 เก็บ SHA-256 digest และตรวจด้วย timingSafeEqual; ผู้ช่วยอ่าน source/tests จริง ผู้พัฒนาตรวจ syntax และ tests ใหม่ 6 ผ่าน รวม 23 ผ่าน ณ 2 พฤศจิกายน 2569; ใช้กุญแจสมมติใน tests ยังไม่ตั้งกุญแจจริงและยังไม่ใช่ HTTP CSRF protection
- [x] มี session.service.js ส่วน startSession: randomUUID, CSRF digest และอายุ 30 นาทีระดับวินาที คืนเฉพาะ sessionId/userId/expiresAt; ผู้ช่วยอ่าน source และผู้พัฒนารัน node --check ผ่าน/exit 0 ณ 2 พฤศจิกายน 2569; ยังไม่ผ่าน unit tests หรือฐานจริงของ service นี้
- [x] Unit tests สำหรับ startSession ใหม่ 5 ผ่าน: digest/อายุ/ข้อมูลคืนกลับ, session ใหม่แต่ละครั้ง, userId ผิด, clock ผิด และส่งต่อ repository failure; รวม 28 ผ่าน ณ 2 พฤศจิกายน 2569; Repository จำลอง ไม่ใช่ผลฐานจริง
- [x] ตรวจ startSession ร่วมกับ PostgreSQL/Repository/CSRF helper จริง: local p32_app/p32_dev/non-superuser, สร้างสอง session ตรวจอายุ/digest/ข้อมูลคืนกลับและ token ข้าม session ใช้ไม่ได้; checks passed/exit 0 และ rollback/UUID cleanup ผ่าน ณ 2 พฤศจิกายน 2569; ผู้ช่วยอ่านสคริปต์จริง ไม่ใช่ HTTP login/CSRF middleware
- [x] getCsrfToken มีแล้วและ unit tests ใหม่ 4 ผ่าน: คืน token เดิม, ไม่พบ active session คืน null, digest/key ไม่ตรงคืน null และ repository failure ส่งต่อ; ผู้ช่วยอ่าน source/tests และรัน suite รวม 32 ผ่าน ณ 2 พฤศจิกายน 2569 หลังแก้ไฟล์ test ตามคำขอ; ยังไม่ใช่ผลฐานจริงของ getCsrfToken
- [x] แก้ dependency guards ของ service: ตรวจ createSession/findActiveSession และ createToken/hashToken/verifyToken อย่างละชุด; regression tests เพิ่ม 2 ผ่าน ณ 2 พฤศจิกายน 2569 โดยยืนยันว่า test ของ Repository ล้มเหลวก่อนแก้ และ suite รวม 34 ผ่านหลังแก้
- [x] ตรวจ getCsrfToken กับฐานจริงหลังแก้ตำแหน่ง tests: ขอซ้ำได้ token เดิม, กุญแจใหม่คืน null/กุญแจเดิมยังใช้ได้, เพิกถอน session แรกแล้วคืน null แต่ session ที่สองยังคืน token เดิม; checks passed/exit 0 และ rollback/UUID cleanup ผ่าน ณ 2 พฤศจิกายน 2569; ผู้ช่วยอ่านตำแหน่ง source ยืนยัน ไม่ใช่ HTTP CSRF middleware
- [x] CSRF และ Origin สำหรับ protected logout ผ่าน HTTP/ฐานพัฒนาแล้ว พร้อมนโยบาย cookie/HTTPS config ที่ทดสอบตามหลักฐาน
- [x] Login CSRFก่อนมีsessionและการบังคับPOST/loginจริงผ่านทั้งfixturesและnative auth HTTPแล้ว; การใช้กับroutesธุรกิจใหม่และbrowser/TLSสำหรับติดตั้งจริงยังต้องตรวจตามจังหวะพัฒนา
- [x] public GET /api/v1/auth/login-csrf เชื่อมจริงแล้ว: helper/cookie/controller, route ไม่เรียก requireSession; tests ก่อนล็อกอิน/ไม่เปลี่ยน session เดิมเพิ่ม 2 (auth middleware รวม 10) และสคริปต์ HTTP/DB ครอบคลุมสี่ endpoints ผ่าน/exit 0 ตามผลผู้พัฒนา 3 พฤศจิกายน 2569
- [x] มี login-csrf.middleware.js และ tests จริง ผู้ช่วยเทียบตรงตัวอย่างทั้งสอง ผู้พัฒนารัน suite 168 ผ่าน/0 ไม่ผ่านวันที่ 3 พฤศจิกายน 2569: คู่ cookie/token ก่อนมี session, ค่าหาย/ผิด/ซ้ำ/ใหญ่, key/nonce/ลายเซ็นผิด, หมดอายุ, query/body ทดแทนไม่ได้, Origin มาก่อน, middleware ก่อน JSON parser ใน fixture, safe errors/dependency guards และไม่ยอมรับผล verify แบบ truthy; ยังไม่เชื่อม POST /login จริง
- [x] ติดตั้ง express-rate-limit 8.7.3 เป็น direct dependency แบบตรึงรุ่นแล้ว ผู้ช่วยอ่าน package.json/lock ตรงกัน ผู้พัฒนาส่ง list/audit รวม 0/suite 168 ผ่านวันที่ 3 พฤศจิกายน 2569 ตาม attachment 18d23d43-af5a-4213-be60-eb5899d52034
- [x] มี login-rate-limit.middleware.js/tests ในโปรเจค ผู้ช่วยเทียบตรงตัวอย่างทั้งสอง ผู้พัฒนาส่ง syntax ไม่มี error และ suite 180 ผ่าน/0 ไม่ผ่านวันที่ 3 พฤศจิกายน 2569 ตาม attachment 1c50ca72-d0d6-4327-8728-4be1ee43422c; 12 tests ครอบคลุม quota/429/Retry-After/no-store/request IDs, ไม่ถึง credentials, Origin ก่อน quota, limiter ก่อน CSRF/JSON, trust proxy=false, expiry, store failure และ IPv4/IPv6; ยังไม่ประกอบ POST /login
- [x] มี login-input.middleware.js/tests จริง ผู้ช่วยเทียบตรงตัวอย่างทั้งสอง ผู้พัฒนาส่ง syntax ไม่มี error และ suite 191 ผ่าน/0 ไม่ผ่าน/exit 0 วันที่ 3 พฤศจิกายน 2569 ตาม attachment 1065c8e7-8d0e-45a6-a1e9-5ea426d4a694; 11 tests รวม media type/size16KiB/chunked/Unicode/parse errors/invalid fields/compression/orderและล้าง stale DTO ไม่แก้ raw body; ยังไม่ประกอบ POST /login
- [x] มี account limiter/tests ในโปรเจค ผู้ช่วยเทียบตรงตัวอย่างทั้งสอง ผู้พัฒนาส่ง suite203ผ่าน/0ไม่ผ่าน/exit0 วันที่3พฤศจิกายน2569ตามattachment334e453b-7e3e-4177-b11e-3e48b9e52a89; รวม12tests quota5/60s,normalizedusername,IP/password/queryเปลี่ยนไม่reset,แยกบัญชี,invalidinputไม่ใช้quota,concurrency,expiry,storefailure,context/hash/configguards; ยังไม่ประกอบHTTPlogin
- [x] มี login controller/tests จริง ผู้ช่วยเทียบตรงตัวอย่างทั้งสอง ผู้พัฒนารัน suite 216 ผ่าน/0 ไม่ผ่านวันที่ 3 พฤศจิกายน 2569 ตาม attachment 228dc084-b7ae-4965-b8b4-887072e9da3c; รวม 13 tests ตามกรณีที่ระบุ ยังไม่ประกอบ POST /login ในโปรเจคจริง ณ จุดตรวจนี้
- [x] HTTP login wiring จริง: ผู้ช่วยเทียบทั้ง 8 ไฟล์ตรงตัวอย่าง ผู้พัฒนารัน suite 228 ผ่าน/exit 0 และสคริปต์ HTTP/PostgreSQL ห้า endpoints ผ่าน/rollback/exit 0 วันที่ 3 พฤศจิกายน 2569 ตาม attachment a02bab2a-136f-432d-bec2-abd44fc30578; ไม่ใช่ browser/TLS หรือการรับรอง production
- [x] จำกัดความถี่การลองล็อกอินที่ Backend พร้อม unit/integration tests ตามหลักฐานด้านบน; shared store/proxy/quota สำหรับ production ยังรอทวน
- [x] Frontend LoginForm และสถานะบัญชีจาก App มีจริง; ภาพผู้พัฒนาแสดงบัญชีนักศึกษาทดสอบ และยืนยันรีเฟรชแล้วยังคงหน้าเข้าสู่ระบบสำเร็จ วันที่ 3 พฤศจิกายน 2569
- [x] มี logout client/LogoutButton และจุดเชื่อม App ในโปรเจคจริงแล้ว ผู้ช่วยอ่าน source และ build ผ่าน; UI กับ API จำลองผ่านแล้ว
- [x] ผู้พัฒนายืนยัน logout→refresh ยังแสดงฟอร์ม Login ถูกต้อง หลังปรับ UI วันที่ 3 พฤศจิกายน 2569; หลักฐานเป็นผลผู้พัฒนารายงาน ไม่ใช่การตรวจ JWT เดิมซ้ำด้วยเครื่องมือ
- [x] ตรวจ Chrome กับ P32 ในเครื่องวันที่ 9 พฤศจิกายน 2569 ผ่าน 4 กรณี รหัสผ่านผิดได้ 401/INVALID_CREDENTIALS และล้างช่องรหัสผ่าน คุกกี้ทดสอบที่มี JWT หมดอายุได้ 401 แล้วกลับหน้าล็อกอิน จำลองการเชื่อมต่อขัดข้องเฉพาะคำขอตรวจเซสชันแล้วกดตรวจใหม่ได้ และจำลอง challenge ขัดข้องแล้วฟอร์มกลับมาใช้งานได้โดยไม่ส่ง POST รหัสผ่าน
- [x] Backendมอบหมาย/เพิกถอนบทบาท ตรวจsession/Origin/CSRF/system_admin และเก็บauditครบตามAPI/native checksที่ยืนยันแล้ว หน้าจอเลือกบัญชี/ยืนยันและเส้นทางbrowserอยู่ในรายการค้างแยก
- [ ] ตรวจบทบาท การกระทำ ขอบเขตรายวิชา และความเกี่ยวข้องกับโครงงานที่ Backend
- [ ] จับคู่บัญชีกับรหัสบุคคลที่ตรวจยืนยันแล้ว; การนำเข้ารายชื่อไม่สร้างสิทธิ์ให้อัตโนมัติ
- [ ] ยืนยันสถานะนักศึกษาสำหรับผู้ชม Portfolio แยกจากการเป็นเจ้าของอีเมล

นโยบายที่ตกลงเพิ่มเติม: ใช้บัญชี P32 แยกจากรหัสผ่านมหาวิทยาลัย
ระหว่างพัฒนาใช้อีเมลทดสอบที่ระบุไว้; ก่อนเปิดจริงยืนยันโดเมน live.rmutl.ac.th และ rmutl.ac.th
รายละเอียดอยู่ใน [บัญชีและสิทธิ์](../auth.md); ยังไม่ได้เพิ่ม SSO

## ระยะ 3 — รับข้อมูลอ้างอิงและโครงงาน (FR01, CFR01)

สถานะการเชื่อมจริง พักรอคู่ทีม ส่วนการรับข้อมูลจำลองผ่านครบแล้วที่ checkpoint `1a7c682` Backend ชุดล่าสุดผ่าน 528 ข้อ ผู้พัฒนายืนยัน IF02 จับคู่วิชาและบันทึกได้หลัง IF01 สำเร็จ เหลือยืนยันรหัสรายวิชาที่เปิดสอนและวิธีอ้างรหัสจาก P31 แล้วทดสอบแพ็กและผลตอบรับจริงกับคู่ทีม

- [x] มีร่าง IF02 และรายการข้อมูล/ประเด็นรอยืนยันกับ P31
- [ ] ยืนยัน contract IF01/IF02 กับเจ้าของข้อมูล ทั้งฟิลด์ ชนิดข้อมูล รุ่น ผู้เริ่มเรียก และวิธียืนยันระบบ
- [x] จัดแพ็กจำลอง IF01/IF02 และตัวตรวจ preview ระดับ service แบบอ่านอย่างเดียว ครอบคลุม PREVIEW-01 ถึง PREVIEW-07 เทสต์เฉพาะส่วน 7 ข้อและ Backend ทั้งชุด 504 ข้อผ่าน
- [ ] รับข้อมูลอ้างอิง IF01 ตามสิทธิ์และรุ่น
- [ ] รับเฉพาะโครงงานอนุมัติจาก P31 พร้อมรหัสสมาชิก/ที่ปรึกษาและเอกสารอ้างอิง
- [ ] ตรวจข้อมูล รหัสอ้างอิง สิทธิ์ รุ่น checksum และข้อมูลซ้ำ
- [x] สร้าง API development และหน้า /admin/imports สำหรับตรวจแพ็กจำลอง IF01/IF02 ผ่าน Backend 508 ข้อ Frontend 50 ข้อ และ Chrome กับ API จำลอง 4 กลุ่ม
- [x] ผู้พัฒนาส่งผลจากหน้า /admin/imports กับ Backend ในเครื่องครบทั้งสองแพ็ก IF01 พร้อมตรวจยืนยันทั้ง 2 วิชาในเทอมเดียวกัน และ IF02 แสดง 1 พร้อม 1 รอจับคู่ 4 ต้องแก้ไข 1 เคยนำเข้าแล้ว พร้อมระงับการยืนยันแพ็ก
- [ ] แสดง preview/error ของแพ็กจริงก่อนผู้มีสิทธิ์ยืนยันบันทึก
- [x] เก็บหน้า preview IF01/IF02 เป็น checkpoint `8e2e488` แล้ว
- [x] เตรียม migration ประวัติแพ็กจำลอง ผ่าน PGlite และ preflight บน p32_dev
- [x] ผู้พัฒนารัน migration ประวัติแพ็กจำลองบน p32_dev Applied 1 และ exit 0 ผู้ช่วยตรวจสิทธิ์ p32_app กับ PostgreSQL จริงและทดสอบรายการซ้ำ หลัง rollback เหลือข้อมูลทดสอบ 0/0
- [x] Service ยืนยันแพ็กตรวจสิทธิ์และ preview ซ้ำ รองรับการคืนใบรับผลเดิมและปฏิเสธรหัสแพ็กขัดแย้ง ผ่านเทสต์ด้วย repository จำลอง 8 ข้อและ Backend ทั้งชุด 516 ข้อ
- [x] Repository ยืนยันแพ็กและ transaction ผ่าน PostgreSQL ชั่วคราว คำขอซ้อนได้ใบรับผลเดียวกัน เขียนล้มเหลว rollback 0/0 และแพ็กใหม่เห็นประวัติที่บันทึกแล้ว Backend ทั้งชุด 519 ข้อ
- [x] ต่อขั้นยืนยันและ fingerprint ผ่าน HTTP และหน้า /admin/imports แล้ว Backend 522 ข้อ Frontend 52 ข้อ และ Chrome กับ API จำลอง 4 กลุ่มผ่าน
- [x] ตรวจหน้าเว็บกับ PostgreSQL ในเครื่อง IF01 เปิดซ้ำเห็นใบรับผลตรงกับฐานและมีสองรายการรุ่น 1 ภายใต้ใบรับผลเดียว ส่วน IF02 ถูกระงับและมีใบรับผล 0 รายการ
- [x] แพ็กจำลองรุ่นใหม่ เก็บประวัติรุ่น 1 และ 2 คืนใบรับผลเดิมให้แพ็กรุ่น 1 และปฏิเสธรุ่นเก่าที่ยังไม่เคยบันทึก ทดสอบผ่านบน PostgreSQL ชั่วคราวและ Backend ทั้งชุด 525 ข้อ
- [x] ตรวจ IF01 รุ่น 2 จากหน้าเว็บและ p32_dev ใบรับผลใหม่แยกจากใบรับผลรุ่น 1 และยังตรวจย้อนหลังได้ครบทั้งสามแถว
- [ ] เก็บแหล่งที่มา รุ่น ผลนำเข้า และผลตอบรับตามสัญญาแพ็กจริง
- [x] เทียบ JSON ที่ส่งตรงกับไฟล์ JSON จำลองผ่าน HTTP เดียวกัน IF01 ผล preview และใบรับผลตรงกันเมื่อส่งซ้ำ IF02 ระงับเหมือนกัน HTTP 40 ข้อและ Backend ทั้งชุด 527 ข้อผ่าน
- [x] ทดสอบแพ็กจำลองต่อเนื่อง IF02 จับคู่วิชาจาก IF01 หลัง COMMIT และปฏิเสธข้ามเทอมบน PostgreSQL ชั่วคราว Backend ทั้งชุดผ่าน 528 ข้อ
- [x] ตรวจจากหน้าเว็บกับ p32_dev ครบ IF02 ถูกระงับก่อนบันทึก IF01 และจับคู่วิชาได้หลัง IF01 บันทึกสำเร็จ ใบรับผลทั้งสองตรงกับฐานและบันทึกตามลำดับ
- [ ] ทดสอบ API และแพ็กไฟล์รูปแบบจริงที่คู่ทีมยืนยัน รวมไฟล์แนบและผลตอบรับ
- [ ] ทดสอบร่วมกับ API ของ P31/P1P2 จริง และแยกหลักฐานจาก mock/ไฟล์

รายละเอียดร่าง: [สัญญารับ–ส่งข้อมูล](../integration/contracts.md)

## ระยะ 4 — เส้นทางรายงานครบหนึ่งรอบ (FR03–FR05, FR18)

เตรียมและทดสอบด้วยข้อมูลสมมติระหว่างรอสัญญา IF01/IF02 ใช้ข้อมูลภายใน P32 ได้แก่ รายวิชาที่เปิดสอน โครงงาน และความสัมพันธ์ของสมาชิก ที่ปรึกษา และผู้ดูแลวิชา เมื่อได้ข้อมูลจริงให้ทดสอบการจับคู่ข้อมูลกับรหัสภายในก่อนเปิดใช้กับผู้ใช้จริง

### ลำดับงานย่อย

1. เตรียม fixture สองโครงงานและผู้ใช้สามบทบาทในวิชาที่เปิดสอน พร้อมกรณีผู้ใช้อยู่นอกโครงงานหรือคนละเทอม เพื่อให้ทดสอบทั้งการอนุญาตและปฏิเสธได้
2. วางแบบข้อมูลรายงานรอบแรก แยกรอบส่งจากรุ่นเอกสาร และเก็บผู้ส่ง เวลาส่ง ผู้ตรวจ ข้อเสนอแนะ และหลักฐานการลงลายเซ็นรับรองตามรุ่นที่ตรวจ
3. ต่อ Backend ให้นักศึกษาส่งรายงานแก่ที่ปรึกษา ที่ปรึกษาที่ได้รับมอบหมายตรวจและส่งกลับแก้ไขหรือลงลายเซ็นรับรองเมื่อผ่าน ระบบส่งต่อและแสดงรายงานแก่ผู้ดูแลวิชาเมื่อมีลายเซ็นรับรองของรายงานรุ่นนั้นแล้ว ใช้กฎ SCOPE-01 ถึง SCOPE-03 ร่วมกับสถานะรายงาน
4. รองรับการส่งรุ่นแก้ไขและเก็บประวัติเดิม รุ่นแก้ไขต้องได้รับลายเซ็นรับรองของรุ่นนั้นก่อนส่งต่อ ตรวจการส่งซ้ำ การตรวจคนละรุ่น และการข้ามขั้นให้ครบ
5. ทำหน้าเว็บสำหรับนักศึกษา ที่ปรึกษา และผู้ดูแลวิชา แล้วทดสอบครบเส้นทางด้วยข้อมูลจำลองก่อนนำข้อมูลจริงมาเชื่อม

ทดสอบเส้นทาง PDF ครบหนึ่งรอบบนเบราว์เซอร์แล้ว นักศึกษาส่งรุ่นแรก ที่ปรึกษาส่งกลับ นักศึกษาส่งรุ่น 2 ที่ปรึกษาแนบ PDF ที่เซ็นแล้ว และผู้ดูแลรายวิชาบันทึกการตรวจ พร้อมตรวจการดาวน์โหลดและสถานะหลังรีเฟรชจาก Chrome

หน้าแรกแสดงชื่อบัญชี ป้ายบทบาท และเมนูตามสิทธิ์ ตรวจบน Chrome ที่ความกว้าง 390 px ด้วยบัญชีทั้งสามบทบาทของรายงานและบัญชีผู้ดูแลระบบ ชุดทดสอบ Backend ผ่าน 531 ข้อ ชุด HTTP ของรายงานผ่าน 15 ข้อ และ Frontend ผ่าน 65 ข้อ พร้อม lint, typecheck และ build ขั้นตอนทำซ้ำอยู่ใน [คู่มือทดสอบรายงาน](../report-workflow.md)

รอบแรกเก็บ **สรุปผลการดำเนินงาน** และ **งานที่จะทำต่อ** คู่กับ PDF แต่ละรุ่น ชุด HTTP รายงานผ่าน 16 ข้อ ครอบคลุมการแก้ไขโดยเก็บรุ่นเดิมและการจำกัดสิทธิ์ก่อนรับรอง Frontend ผ่าน 66 ข้อ ลง migration ใน `p32_dev` แล้วและตรวจว่ารายงานที่รับรองเดิมยังเปิดได้ ผู้พัฒนายืนยันว่าทดสอบ **กลุ่มทดสอบข้อมูลความก้าวหน้า** ผ่านบนเบราว์เซอร์ ภาพผลตรวจแสดงรายงานรอบที่ 1 รุ่น 2 ข้อมูลทั้งสองช่อง ลิงก์ดาวน์โหลด PDF ฉบับรับรอง และสถานะ **ตรวจแล้ว** พร้อมหมายเหตุจากผู้ดูแลรายวิชา การจับคู่ช่องกับ ENG.P.01 และ ENG.P.02 อยู่ในระยะ 5 ส่วนการรับแพ็กจริงของระยะ 3 ยังรอคู่ทีม

- [x] เตรียมข้อมูลรายวิชาขั้นต่ำและโครงงานทดสอบที่ผูกสมาชิก/ที่ปรึกษาถูกต้อง
- [x] ทดสอบแบบข้อมูลแยกรอบ รุ่นรายงาน และผลตรวจ พร้อมเงื่อนไขหลักฐานลายเซ็นในฐานทดสอบ
- [x] เพิ่ม API ส่ง PDF รุ่นแรกสำหรับโหมดพัฒนา ตรวจสมาชิกโครงงาน ที่ปรึกษา และป้องกันการส่งรุ่นแรกซ้ำ
- [x] เพิ่มหน้าเว็บนักศึกษาเลือกโครงงานที่มีสิทธิ์ ดูสถานะและข้อเสนอแนะ และส่ง PDF รุ่นแรกหรือฉบับแก้ไข
- [x] นักศึกษาส่ง PDF รุ่นแรกจากหน้าเว็บและเห็นสถานะรอที่ปรึกษาตรวจ
- [x] เพิ่มสรุปผลการดำเนินงานและงานที่จะทำต่อ และทดสอบการบันทึกตามรุ่นและการแสดงตามสิทธิ์ผ่าน HTTP
- [x] ทดสอบส่งและตรวจรายงานที่กรอกข้อมูลทั้งสองช่องผ่านเบราว์เซอร์ด้วยกลุ่มทดสอบข้อมูลความก้าวหน้า
- [x] เพิ่ม API คิวและดาวน์โหลดรายงานที่รอตรวจให้ที่ปรึกษาที่ได้รับมอบหมาย พร้อมส่งกลับแก้ไขและบันทึกข้อเสนอแนะ
- [x] API ให้ที่ปรึกษาที่ได้รับมอบหมายยืนยันและแนบ PDF ที่ลงลายเซ็นแล้วสำหรับรายงานรุ่นที่ตรวจผ่าน
- [x] เพิ่มหน้าเว็บคิวที่ปรึกษาสำหรับดาวน์โหลด ส่งกลับแก้ไข และแนบ PDF ที่ลงลายเซ็นแล้ว
- [x] ทดสอบส่งกลับ ส่งฉบับแก้ไข และแนบ PDF รับรองจากหน้าเว็บ
- [x] API ให้ผู้ดูแลวิชาเห็นรายการและดาวน์โหลดเฉพาะ PDF ที่ผ่านการรับรองในรายวิชาและภาคเรียนที่รับผิดชอบ
- [x] API ให้ผู้ดูแลรายวิชาบันทึกว่าตรวจรายงานรุ่นที่รับรองแล้วพร้อมหมายเหตุและป้องกันการบันทึกซ้ำ
- [x] เพิ่มหน้าเว็บผู้ดูแลรายวิชาและตรวจคิวรุ่น 2 ด้วยบัญชีสมมติ
- [x] ผู้ดูแลรายวิชาบันทึกการตรวจรุ่น 2 จากเบราว์เซอร์ และยืนยันผลกับหมายเหตุจากฐานข้อมูล
- [x] ตรวจการดาวน์โหลด PDF ฉบับรับรองและยืนยันสถานะตรวจแล้วพร้อมหมายเหตุหลังรีเฟรชหน้าผู้ดูแลใน Chrome
- [x] ตรวจชื่อบัญชี ป้ายบทบาท และเมนูหน้าแรกบน Chrome ที่ความกว้าง 390 px ด้วยบัญชีทดสอบสี่บทบาท และทดสอบว่า API ปฏิเสธการเปิด URL ตรงเมื่อบทบาทไม่ตรง
- [x] API ให้นักศึกษาดูข้อเสนอแนะและส่งรุ่นแก้ไขหลังที่ปรึกษาส่งกลับ โดยเก็บไฟล์รุ่นเก่าและผลตรวจตามรุ่น
- [x] ทดสอบ HTTP ว่ารายงานที่ขาด PDF รับรองหรือถูกส่งกลับแก้ไขไม่อยู่ในรายการของผู้ดูแลและดาวน์โหลดผ่านลิงก์ตรงไม่ได้
- [x] ทดสอบสถานะ การส่งซ้ำ ประวัติ การปฏิเสธผู้ไม่มีสิทธิ์ และการที่ลายเซ็นรุ่นเดิมใช้เปิดรายงานรุ่นแก้ไขไม่ได้

## ระยะ 5 — ข้อมูลรายวิชาและรายงานครบ 3 รอบ (FR02–FR05)

- [x] เพิ่มหน้าและ API สำหรับเผยแพร่ อ่าน แก้ไข และเก็บประกาศตามรายวิชาและเทอม พร้อมประวัติตามรุ่น ฐาน `p32_dev` ผ่านการทดสอบโดยย้อนข้อมูลทดสอบออกแล้ว ดู [API และวิธีลองประกาศ](../api/course-announcements.md)
- [x] ตรวจจากภาพทดสอบว่าฝั่งผู้อ่านเห็นประกาศที่เผยแพร่ และหลังเก็บประกาศแล้วผู้ดูแลยังเห็นรายการ ส่วนฝั่งผู้อ่านไม่เห็นประกาศนั้น
- [x] ปรับหน้าประกาศให้เลื่อนทีละรายการและวางพื้นที่กำหนดการคู่กันบนจอกว้าง ตรวจ Chrome ที่ 1,440 และ 390 พิกเซลด้วยข้อมูล API จำลอง
- [x] ตรวจการเผยแพร่ แก้ไข และเก็บประกาศบน Chrome ด้วยบัญชีทดสอบบน `p32_dev` ผู้ดูแลยังเห็นในประวัติ ส่วนรายการและ URL รูปถูกปิดจากบัญชีนักศึกษา
- [x] เพิ่มปฏิทินและกำหนดส่งตามรายวิชาและเทอม ผู้ดูแลสร้าง แก้ไข และยกเลิกได้ มีประวัติและวันนับถอยหลังตามเวลาไทย ผ่านการทดสอบ HTTP, PostgreSQL `p32_dev` แบบ rollback และ Chrome ด้วย API จำลอง ดู [วิธีลองปฏิทิน](../api/course-schedule.md)
- [x] แสดงประชาสัมพันธ์และกำหนดการบนหน้าแรกหลังล็อกอิน แยกหน้าจัดการสำหรับผู้ดูแลรายวิชา เพิ่มรูปประกาศหนึ่งรูปพร้อมคำอธิบาย และปฏิทินรายเดือนที่เลือกดูได้ตามวัน ตรวจ Chrome ที่ 1,440 และ 390 พิกเซลด้วย API จำลอง และ PostgreSQL แบบ rollback
- [x] ตรวจการแนบรูปและการสร้าง แก้วัน และยกเลิกกำหนดส่งบน Chrome กับ `p32_dev` นักศึกษาเห็นรูปและกำหนดการในหน้าแรกกับปฏิทินรายเดือนตามรายวิชาที่เลือก
- [x] จัดการคู่มือ ระเบียบ และแบบฟอร์ม PDF ตามสิทธิ์ในหน้า **เอกสารรายวิชา** ดู [API และวิธีทดสอบเอกสาร](../api/course-documents.md) ลง migration ใน `p32_dev` แล้ว ชุด HTTP/PGlite ผ่าน 23 ข้อรวมกรณีข้ามวิชาและคำขอเขียนซ้ำ ตรวจ Chrome ด้วยผู้ดูแลที่ 1,440 พิกเซลและนักศึกษาที่ 390 พิกเซลแล้ว นักศึกษาดาวน์โหลดฉบับปัจจุบันได้ ส่วนลิงก์ฉบับเดิมและฉบับที่เก็บแล้วคืน `404`
- [x] แยกเมนู **เอกสารรายวิชา** ให้เปิดตัวเลือกรายวิชาและรายการ PDF โดยตรง ย้ายประชาสัมพันธ์และกำหนดการสำหรับผู้อ่านไปที่หน้าแรก และเปิดหน้าจัดการจากรายวิชาที่ผู้ดูแลได้รับมอบหมาย
- [x] เพิ่มปุ่มย่อ–ขยายแถบเมนูบนเดสก์ท็อปและจำค่าหลังรีเฟรช ตรวจ Chrome ด้วยบัญชีนักศึกษาที่ 1,440 และ 390 พิกเซล รวมการปิดเมนูมือถือและการปฏิเสธบัญชีนักศึกษาที่เปิดหน้าจัดการโดยตรง ตรวจว่าบัญชีผู้ดูแลที่ 1,440 พิกเซลเข้าหน้าจัดการได้ตามสิทธิ์ Frontend tests 66 ข้อและ production build ผ่าน
- [x] เทียบแบบ ENG.P.01 และ ENG.P.02 ในคู่มือคณะปี 2568 กับ P32-FR04 ฉบับอนุมัติ และบันทึกการจับคู่ข้อมูล ผู้กรอก และผู้รับรองไว้ใน [กระบวนการรายงาน](../report-workflow.md#การจับคู่แบบ-engp01-และ-engp02-สำหรับรายงาน-3-รอบ)
- [x] ขยายรายงานความก้าวหน้าเป็น 3 รอบ ทั้ง API และหน้าจอ แยกรุ่นและประวัติตามรอบ ให้ผู้ดูแลเลือกผูกกำหนดส่งกับรอบจากปฏิทินรายวิชา ลง migration บน `p32_dev` แล้วและตรวจว่าข้อมูลรอบ 1 เดิมตรงกัน
- [x] ตรวจเส้นทางนักศึกษา ที่ปรึกษา และผู้ดูแลรายวิชาด้วย HTTP/PGlite และ PostgreSQL แบบ rollback ครอบคลุมการส่งกลับแก้ไข ส่งรุ่นใหม่ รับรองด้วย PDF ตรวจรายงาน และขอบเขตสิทธิ์ของรายวิชา รุ่น และรอบ ตรวจ Chrome ด้วยนักศึกษาที่ 390 พิกเซลและอีกสองบทบาทที่ 1,440 พิกเซล ครอบคลุมการเลือกรอบ ประวัติเดิม คิว และตัวเลือกผูกกำหนดส่ง Backend 531 ข้อ ชุด HTTP/PGlite 25 ข้อ และ Frontend 68 ข้อผ่าน
- [x] เพิ่มกำหนดการ ENGSE212 ภาคเรียน 2/2569 แยกในฐานพัฒนาและผูกวันส่ง 3 รอบกับหน้ารายงานและ Dashboard พร้อมประกาศและเอกสาร [สรุปกำหนดการ](../api/engse212-2569-2.md)
- [ ] อ้าง PLAN-12/LATE-01–03: ใช้กติกาปิดรอบเดิมเมื่อพ้นวันรับและรับงานค้าง/ฉบับแก้ในช่วงรับถัดไปโดยคงรอบต้นทางเป็นฐาน หลังปิดรอบ3รับเฉพาะข้อยกเว้นที่ปรึกษาพิจารณา ใช้วันเวลาเปิด–ปิดจริงและคงสิทธิ์/สถานะเดิม

## ระยะ 6 — ขั้นตอนรายวิชา สอบ และตรวจเล่ม (FR06–FR14)

- [x] FR06 คำขอทำโครงงานต่อ พร้อมแบบฟอร์ม PDF ผลพิจารณา หลักฐาน และประวัติฉบับแก้ไขบนเครื่องพัฒนา ลง migration บน `p32_dev` และตรวจเส้นทางแบบ rollback แล้ว Backend 531 ข้อ, HTTP/PGlite 26 ข้อ และ Frontend 68 ข้อผ่าน ตรวจหน้าและเมนูบน Chrome ด้วยนักศึกษาที่ 390 พิกเซลและผู้ดูแลที่ 1,440 พิกเซล [คู่มือ FR06](../api/continuation-requests.md)
- [x] FR07 ยื่นคำขอสอบพร้อม ENG.P.03 ร่างเล่ม และเอกสารประกอบ PDF แยกประเภท ผู้ดูแลอ่านตามรายวิชาและภาคเรียนที่ได้รับมอบหมาย ลง migration บน `p32_dev` แล้ว ทดสอบ Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 43 ข้อ และ Frontend 68 ข้อผ่าน ตรวจ Chrome ที่ 390 และ 1,440 พิกเซล และทดสอบส่งไฟล์รวม 15 MiB ผ่าน Next.js [คู่มือ FR07](../api/exam-requests.md)
- [x] FR08 ผู้ดูแลบันทึกผลตรวจเอกสารและผลพิจารณาสิทธิ์สอบตามหลักฐาน นักศึกษาส่งฉบับแก้ไขและติดตามผลแยกตามฉบับได้ ลง migration บน `p32_dev` และทดสอบแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 44 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจฟอร์มบน Chrome ที่ 390 และ 1,440 พิกเซลด้วยข้อมูลคำขอจำลอง [คู่มือ FR07–FR08](../api/exam-requests.md)
- [x] FR09 ผู้ดูแลบันทึกกรรมการ วัน เวลา ห้อง และหลักฐานแต่งตั้ง พร้อมยืนยันก่อนเผยแพร่ นักศึกษาและกรรมการเห็นตามขอบเขต ลง migration บน `p32_dev` และทดสอบแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 45 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจหน้าจอทั้งสามบทบาทบน Chrome ด้วยข้อมูลกำหนดสอบจำลอง [คู่มือ FR09](../api/exam-requests.md#กำหนดสอบและหลักฐานแต่งตั้ง-fr09)
- [x] FR10 ผู้ดูแลหรือกรรมการที่ได้รับมอบหมายบันทึกผลสอบพร้อมเอกสารประเมินตามกำหนดสอบที่ยืนยัน นักศึกษาเห็นผลและข้อเสนอแนะของกลุ่มตน ลง migration บน `p32_dev` และตรวจแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 46 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจ Chrome ทั้งสามบทบาทด้วยข้อมูลผลสอบจำลอง [คู่มือ FR10](../api/exam-requests.md#ผลสอบและเอกสารประเมิน-fr10)
- [x] FR11 บันทึกรายการแก้ไขจากผลสอบ นักศึกษาส่ง PDF และที่ปรึกษาตรวจรายข้อตามฉบับ เก็บประวัติฉบับและผลตรวจ ลง migration บน `p32_dev` และตรวจเส้นทางแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 47 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจหน้าที่ปรึกษาใน Chrome ด้วยข้อมูลจำลอง [คู่มือ FR11](../api/exam-requests.md#รายการแก้ไขหลังสอบ-fr11)
- [x] FR12 นักศึกษาส่งเล่ม PDF และที่ปรึกษาตรวจรายข้อ รับรองหรือส่งกลับตามผลตรวจ เก็บชื่อผู้ตรวจ เวลา และเช็กลิสต์ตามฉบับ ลง migration บน `p32_dev` และตรวจแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 48 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจฟอร์มที่ปรึกษาใน Chrome ด้วยข้อมูลจำลอง [คู่มือ FR12](../api/exam-requests.md#ส่งเล่มและตรวจตามเช็กลิสต์-fr12)
- [x] FR13 ส่วนอนุมัติเข้าเล่ม ผู้ดูแลรายวิชาอนุมัติหรือส่งกลับได้ตามฉบับล่าสุดที่ที่ปรึกษารับรอง นักศึกษาเห็นเหตุผลและส่งฉบับใหม่ให้ที่ปรึกษาตรวจซ้ำ ลง migration บน `p32_dev` และตรวจแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 49 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจหน้าผู้ดูแลใน Chrome ด้วยข้อมูลจำลอง [คู่มือ FR13](../api/exam-requests.md#พิจารณาอนุมัติเข้าเล่ม-fr13)
- [x] FR14 บันทึกประเภท เหตุผล สถานะ ผลตามเอกสาร และหลักฐาน ผู้ดูแลมอบหมายหรือถอนสิทธิ์ผู้บันทึกตามโครงงานได้ ลง migration บน `p32_dev` และตรวจแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 50 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจการมอบหมายใน Chrome ด้วยข้อมูลจำลอง [คู่มือ FR14](../api/special-cases.md)
- [x] ตรวจรวมระยะ 6 ผ่าน Express app และ API ล็อกอินจริงบน PGlite ชั่วคราว ใช้โครงงานเดียวกันตั้งแต่คำขอทำโครงงานต่อ ยื่นสอบ พิจารณาสิทธิ์ บันทึกผล แก้หลังสอบ ตรวจเล่ม และอนุมัติเข้าเล่ม ตรวจกรณีพิเศษและถอนสิทธิ์ผู้บันทึกพร้อมเมนูและลิงก์หลักฐาน ชุดสิทธิ์และ HTTP ผ่าน 50 ข้อ Backend 531 ข้อ Frontend 68 ข้อ [วิธีตรวจซ้ำ](../api/exam-requests.md#วิธีตรวจ)

### งานที่รอข้อมูลรายวิชา

- [ ] FR08 พัฒนาการกดรับรองในระบบโดยที่ปรึกษาพร้อมเอกสารมีลายเซ็น และเก็บผล/หลักฐานตรวจภายนอกให้ผู้รับผิดชอบรายวิชาพิจารณา ตามข้อยืนยันผู้ใช้ ส่วนวันอนุมัติจริงใช้ค่ารายวิชา ไม่ถือว่ากระบวนการใหม่ผ่านจากผลทดสอบย้อนหลัง
- [ ] FR09 รอกำหนดวัน เวลา ห้อง และกรรมการรายกลุ่มเพื่อลงประกาศจริง ช่วงสอบ 8–12 มี.ค. 2570 อยู่ในปฏิทินแล้ว
- [ ] FR11 รอวันประกาศผลสอบจริงรายกลุ่มและเงื่อนไขกรณีล่าช้าเพื่อคำนวณกำหนดแก้ไขและตรวจให้เสร็จภายใน 14 วัน วันประกาศผู้มีสิทธิ์สอบ 5 มี.ค. 2570 เป็นคนละรายการ
- [ ] FR12 ขอให้รายวิชาทวนรายการตรวจเล่มจริง เช็กลิสต์บนเครื่องพัฒนาใช้หัวข้อจากคู่มือ 5 หมวด
- [ ] FR13 รอวันส่งเล่มจริงและรายละเอียดหลักฐานที่รายวิชาใช้ตรวจรับฉบับสมบูรณ์ กลับมาเพิ่มขั้นส่งและตรวจรับเมื่อยืนยันแล้ว

## ระยะ 7 — Digital Portfolio (FR15)

- [x] หน้าฉบับร่างส่วนตัวผูกโครงงาน พร้อมผู้ร่วมสร้าง บทบาท หน้าที่ และทักษะ ตรวจเจ้าของและป้องกันบันทึกทับ ลง migration บน `p32_dev` และตรวจแบบ rollback แล้ว Backend 531 ข้อ ชุดสิทธิ์และ HTTP/PGlite 51 ข้อ Frontend 68 ข้อและ build ผ่าน ตรวจการบันทึกและฉบับเปลี่ยนบน Chrome ด้วยข้อมูลจำลอง [คู่มือ API](../api/portfolio.md)
- [x] เลือกแสดงหรือซ่อนในหน้าตัวอย่างส่วนตัวของเจ้าของเป็นรายผลงาน พร้อมทักษะรายผลงาน ตรวจสิทธิ์เจ้าของและป้องกันการบันทึกทับบน `p32_dev` แบบ rollback แล้ว [คู่มือ API](../api/portfolio.md)
- [x] แนบ แทนที่ ดาวน์โหลด และลบ PDF ส่วนตัวหนึ่งไฟล์ต่อผลงาน พร้อมให้เจ้าของยืนยันสิทธิ์เผยแพร่ ทดสอบ TC15 และ PostgreSQL บน `p32_dev` แบบ rollback แล้ว [คู่มือ API](../api/portfolio.md)
- [x] เจ้าของบันทึกตัวเลือกเปิดหรือปิดการชมผลงานและดาวน์โหลด PDF แยกกัน ปิดผลงานแล้วปิดสิทธิ์ PDF ด้วย และไฟล์ใหม่เริ่มจากปิด [คู่มือ API](../api/portfolio.md)
- [ ] ผู้ชมเป็นนักศึกษาภายในที่ยืนยันสถานะและได้รับสิทธิ์
- [ ] ทดสอบสิทธิ์ผู้ชมและผลหลังยกเลิกการเปิดชม รวม URL ไฟล์โดยตรง
- [ ] ตรวจว่าเอกสารภายใน คะแนน และข้อเสนอแนะไม่เปิดเผยตามผลงานอัตโนมัติ

Portfolio เป็นทางเลือก ไม่เป็นเงื่อนไขบังคับการผ่านรายวิชา

## ระยะ 8 — ส่งข้อมูล IF03 ให้ P1 ภายใน P1P2 (FR16, CFR01)

- [ ] ยืนยัน contract ข้อมูลสรุปและดัชนีหลักฐาน ขอบเขตสิทธิ์ และผลตอบรับกับคู่ทีม
- [x] เตรียมตัวสร้างแพ็กจำลองที่มีรหัส แหล่งที่มา ช่วงเวลา เจ้าของข้อมูล และรุ่น พร้อมคำสั่งดู JSON [ร่าง IF03](../integration/contracts.md#if03-ส่งข้อมูลสรุปและดัชนีหลักฐานให้-p1)
- [ ] ส่งข้อมูลได้ก่อน/โดยไม่ต้องเปิดชม Portfolio
- [x] ในแพ็กจำลอง นับหลักฐานหนึ่งครั้งต่อรหัสต้นทางและรุ่น ใช้รหัสแพ็กและ digest ตรวจความต่างเมื่อสร้างซ้ำ
- [ ] เชื่อมการบันทึกผลเพื่อป้องกันการส่งหรือรับแพ็กซ้ำในระบบคู่เชื่อม
- [x] ทดสอบบนตัวรับจำลองว่าหมดเวลารอใบรับผลแล้วส่งแพ็กเดิมซ้ำได้ใบรับผลเดิม ส่วนเนื้อหาที่เปลี่ยนภายใต้รหัสเดิมคืน 409
- [ ] เก็บผลส่งและใบรับผลถาวร เชื่อมการตรวจสิทธิ์คู่ระบบและกติกา timeout/ส่งซ้ำตามสัญญาจริง
- [x] ตรวจตัวสร้างและคำสั่งอ่าน fixture JSON บนเครื่อง
- [ ] ทดสอบไฟล์แลกเปลี่ยนและ API กับคู่ทีมจริง

## ระยะ 9 — ส่วนสนับสนุน (FR17–FR18, CFR02–CFR03)

- [x] Dashboard งานรายงานบนหน้าแรกแสดงสถานะและกำหนดส่งตามโครงงานกับรอบที่เลือก และสรุปคิวรอตรวจตามสิทธิ์ที่ปรึกษาและผู้ดูแลรายวิชา มีลิงก์เปิดคิวเต็ม ตรวจ Chrome ด้วย API จำลองที่ 390 และ 1,440 พิกเซล ส่วน API เดิมผ่านชุดตรวจสิทธิ์และ HTTP/PGlite 51 ข้อ Frontend 68 ข้อ พร้อม lint และ build
- [x] แจ้งเตือนรายงานภายในเว็บสำหรับสามเหตุการณ์ นักศึกษาส่งรายงาน → ที่ปรึกษา, ที่ปรึกษาส่งกลับ → สมาชิกนักศึกษา, ที่ปรึกษารับรองพร้อม PDF → ผู้ดูแลรายวิชา ผู้รับกดอ่านได้แยกกันและหมดสิทธิ์เห็นเมื่อเปลี่ยนการมอบหมาย [พฤติกรรมและ API](../api/report-notifications.md)
- [x] รายการแจ้งเตือนอ่านจากข้อมูลที่บันทึกสำเร็จ ใช้สิทธิ์เดียวกับคิวรายงาน และทำเครื่องหมายอ่านซ้ำได้โดยไม่เพิ่มแถว รายการและการบันทึกการอ่านแยกจากคำขอส่ง/ตรวจรายงาน
- [ ] LINE และอีเมลตามผู้เกี่ยวข้อง พักตามที่ตกลงไว้ ส่วนแจ้งเตือนในเว็บเปิดใช้งานแล้ว
- [x] ทวนประวัติผู้ดำเนินการ เวลา และฉบับของงานรายวิชา พร้อมเพิ่มประวัติ Portfolio ตามรุ่นสำหรับการแก้ไข เลือกแสดง เปลี่ยนสิทธิ์ และเปลี่ยนไฟล์แนบ [ขอบเขตประวัติและไฟล์](../api/private-files-and-history.md)
- [x] ใช้การตรวจชนิด ขนาด และสิทธิ์เดิมกับการอัปโหลด พร้อมส่งขนาดและ SHA-256 ในคำตอบดาวน์โหลดไฟล์ส่วนตัว การเปรียบเทียบ checksum ก่อนสำรองกับหลังการกู้คืนอยู่ในระยะ 10
- [x] ผู้ดูแลรายวิชาดาวน์โหลด XLSX สถานะการส่งรายงานตามรายวิชา ภาคเรียน และรอบที่เลือก แสดงเฉพาะสถานะและข้อมูลฉบับที่รับรองแล้ว [ขอบเขตข้อมูลและวิธีทดสอบ](../api/report-submission-export.md)
- [x] เพิ่มรายงานสรุปความก้าวหน้า PDF และหน้าพิมพ์ตามวิชา ภาคเรียน และรอบ ใช้เฉพาะฉบับล่าสุดที่มี PDF ที่ปรึกษารับรอง [ขอบเขตข้อมูลและการติดตั้ง](../api/report-submission-export.md)
- [x] ตรวจภาษาไทยและเวลาไทยของ XLSX ใน Excel และ PDF แบบหลายหน้าด้วยข้อมูลทดสอบ ตรวจสิทธิ์ข้ามบทบาท วิชา และรอบ พร้อมยืนยันการเปิดหน้าพิมพ์บน Chrome

ตรวจรอบปิดงานในขอบเขตระยะ 9 ด้วยชุดทดสอบแบ็กเอนด์ 541 ข้อ และชุดทดสอบ HTTP/PGlite 38 ข้อ ติดตั้ง migration ประวัติ Portfolio บน PostgreSQL `p32_dev` และตรวจดาวน์โหลดแบบฟอร์ม ENG.P.01 ผ่าน Next.js บนเครื่อง โดย SHA-256 ตรงกันใน GET และ HEAD และคำขอก่อนเข้าสู่ระบบไม่มีค่า digest

## ระยะ 10 — ตรวจรวม ติดตั้ง และส่งมอบ

**สถานะโครงการ — ยังอยู่ระหว่างพัฒนาและยังส่งมอบไม่ได้** ผลที่มีครอบคลุมการทำงานในเครื่องและการจำลองคู่เชื่อม

- มี [RTM ฉบับพัฒนา](../requirements-traceability.md) และ [ตารางสิทธิ์](../permission-matrix.md) แล้ว ใช้ตามเก็บผลทดสอบที่ยังขาดและบันทึกผลจากคู่ทีมเมื่อเชื่อมจริง
- ก่อนจัดชุดส่งมอบ ให้ยืนยันสัญญาข้อมูลและสิทธิ์ของ IF01, IF02 และ IF03 เชื่อมคู่ระบบตามสัญญา แล้วทดสอบการรับและส่งข้อมูลร่วมกัน รวมกรณีระบบปลายทางไม่ตอบ หมดเวลารอ และส่งซ้ำ ใช้เงื่อนไขตรวจรับรายวิชาและเกณฑ์คุณภาพที่ตกลงไว้ปิดงาน [สัญญาและรายการที่ต้องยืนยัน](../integration/contracts.md)

ผลตรวจรอบแรก 15 พฤศจิกายน 2569 แบ็กเอนด์ผ่าน 541 ข้อ ชุดตรวจสิทธิ์และเส้นทาง HTTP/PGlite ผ่าน 54 ข้อ ชุด HTTP เดียวกันส่วน workflow ผ่าน 38 ข้อบน PostgreSQL 18.6 Frontend ผ่าน 68 ข้อ พร้อม lint และ build ผู้รับ IF03 จำลองรับหนึ่งแพ็กหลังผู้ส่งเจอ timeout และส่งซ้ำ [วิธีรันซ้ำและขอบเขตผลตรวจ](../phase-10-verification.md)

- [x] ตรวจเส้นทางที่พร้อมในเครื่องด้วยแพ็กนำเข้า IF01/IF02 จำลองและชุด HTTP ที่เดินรายงาน คำขอ สอบ แก้ไข ตรวจเล่ม และอนุมัติเข้าเล่ม
- [ ] ทดสอบเส้นทางต่อเนื่องจากข้อมูลนำเข้าจริงถึงขั้นตรวจรับฉบับสมบูรณ์ รอสัญญาข้อมูลจากคู่ทีมและวันกับเงื่อนไขตรวจรับจากผู้สอน
- [x] ทดสอบข้ามบทบาท ข้ามโครงงาน ข้ามภาคเรียน และ URL ไฟล์โดยตรงในเส้นทางที่เปิดใช้กับชุดข้อมูลทดสอบ
- [x] ทดสอบข้อมูลผิด ซ้ำ รุ่นใหม่ การรับรองรุ่น และการเปลี่ยนสถานะในเส้นทางที่เปิดใช้กับชุดข้อมูลทดสอบ
- [ ] ทดสอบรวมกับคู่ทีมจริง รวมคู่ระบบล่ม timeout และส่งซ้ำ
- [ ] ผ่าน NFR ทั้ง 7 ข้อตามเกณฑ์ด้านล่าง
- [x] ติดตั้ง ZIP ฉบับทดสอบใน Windows จากโฟลเดอร์และ PostgreSQL ใหม่ผ่าน `npm ci` ลง migrations 39 รายการ สร้างบัญชีสมมติ และเปิดเว็บจาก build โดยใช้ค่าตั้งใน `.env` ตรวจ Chrome เข้าสู่ระบบ 4 บทบาทและทดสอบรายงานถึงผู้ดูแลรายวิชา [คู่มือติดตั้งและจุดตรวจ](../install-p32.md)
- [x] ทดลองสำรองและกู้คืนข้อมูลสมมติบน PostgreSQL 18.6 ฐานแยก ตรวจจำนวนแถว 176 แถวใน 42 ตาราง และเทียบขนาดกับ SHA-256 ของข้อมูลไบนารี 66 ค่า รวมการตรวจสิทธิ์และ checksum ของ PDF ฉบับรับรองหลังคืนฐาน
- [x] ภาพสรุปการเริ่มใช้งานขึ้นในหน้าแรกครั้งแรกของแต่ละบัญชี คู่มือแบบภาพประกอบและขั้นตอนตามสิทธิ์เปิดได้จากเมนูหลัก [วิธีลองและผลตรวจ](../phase-10-verification.md#ตรวจคู่มือในเว็บ)
- [ ] จัดคู่มือฉบับเต็มและรายงานโครงงาน ทวน [RTM](../requirements-traceability.md) และอัปเดตหลักฐานหลังตรวจรับกับระบบที่เชื่อมจริง
- [x] บทสาธิตเส้นทางรายงานตั้งแต่ส่งรุ่น 1 ส่งกลับแก้ไข ส่งรุ่น 2 รับรอง PDF จนผู้ดูแลตรวจแล้ว พร้อม PDF สมมติและผลซ้อม Chrome [บทสาธิต](../demo-p32.md)
- [ ] ต่อยอดบทสาธิตให้ครอบคลุมการนำเข้า คำขอสอบ และตรวจเล่มตามกรณีที่จะนำเสนอ
- [x] จัด ZIP ฉบับทดสอบ 422 ไฟล์ รวมโค้ด lockfile migrations seed แบบฟอร์ม Word และ `.env.example` ที่เว้นค่ากุญแจและรหัสผ่าน
- [ ] จัดชุดส่งมอบฉบับสุดท้ายหลังยืนยันผลทดสอบข้ามระบบและผ่านเกณฑ์ตรวจรับ รวมโค้ด คู่มือ รายงานโครงงาน RTM และหลักฐานจากระบบที่เชื่อมจริง

## เกณฑ์คุณภาพจากเอกสาร — ยังไม่ยืนยันว่าผ่านทั้งข้อ

- [ ] NFR01 สิทธิ์และความเป็นส่วนตัว: อนุญาต/ปฏิเสธตามบทบาทและโครงงาน ครบทั้งดาวน์โหลด ส่งออก Portfolio และ URL ตรง
- [ ] NFR02 ความถูกต้องและประวัติ: ข้อมูลซ้ำไม่สร้างรายการใหม่ ข้อมูลผิดไม่ถูกยืนยัน และผลตรวจ/อนุมัติผูกกับรายการ/รุ่น ผู้ทำ และเวลา
- [ ] NFR03 การตอบสนอง: หน้ารายการหลัก p95 ไม่เกิน 3 วินาที ที่ข้อมูล 1,000 รายการและผู้ใช้พร้อมกัน 5 คน; แยกเวลาอัปโหลด วัดอย่างน้อย 30 คำขอหลัง warm-up และบันทึกสภาพแวดล้อม
- [ ] NFR04 การใช้งาน: ผู้ใช้ตัวแทนอย่างน้อย 3 คน คนละ 3 งาน; ชุดพื้นฐานสำเร็จอย่างน้อย 8/9 งานโดยผู้พัฒนาไม่ช่วย และใช้ได้ที่ความกว้าง 390/1366 px
- [x] NFR05 ติดตั้งจาก ZIP และกู้ฐานข้อมูลกับไฟล์ในสภาพแวดล้อมพัฒนา Windows ได้ตามชุดทดสอบ จำนวนข้อมูลและ checksum ตรงกับก่อนสำรอง [ผลและขอบเขตการตรวจ](../phase-10-verification.md)
- [ ] NFR06 การเชื่อมต่อ: API/ไฟล์ให้ข้อมูลธุรกิจตรงกัน งานภายในเดินต่อได้เมื่อคู่ระบบปิด และส่งซ้ำไม่สร้างข้อมูลซ้ำ; ทดสอบสิทธิ์ ข้อมูลผิด ขัดแย้ง และ timeout
- [ ] NFR07 บำรุงรักษา: JS/JSX, แยก controller/service/repository ใน API ธุรกิจ มีคู่มือ lockfile/env.example ไม่มีกุญแจใน Frontend และติดตั้งจากชุดส่งมอบได้โดยไม่แก้ source

ผล hash test และ audit ที่มีอยู่เป็นหลักฐานเฉพาะส่วน ไม่ใช้ปิด NFR01 หรือประกาศว่าปลอดภัยทั้งระบบ

## หลักฐานและ checkpoint ที่ยืนยันแล้ว

ผลอ้างอิงจากคำสั่งและ output ที่ผู้พัฒนาส่งในบทเรียน พร้อมการอ่านไฟล์จริงของผู้ช่วย

| หลักฐาน | สิ่งที่ยืนยัน | ขอบเขต/หมายเหตุ |
|---|---|---|
| Frontend lint/build | 0 warnings/0 errors และ build สำเร็จบน Node 22.23.4 | ไม่ใช่ผล usability/performance หรือสิทธิ์ API |
| db:check | เชื่อม p32_dev ได้ด้วย p32_app และ p32_migrator | บัญชีฐานข้อมูลแยกจากบัญชีผู้ใช้เว็บ |
| migrations และสิทธิ์ | schema/users/roles สร้างสำเร็จ พร้อมผลตรวจ ACL และ constraints ตามบทเรียน | ดู migrations.md |
| node --env-file=.env scripts/check-auth-http.js | ผู้พัฒนารัน 3 พ.ย. 2569: Auth HTTP/database checks passed (/me, /csrf and /logout); test data rolled back. / exit 0 | createApp/Origin/session/CSRF/controller/SQL จริง local p32_app/p32_dev; สอง sessions, denied requests snapshot ไม่เปลี่ยน/ไม่มี Set-Cookie, logout 204/เพิกถอนเฉพาะปัจจุบัน/JWT เดิมใช้ API ไม่ได้ อีก session ยังใช้ได้, rollback/cleanup; ไม่ใช่ HTTP login/browser/TLS/benchmark |
| curl POST /api/v1/auth/me บน server จริง | ผู้พัฒนารัน 3 พ.ย. 2569: missing Origin 403, foreign Origin 403, configured Origin 404 | ORIGIN_NOT_ALLOWED/NOT_FOUND, no-store และ request_id ตรง X-Request-Id; 404 เพราะยังไม่มี POST route นี้ เป็นการตรวจ Origin ผ่านแอปจริง ไม่ใช่ login หรือ CSRF token enforcement |
| npm.cmd test | ผู้พัฒนารัน 3 พ.ย. 2569 ผ่าน 228 ไม่ผ่าน 0 duration 7620.0705 ms/exit 0 | 26 test files รวม full-app login 8/repository 4 ใหม่ ใช้ Argon2/JWT/middleware จริง แต่ส่วนฐานข้อมูลใน fixtures จำลอง; สคริปต์ PostgreSQL รันแยก ไม่ใช่ browser/TLS หรือ benchmark |
| Frontend authApi tests/lint/build | ผู้พัฒนาส่ง 7 tests ผ่าน/0 ไม่ผ่าน duration 141.4095 ms, lint 0 warnings/errors และ build 20 modules/859 ms | ทดสอบ getCurrentUser ด้วย fetch จำลอง ไม่เปิด Backend; ยังไม่ใช่ SessionStatus/login UI หรือ browser flow |
| express-rate-limit dependency | ผู้พัฒนาส่ง install/list 8.7.3/audit รวม 0 vulnerabilities และ suite 168 ผ่าน 3 พ.ย. 2569 | ผู้ช่วยตรวจ direct pin และ package-lock รุ่นตรงกัน; ตัวอย่าง rate limiter 12 tests ผ่านแยก ยังไม่ใช่ rate limit ที่ประกอบใน app หรือการรับรอง production |
| Auth middleware HTTP tests | tests ใหม่ 8 ผ่าน: คำขอผ่านไป handler ครั้งเดียว/คืนข้อมูลที่กำหนด, 401 กรณีไม่พบหรือ cookie/JWT/session ไม่ผ่าน, request ID ใหม่จาก server, forwarding errors, ล้าง auth context และ dependency guards | ผลผู้พัฒนาส่งผ่านไฟล์แนบ 2 พ.ย. 2569 ผู้ช่วยทวนชื่อ tests และ error handler fixture จาก source; JWT จริงกับ Repository จำลอง ยังไม่ใช่ error handler จริง/route composition หรือ HTTP กับ PostgreSQL |
| Cookie reader tests | tests ใหม่ 7 ผ่าน: ชื่อ cookie ตาม config, decode, header ผิด/ไม่พบ, ชื่อซ้ำ, token ผิด, token/header byte boundaries และรับ cookie กลับผ่าน Express | ผลผู้พัฒนาส่งผ่านไฟล์แนบ 2 พ.ย. 2569 ผู้ช่วยทวนชื่อ tests จากไฟล์จริง; ใช้ token สมมติ ไม่ใช่ auth middleware/ฐานจริงหรือ browser storage |
| Cookie parser dependency | cookie 2.0.1 ติดตั้งแบบ save-exact/ignore-scripts, list พบ direct dependency, import parseCookie ตรวจข้อมูลสมมติได้ true; audit รวมรายงาน 0 และ suite 70 ผ่าน | ผลผู้พัฒนาส่งผ่านไฟล์แนบ 2 พ.ย. 2569 ผู้ช่วยอ่าน package.json/source parser จริง; ยังไม่ยืนยัน reader/auth middleware |
| Cookie helper tests | tests ใหม่ 6 ผ่าน: set/clear headers dev/HTTPS policy โดยตรวจชื่อ/path/expiry/HttpOnly/SameSite/Secure/no Domain/no Max-Age ผ่าน Express จริง; ปฏิเสธ config/token/expiry/response ผิด และแยกข้อมูลจาก mutation | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน tests จริง; ใช้กุญแจ/token สมมติ พอร์ตชั่วคราวและปิด server หลัง tests ไม่ใช่ browser storage หรือ HTTPS deployment |
| Auth config tests | tests ใหม่ 10 ผ่าน: config ปกติ/input ไม่เปลี่ยน, dev/test HTTP loopback, production/nonproduction HTTPS และ cookie policy, environment/key/key ซ้ำ/origin ผิด, remote HTTP และ production HTTP ถูกปฏิเสธ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน tests จริง; กุญแจสมมติ ไม่อ่าน .env และไม่ใช่ Set-Cookie header/browser test |
| Auth settings เฉพาะเครื่อง | คำสั่งสร้างได้ Development auth settings added without displaying secrets; readAuthConfig ผ่านและแสดงเฉพาะ development, localhost:5173 และ dev cookie policy; env.example มีสองชื่อ key โดย HasValue=false | ผลผู้พัฒนาส่งและผู้ช่วยตรวจเฉพาะ example flags 2 พ.ย. 2569; ไม่บันทึก key จริงในเอกสารและยังไม่ยืนยัน startup/HTTP cookie |
| Auth config ใน startup | syntax server.js ผ่าน/exit 0; จำลอง JWT/CSRF key ซ้ำ -> ข้อความ different/exit 1, จำลอง production HTTP -> ข้อความ local development or tests/exit 1; npm run dev แสดง API running 127.0.0.1:3001 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน server.js จริง; เปลี่ยนเฉพาะ process ทดสอบ ไม่แก้ .env และยังไม่ใช่ HTTP login/cookie test |
| Session Auth Service tests | tests ใหม่ 8 ผ่าน: คืนข้อมูลตามที่กำหนด/lookup, JWT ผิดและหมดอายุไม่ query, ไม่พบ session, id/owner/expiry ไม่ตรง, repository/JWT errors และ dependency guards | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน source/tests จริง; ใช้ JWT จริงและ Repository จำลอง ไม่ยืนยันการเพิกถอน/ระงับบัญชีร่วมกับ JWT บน PostgreSQL จนกว่าจะตรวจฐานจริง |
| JWT/session กับ PostgreSQL จริง | check-session-auth.js syntax ไม่มีข้อผิดพลาด, checks passed/exit 0: token ปกติได้ DTO; JWT ผิด/เจ้าของผิด/expiry ไม่ตรง/บัญชีปิด/JWT หมดอายุ/เพิกถอนคืน null; หลัง rollback session UUID เหลือ 0 และ selected fields ของบัญชีตรงก่อนทดสอบ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน script จริง; แยกกุญแจสุ่มชั่วคราว JWT/CSRF, client เดียวตลอด transaction, ไม่แสดง token/key และยังไม่ใช่ cookie/HTTP login/logout หรือการทดสอบโหลด |
| JWT helper tests | 12 tests ผ่าน: claims และข้อมูลคืนกลับ, canonical UUID, ก่อน/ตรง/หลังหมดอายุ, token ถูกแก้/key ผิด, issuer/audience/typ/alg ผิด, claims หาย/ผิด, token malformed/unsigned/oversized, signing inputs และ clock/configuration failure | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน jwt.js/jwt.test.js จริง; ใช้ jose จริงแต่กุญแจและเวลาสมมติ ไม่เชื่อมฐานข้อมูลหรือ HTTP |
| Session Service dependency guards | ก่อนแก้ focused tests: Repository guard ได้ Missing expected exception/1 fail ส่วน CSRF guard 1 pass; หลังแก้ service และ test ผ่าน syntax และ suite รวม 34 pass/0 fail/exit 0 | ผู้ช่วยแก้ service/test ตามคำขอ 2 พ.ย. 2569; ปฏิเสธ dependency ที่ขาดหรือ method ผิดชนิดก่อนเริ่มรับงาน ไม่เรียกฐานข้อมูลและไม่ commit |
| แก้ session.service.test.js | ก่อนแก้ node --check ได้ Unexpected end of input/exit 1; หลังแก้ fixture เดียว วงเล็บครบ tests อยู่นอก fixture และเชื่อม findActiveSession แล้ว syntax/suite ผ่าน รวม getCsrfToken ใหม่ 4 tests | ผู้ช่วยแก้ไฟล์ test โดยตรงตามคำขอและรันตรวจ 2 พ.ย. 2569; ไม่แก้ service ไม่เรียกฐานข้อมูล ไม่ commit |
| startSession unit tests | syntax ของไฟล์ test ไม่มีข้อผิดพลาด และ tests ใหม่ 5 ผ่าน: อายุ/digest/ข้อมูลคืนกลับ, session ใหม่, userId ผิด, clock ผิด และ repository failure | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน tests จริง; CSRF helper จริงแต่ Repository จำลอง ยังไม่ใช่ JWT/HTTP หรือผลฐานจริงของ service |
| startSession กับฐานจริง | check-session-service.js ได้ checks passed และ exit 0: ยืนยัน local p32_app/p32_dev/non-superuser, สร้างสอง session ตรวจอายุระดับวินาที/digest/ข้อมูลคืนกลับ/token ข้าม session และ rollback แล้ว UUID ทดสอบเหลือ 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่านสคริปต์จริง; ใช้กุญแจสุ่มชั่วคราว ไม่ใช่ JWT/cookie/HTTP login หรือการทดสอบประสิทธิภาพ |
| getCsrfToken กับฐานจริง | หลังย้าย tests จาก catch เข้า inner try ก่อน ROLLBACK ผู้พัฒนารัน script ได้ checks passed/exit 0; ตรวจ token เดิมเมื่อขอซ้ำ, กุญแจใหม่ไม่ตรง, เพิกถอนแล้วคืน null และ session ที่สองไม่ถูกกระทบ พร้อม UUID cleanup | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยตรวจตำแหน่ง source ยืนยัน; ผล pass ก่อนแก้ตำแหน่งไม่ถูกนำมาใช้ยืนยันกรณีใหม่ ไม่ใช่ JWT/cookie/HTTP CSRF protection |
| CSRF helper | syntax ไม่มีข้อผิดพลาด; 6 tests ผ่าน: ค่า token/digest ที่คาดไว้, UUID ตัวพิมพ์ใหญ่/เล็ก, เปลี่ยน session/user/key, ตรวจ token/context/key/digest ร่วมกัน และปฏิเสธข้อมูลผิดรูปแบบ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่าน source/tests จริง; ใช้กุญแจสมมติ ไม่ได้ทดสอบ Origin/header/cookie หรือการป้องกัน CSRF ผ่าน HTTP |
| npm.cmd audit --omit=dev | ล่าสุดผู้ช่วยรัน 2 พ.ย. 2569 รายงาน 0 vulnerabilities/exit 0 หลังติดตั้ง jose | เฉพาะ runtime ตาม advisory ขณะตรวจ; audit รวม dev ยังพบ moderate 3 แพ็กเกจ จึงไม่ใช่ผลรับรองความปลอดภัยทั้งระบบ |
| Audit รวม dev หลังติดตั้ง jose | ผู้ช่วยรัน audit --json ได้ moderate 3: glob@13.0.6/minimatch@10.2.6 และ node-pg-migrate@9.0.0 ที่รับผลต่อ; ไม่มีรายการ jose ในรายงาน | 2 พ.ย. 2569: GHSA-3g3m-2fjr-6pw4 และ GHSA-g3hv-75wg-m249; ข้อเสนอ audit อัตโนมัติเป็น downgrade node-pg-migrate 7.6.1 จึงยังไม่ใช้ fix --force |
| ทดลอง dependency override แยก | node-pg-migrate 9.0.0 + scoped glob 14.0.3 -> minimatch 11.0.4; install audit 0/exit 0 และตรวจ import/file discovery/glob options/ลำดับไฟล์/สร้าง migration template ผ่าน | ทดลองใน D:/Class/Project/p32-start-audit/dependency-compat-20261102 เท่านั้น ไม่เชื่อมฐานข้อมูล ไม่แก้โปรเจคจริง และยังไม่ยืนยัน migration runner กับ PostgreSQL หลัง override |
| Override ในโปรเจคจริง | ผู้พัฒนาส่ง npm list: node-pg-migrate 9.0.0 overridden -> glob 14.0.3 overridden -> minimatch 11.0.4; npm audit รายงาน 0 vulnerabilities และ tests 34 ผ่าน | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 ผู้ช่วยอ่าน package.json ยืนยัน; ปิดรายการ audit เดิมที่พบ moderate 3 ตามฐาน advisory ขณะตรวจ แต่ยังรอ migration กับ PostgreSQL หลังเปลี่ยน dependency |
| Migration หลัง override | preflight passed/exit 0 และ up ได้ No migrations to run/Applied 0 migration(s)/exit 0; nonsuperuser p32_migrator บน p32_dev | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ยืนยัน import/runner/ค้นไฟล์เดิม/อ่านประวัติและรันซ้ำ ไม่ใช่การพิสูจน์ apply migration ใหม่หรือ down migration หลัง override |
| db:seed:check | ปกติ exit 0; wrong role/disabled/production exit 1 | ตรวจโหมด check; ยังไม่ได้พิสูจน์โหมดเขียน |
| ข้อมูล seed | แสดงสองบัญชีและ role ตามข้อมูลสมมติ | ผล INSERT จริงยืนยันแยกในแถวสร้างบัญชีสำเร็จ |
| seed-development-users.js | ผู้พัฒนารัน node --check ไม่มีข้อความผิดพลาด และผู้ช่วยอ่านโค้ดจริงแล้ว | มีผล rollback กรณีบทบาทผิด สร้างสำเร็จ รันซ้ำ ข้อมูลขัดแย้ง และ lock contention ตามกรณีที่ระบุ |
| คำสั่งหลักหลังเชื่อม seed | ผู้พัฒนารัน node --check ผ่าน; ผู้ช่วยทวน guard/check return; npm db:seed:check ได้ข้อความ preflight และ exit 0, npm db:seed ได้ unchanged ทั้งคู่/completed/exit 0 | ผล npm ล่าสุดผู้พัฒนาส่ง 2 พ.ย. 2569; คำสั่งตรงกับ package.json ที่อ่านตรวจ |
| Guard โหมด seed | p32_app/ปิด seed/จำลอง production: ข้อความปฏิเสธตรงเงื่อนไขและ exit 1 ทั้งสามกรณี | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ยังไม่ใช่ผล rollback ระหว่างเขียน |
| ฐานก่อนทดสอบ rollback | p32_migrator บน p32_dev: users = 0, user_roles = 0 | ผล SELECT ที่ผู้พัฒนาส่ง 2 พ.ย. 2569 |
| Rollback ระหว่าง seed | บทบาทบัญชีที่สองผิดเกิด Development seed failed: 23503; หลังทดสอบ users = 0, user_roles = 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ยังไม่เห็น exit code และไม่ครอบคลุมความล้มเหลวทุกชนิด |
| สร้างบัญชี seed สำเร็จ | p32_migrator/p32_dev/nonsuperuser; admin_demo และ student_demo เป็น created, completed, exit 0; SELECT ยืนยัน active และเวลายืนยันจำลองเป็น t บทบาท system_admin/student และ assigned_by เป็น admin_demo ทั้งคู่ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; เป็นบัญชีพัฒนา ไม่ใช่ email verification จริง |
| รัน seed ซ้ำ | unchanged ทั้งสองบัญชี, completed, exit 0; users_unchanged = t และ roles_unchanged = t จากการเทียบทุกคอลัมน์กับสำเนาชั่วคราวก่อนรัน | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ไม่แสดงรหัสผ่านหรือ hash และยังไม่ใช่ผลทดสอบ concurrent seed |
| ข้อมูล seed ขัดแย้ง | รหัสผ่าน/ชื่อบัญชี/บทบาทถูกเปลี่ยนเฉพาะโปรเซสทดสอบ; ได้ DEV_SEED_PASSWORD_CONFLICT/DEV_SEED_ACCOUNT_CONFLICT/DEV_SEED_ROLE_CONFLICT และ exit 1 ครบ; ข้อมูลทุกคอลัมน์ users/user_roles ยังตรงกับสำเนาก่อนทดสอบ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ครอบคลุมสามกรณีที่ทดสอบ ไม่ใช่ทุกความขัดแย้งที่เป็นไปได้ |
| Seed advisory lock | อีก connection ได้ lock_acquired = t; seed ได้ DEV_SEED_BUSY/exit 1; หลัง ROLLBACK seed ได้ unchanged ทั้งคู่/completed/exit 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ทดสอบการแย่งล็อกด้วย connection แยก ไม่ใช่ seed สองโปรเซสแข่งสร้างข้อมูลใหม่ |
| Auth repository | ผู้พัฒนารัน assertion ตรวจ current_user = p32_app, พบ student_demo, ไม่พบชื่อสมมติและข้อความคล้าย SQL injection; checks passed/exit 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่านโค้ดจริง; ไม่แสดง hash ไม่เปลี่ยนข้อมูล ไม่ใช่การทดสอบ login หรือ SQL injection ทุกกรณี |
| Login validation | หลังแก้ import/const ประกาศซ้ำแล้ว tests ใหม่ 6 และ password tests เดิม 4 ผ่านทั้งหมด; ผู้ช่วยอ่านไฟล์ยืนยันใช้ค่าร่วม | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ยังไม่มี HTTP endpoint |
| Auth service unit tests | ผ่าน 7: คืนข้อมูลที่กำหนด/รหัสผ่านผิด/ช่องว่าง/ไม่พบแม้ตรง dummy password/บัญชี inactive/ยังไม่ยืนยันอีเมล/repository error; รวมทั้งหมด 17 ผ่าน | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่าน source/tests จริง; Argon2 จริงแต่ repository จำลอง ไม่ใช่ผลฐานจริงหรือการรับรองเวลาตอบสนองเท่ากัน |
| Credentials กับฐานจริง | CLI ตรวจ development/p32_app/p32_dev, parse ชื่อ Student_Demo ที่มีช่องว่าง, ตรวจรหัสผ่าน seed สำเร็จ คืนเฉพาะ displayName/userId/username, รหัสผ่านผิดและไม่พบบัญชีคืน null; checks passed/exit 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; อ่านอย่างเดียว ไม่แสดงรหัสผ่าน/hash ไม่ใช่ HTTP login/session และไม่ได้ทดสอบการเปลี่ยนสถานะบัญชีบนฐานจริง |
| Session migration และ ACL | Applied 1/exit 0; p32_app: SELECT/INSERT/UPDATE_REVOKED_AT = t, UPDATE_ALL/UPDATE_EXPIRES_AT/UPDATE_USER_ID/UPDATE_CSRF_HASH/DELETE/TRUNCATE = f | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; เป็นผล apply และตรวจ metadata สิทธิ์; การสร้าง/เพิกถอนจริงมีหลักฐานแยกด้านล่าง ส่วน negative SQL tests ยังรอ |
| สร้าง/เพิกถอน session ผ่าน SQL | INSERT 1 ได้ not_revoked/not_expired = t; UPDATE revoked_at ได้ 1/revoked = t; กรอง revoked_at IS NULL และ expires_at > now() ได้ 0; ROLLBACK แล้ว UUID ทดสอบเหลือ 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ใช้ session/digest สมมติ ไม่ใช่ JWT/session middleware หรือ HTTP logout |
| Session negative SQL: สิทธิ์/เวลาหมดอายุ | current_user = p32_app; UPDATE expires_at ได้ permission denied; INSERT expires_at = created_at ได้ auth_sessions_expiration_valid; ROLLBACK TO SAVEPOINT และ ROLLBACK สำเร็จ UUID ทดสอบเหลือ 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ยังไม่ใช่ผลทดสอบ FK/CSRF digest/infinity/revoked_at ที่ผิด |
| Session negative SQL: constraints เพิ่มเติม | p32_app/p32_dev; hash ผิด → auth_sessions_csrf_hash_format, user_id ไม่มี → auth_sessions_user_fk, expires_at infinity → auth_sessions_expiration_valid, revoked_at ก่อนสร้าง → auth_sessions_revocation_valid; savepoint/rollback สำเร็จ จำนวนแถวก่อน/หลัง 0 ทั้งคู่ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; ตรวจตามสี่กรณีที่ระบุ ไม่ใช่ HTTP session middleware, CSRF verification หรือ down migration |
| createSession repository | CLI ด้วย local p32_app/p32_dev สร้าง session ผ่าน createSession ตรวจ UUID/เจ้าของ/revoked_at/เวลา และไม่คืน csrf_token_hash; ROLLBACK แล้ว UUID ทดสอบเหลือ 0; checks passed/exit 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่าน source จริง; ใช้ digest สมมติ ไม่ใช่ HTTP login/session service |
| findActiveSession และสคริปต์ฐานจริง | node --check ทั้งสองไฟล์ผ่าน; check-session-repository.js ได้ checks passed/exit 0: ปกติพบ, admin หา session นักศึกษาไม่ได้, UUID ไม่พบ/หมดอายุ/ปิดบัญชี/เพิกถอนคืน null; rollback แล้ว UUID ทดสอบสองรายการเหลือ 0 และข้อมูลบัญชีที่เปรียบเทียบตรงเดิม | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่าน source/script จริง; ตอนนี้เพิกถอนใน setup ด้วย SQL ตรง ยังรอ revokeSession และไม่ใช่ HTTP/JWT/CSRF verification |
| revokeSession และสคริปต์ฐานจริง | source ใช้ UPDATE ผูก session_id/user_id และ revoked_at IS NULL; สคริปต์ทดสอบผิดเจ้าของ/ไม่พบได้ false, ครั้งแรก true, ซ้ำ false โดย revoked_at::text ตรงเดิม, session หมดอายุเพิกถอนได้; syntax และ checks passed/exit 0 พร้อม cleanup | ผลผู้พัฒนาส่ง 2 พ.ย. 2569 และผู้ช่วยอ่าน source/script จริง; เป็นการเรียก repository ภายใน ไม่ใช่การยืนยัน JWT/HTTP logout หรือการทดสอบพร้อมกันหลายคำขอ |
| Scripts ก่อน checkpoint repository | อ่าน package.json ยืนยันคืน db:seed:check พร้อมเก็บ db:seed/db:check:sessions; ผู้พัฒนาส่งผล repository checks ผ่าน/exit 0 และ npm db:seed:check ผ่านด้วย p32_migrator/p32_dev/nonsuperuser/exit 0 | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; unit tests ล่าสุด 17 ผ่านตามหลักฐานแยก ยังรอตรวจ staged/commit |
| Seed หลังเพิ่มเพดานรหัสผ่าน | db:seed:check ผ่าน/exit 0; db:seed unchanged ทั้งคู่/exit 0; จำลอง admin และ student ยาว 1025 code points ถูกปฏิเสธด้วยข้อความช่วง 15–1024 และ exit 1 ทั้งคู่ | ผลผู้พัฒนาส่ง 2 พ.ย. 2569; source และคู่มืออ่านตรวจแล้ว; ไม่จำเป็นต้องรันซ้ำเมื่อแก้เฉพาะประกาศใน validation |

| Commit ที่ผู้พัฒนายืนยัน | เนื้อหา |
|---|---|
| fbdec1a | โครง Frontend และ Backend |
| ee6e534 | การเชื่อม PostgreSQL และร่าง IF02 |
| 1f4c011 | ตัวรัน migrations พร้อม guard |
| 75b50e6 | ตารางบัญชีและนโยบาย auth |
| f0e1eef | ตารางบทบาทและการมอบหมาย |
| 31e203d | Argon2id และชุดทดสอบรหัสผ่าน |
| 550af5b | development seed preflight พร้อม guard |
| ebc4a7c | transactional development user seed พร้อมคู่มือและเช็กลิสต์; ผู้พัฒนายืนยัน working tree clean |
| 52276bd | credential validation/repository/service และ tests พร้อมเพดานรหัสผ่านร่วม seed/เอกสาร; ผู้พัฒนายืนยัน working tree clean |
| eda6f35 | ตาราง auth_sessions พร้อม ACL และหลักฐาน SQL tests/คู่มือ; ผู้พัฒนายืนยัน working tree clean ก่อนอัปเดตเช็กลิสต์จุดพัก |
| 7c8bafa | session repository สามฟังก์ชันและสคริปต์ฐานจริงพร้อม npm command/คู่มือ; ผู้พัฒนายืนยัน working tree clean |
| 90e1b8a | CSRF helper, Session Service, tests รวม 34 ผ่าน และสคริปต์ฐานจริงพร้อมคู่มือ; staged 8 ไฟล์/check ผ่าน ผู้พัฒนายืนยัน working tree clean |
| b6f49e5 | JWT helper/Session Auth Service และผล unit 54/ฐานจริง พร้อม jose/scoped glob override และคู่มือ; staged 11 ไฟล์/check ผ่าน ผู้พัฒนายืนยัน working tree clean |
| 62a86f0 | Role-change repository และสคริปต์ตรวจฐานจริงแบบ rollback; ผู้พัฒนายืนยัน working tree clean |
| 9a7e527 | Role-change validation/service/tests และ shared rollback checker พร้อมเอกสาร; ผู้พัฒนายืนยัน working tree clean |
| 3b733f2 | Secure role-change API/runtime/router/app wiring/shared parser/checkers และเอกสาร 20 ไฟล์; ผู้พัฒนายืนยัน working tree clean หลัง staged check ผ่าน |
| 22da0a2 | Protected role catalog UI/API client/types/tests และเอกสาร11ไฟล์; ผู้พัฒนายืนยัน working tree clean |

## เรื่องรอยืนยันก่อนใช้ข้อมูลจริง

- [x] ได้วันชี้แจงและกำหนดรายวิชา ENGSE212 เทอม 2/2569 จากอาจารย์ ลงปฏิทินฐานพัฒนาแล้ว [กำหนดการ](../api/engse212-2569-2.md)
- [ ] ยืนยันกำหนดรายกลุ่ม เวลาปิดรับ กติกาล่าช้า และวันส่งเล่มฉบับสมบูรณ์
- [ ] Contract คู่เชื่อม ชนิดรหัสบุคคล และวิธีจับคู่บัญชีกับบุคคลจากแหล่งที่เชื่อถือได้
- [ ] กระบวนการออกบัญชี ตรวจสถานะนักศึกษา และผู้มีอำนาจมอบหมายสิทธิ์ตามขอบเขต
- [ ] โดเมนอีเมลจริง นโยบายรหัสผ่าน กู้บัญชี และช่องทางส่งอีเมล/LINE
- [ ] นโยบายมหาวิทยาลัยเรื่องข้อมูลส่วนบุคคล การเก็บหลักฐาน และการเปิดชมผลงาน

เมื่อเริ่มรอบใหม่ ให้อ่านไฟล์นี้ โค้ดที่เกี่ยวข้อง และสถานะ Git จริง
เมื่อได้ผลตรวจใหม่ ให้ปรับงานถัดไป เช็กลิสต์ หลักฐาน และ checkpoint โดยไม่เปลี่ยนรายการที่ยังไม่ทดสอบให้เป็นผ่าน
