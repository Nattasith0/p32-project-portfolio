# TC-AUTH: Login เซสชัน และบทบาท

ข้อกำหนด: CFR-04.01–04.09, NFR-01 เกณฑ์ยอมรับ: AC-CFR-02 อ่านวิธีใช้ตารางที่ [README](README.md)

| รหัส | อ้างอิง | ระดับ | ความสำคัญ | วัตถุประสงค์ |
| --- | --- | --- | --- | --- |
| TC-AUTH-01 | CFR-04.01, AC-CFR-02 | I | H | เข้าสู่ระบบสำเร็จแล้วได้เซสชันที่ผูกกับบัญชีนั้น |
| TC-AUTH-02 | CFR-04.06 | I | H | บัญชี/รหัสผิด บัญชีปิด หรือยังไม่ยืนยัน ได้ข้อความเดียวกัน |
| TC-AUTH-03 | CFR-04.02, AC-CFR-02 | I | H | ออกจากระบบแล้วเซสชันเดิมใช้ไม่ได้ |
| TC-AUTH-04 | CFR-04.03 | I | H | ไม่มีเซสชันที่ใช้ได้ ถูกปฏิเสธ |
| TC-AUTH-05 | CFR-04.05 | I | H | เซสชันหมดอายุเมื่อครบ 30 นาที |
| TC-AUTH-06 | CFR-04.07 | I | H | จำกัดเข้าสู่ระบบ 5 ครั้งต่อนาทีต่อชื่อบัญชี |
| TC-AUTH-07 | CFR-04.04, NFR-01 | I | H | ถอนบทบาทแล้วมีผลคำขอถัดไป |
| TC-AUTH-08 | CFR-04.08 | I | M | ให้/ถอนบทบาทต้องมีเหตุผล 1–500 ตัวอักษร และบันทึกประวัติ |
| TC-AUTH-09 | CFR-04.09 | M | H | รหัสผ่านเก็บเป็น Argon2id เท่านั้น |
| TC-AUTH-10 | NFR-01 (ADR-03) | I | H | คำขอเปลี่ยนข้อมูลที่ไม่มี CSRF token หรือ Origin ผิด ถูกปฏิเสธ |
| TC-AUTH-11 | NFR-01 | I | H | ผู้ดูแลระบบและผู้มีหลายบทบาทไม่ได้สิทธิ์เกินที่กำหนด |

## รายละเอียด

**TC-AUTH-01 เข้าสู่ระบบสำเร็จ**
- เตรียม: บัญชีนักศึกษา ก1 ที่เปิดใช้งานและยืนยันแล้ว
- ขั้นตอน: ขอ login-csrf → ส่งชื่อบัญชีและรหัสถูกต้อง → เรียกข้อมูลผู้ใช้ปัจจุบัน
- ผลคาดหวัง: ได้คุกกี้เซสชัน HttpOnly ข้อมูลผู้ใช้เป็นของ ก1 เท่านั้น ไม่มีฟิลด์รหัสผ่านหรือแฮช
- อัตโนมัติ: `auth.login.integration.test.js` "AC-CFR-02 real app supports login, current user, session CSRF and logout together", `auth.service.test.js` "valid credentials return only safe user fields"

**TC-AUTH-02 ข้อความปฏิเสธเดียวกัน**
- ขั้นตอน: ส่ง 4 กรณี คือ รหัสผิด / ไม่มีชื่อบัญชีนี้ / บัญชีปิดใช้งานแต่รหัสถูก / ยังไม่ยืนยันอีเมลแต่รหัสถูก
- ผลคาดหวัง: ทั้ง 4 กรณีได้สถานะและข้อความเหมือนกันทุกตัวอักษร ไม่มีเซสชันถูกสร้าง ไม่บอกว่าผิดที่ข้อใด
- อัตโนมัติ: `auth.login.integration.test.js` "wrong, missing, inactive and unverified accounts get the same credential rejection", `auth.service.test.js` (กรณี wrong password / missing account / inactive / unverified)

**TC-AUTH-03 ออกจากระบบ**
- ขั้นตอน: login → เรียกรายการส่วนตัวได้ → logout → ใช้คุกกี้เดิมเรียกรายการอีกครั้ง
- ผลคาดหวัง: หลัง logout ถูกปฏิเสธ ไม่เผยข้อมูลส่วนตัว และการ login ใหม่ได้เซสชันใหม่โดยเซสชันอื่นของบัญชีเดียวกันยังใช้ได้
- อัตโนมัติ: `auth.login.integration.test.js` AC-CFR-02 และ "relogin creates a fresh session and logout keeps the other session usable"

**TC-AUTH-04 ไม่มีเซสชัน**
- ขั้นตอน: เรียก endpoint ที่ต้อง login โดย (ก) ไม่มีคุกกี้ (ข) คุกกี้รูปแบบผิดหรือซ้ำสองตัว (ค) JWT ปลอม
- ผลคาดหวัง: 401 ข้อความเดียวกันทุกกรณี ไม่ query ข้อมูลธุรกิจ
- อัตโนมัติ: `auth.middleware.test.js` "rejects a missing cookie…", "rejects malformed or duplicate cookies…", "uses the same rejection response for invalid JWTs and missing sessions"

**TC-AUTH-05 เซสชันหมดอายุ 30 นาที (ค่าขอบ)**
- ขั้นตอน: ใช้นาฬิกาจำลอง ตรวจที่ 29:59, 30:00 และ 30:01 นับจากเข้าสู่ระบบ
- ผลคาดหวัง: 29:59 ใช้ได้ ตั้งแต่ 30:00 ถูกปฏิเสธ
- อัตโนมัติ: ระดับ unit มี `jwt.test.js` "accepts before expiry and rejects at or after expiry" และ `session-auth.service.test.js` "rejects an expired JWT…" ระดับ HTTP ครบ 30 นาทีจริง **ยังไม่มี**

**TC-AUTH-06 จำกัดการเข้าสู่ระบบ (ค่าขอบ)**
- ขั้นตอน: ส่งคำขอ login ของชื่อบัญชีเดียวกัน 5 ครั้งใน 1 นาที แล้วครั้งที่ 6 แล้วรอครบหน้าต่างเวลา ลองใหม่
- ผลคาดหวัง: ครั้งที่ 1–5 ถูกประมวลผล (ผิดหรือถูกก็นับ) ครั้งที่ 6 ถูกปฏิเสธก่อนตรวจรหัสผ่าน หลังหน้าต่างเวลาครบใช้ได้อีก เปลี่ยน IP หรือรหัสผ่านไม่ล้างโควตาของบัญชี และบัญชีอื่นไม่ถูกกระทบ
- อัตโนมัติ: `login-account-rate-limit.middleware.test.js` "defaults to five validated requests per account per minute…", "changing source IP does not reset the account bucket", "allows the account again after its real MemoryStore window expires"
- หมายเหตุ: ตัวจำกัดอยู่ในหน่วยความจำของ API ตัวเดียว (SDD ตารางที่ 1) และผ่านหน้าเว็บทุกคนใช้โควตา IP ร่วมกัน ยังรอเจ้าของตัดสิน (PLAN-05–06)

**TC-AUTH-07 ถอนบทบาทมีผลทันที**
- ขั้นตอน: ที่ปรึกษา 1 เปิดรายการกลุ่ม ก ได้ → ผู้ดูแลระบบถอนบทบาท/ความรับผิดชอบนั้น → ที่ปรึกษา 1 ใช้เซสชันเดิมเรียกซ้ำ
- ผลคาดหวัง: คำขอถัดไปถูกปฏิเสธ (403) โดยไม่ต้อง login ใหม่
- อัตโนมัติ: `authorization.middleware.test.js` "rechecks roles for each request instead of caching an earlier allow decision" และชุด HTTP/PostgreSQL ใน `scoped-authorization/checks/` (กรณีถอนสิทธิ์) ต้องระบุชื่อกรณีที่ตรงเมื่อรันจริง

**TC-AUTH-08 ให้/ถอนบทบาทพร้อมเหตุผล (ค่าขอบ)**
- ข้อมูล: เหตุผลยาว 0, 1, 500 และ 501 ตัวอักษร
- ผลคาดหวัง: 0 และ 501 ถูกปฏิเสธ 1 และ 500 สำเร็จ ประวัติเก็บบัญชีเป้าหมาย ผู้ดำเนินการ เหตุผล และเวลา ผู้ที่ไม่ใช่ผู้ดูแลระบบทำไม่ได้
- อัตโนมัติ: มีชุด `roles.*.test.js` และ `user-roles.*.test.js` ต้องยืนยันว่ามีค่าขอบ 500/501 ครบหรือยัง

**TC-AUTH-09 แฮชรหัสผ่าน**
- ขั้นตอน: สร้างบัญชีทดสอบในฐานสาธิต แล้วอ่านคอลัมน์แฮช (อ่านเฉพาะรูปแบบนำหน้า ไม่พิมพ์ค่าเต็มลงรายงาน)
- ผลคาดหวัง: ขึ้นต้นด้วย `$argon2id$` ไม่มีรหัสผ่านตัวจริงในฐานหรือ log รหัสเดียวกันสองบัญชีได้แฮชต่างกัน
- อัตโนมัติ: unit `password.test.js` "the same password produces different usable hashes" การตรวจรูปแบบในฐานจริงเป็น M

**TC-AUTH-10 CSRF และ Origin**
- ขั้นตอน: ส่ง POST เปลี่ยนข้อมูลโดย (ก) ไม่มี X-CSRF-Token (ข) token ของเซสชันอื่น (ค) Origin ต่างจากที่อนุญาต
- ผลคาดหวัง: ทุกกรณีถูกปฏิเสธก่อนเปลี่ยนข้อมูล และ login ตรวจ Origin ก่อนอ่านรหัสผ่าน
- อัตโนมัติ: `csrf.test.js`, `csrf.middleware.test.js`, `login-csrf*.test.js`, `auth.login.integration.test.js` "real app checks Origin before login credentials or session creation"

**TC-AUTH-11 ไม่มีสิทธิ์เกิน**
- ขั้นตอน: ใช้ผู้ดูแลระบบเรียกเส้นทางเฉพาะบทบาทวิชาการ และบัญชีที่เป็นทั้งที่ปรึกษาและผู้ดูแลวิชา เรียกเส้นทางของระบบผู้ดูแล
- ผลคาดหวัง: ผู้ดูแลระบบไม่ได้สิทธิ์ข้ามไปงานวิชาการ บทบาทวิชาการหลายอย่างรวมกันไม่ได้สิทธิ์ผู้ดูแลระบบ
- อัตโนมัติ: `authorization.middleware.test.js` "does not give system administrators a bypass for an academic role", `authorization.multirole.test.js` (4 กรณี)
