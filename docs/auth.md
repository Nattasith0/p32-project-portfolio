# บัญชีผู้ใช้และสิทธิ์ของ P32

Frontend ย้ายเป็น Next.js + TypeScript วันที่ 4 พฤศจิกายน 2569 โดยยังเรียก /api ผ่าน origin เดิมและส่งต่อด้วย rewrites; Express ยังคงตรวจ cookie/session/Origin/CSRF/บทบาท ดู [รายละเอียดการย้าย](history/frontend-next-migration-20261104.md)

สถานะปัจจุบัน (ตรวจจาก source 3 ธันวาคม 2569): login, session และ logout ทำงานในโหมดพัฒนา Backend ตรวจบทบาทจากฐานทุกคำขอ และฟังก์ชัน SQL ของโมดูลรายงาน คำขอ สอบ เอกสารย้อนหลัง และ Portfolio ตรวจความเกี่ยวข้องกับโครงงานหรือรายวิชาอีกชั้น ดู [ตารางสิทธิ์](permission-matrix.md) และ [การตรวจสิทธิ์ตามขอบเขต](scoped-authorization.md) การมอบหมายสมาชิก ที่ปรึกษา และผู้ดูแลรายวิชาเข้าโครงงานยังไม่มีหน้าจอหรือ API สำหรับผู้ใช้ ปัจจุบันเตรียมด้วยสคริปต์ seed และนำเข้าข้อมูลพัฒนา การเชื่อม Login กลางและ IF01/IF02 ยังรอคู่ทีม สถานะรุ่นเก่าอยู่ใน [บันทึกพัฒนาบัญชีและ migration](history/auth-and-migration-notes-202611.md)

บันทึกการพัฒนาระบบเพิ่ม–ถอนบทบาททีละชั้นและผลตรวจรุ่น 3–4 พฤศจิกายน 2569 ย้ายไป [บันทึกพัฒนาบัญชีและ migration](history/auth-and-migration-notes-202611.md) สัญญา API ปัจจุบันอยู่ที่ [api/role-changes.md](api/role-changes.md)

## แนวทางที่ตกลงสำหรับ Login กลาง

ผู้พัฒนาเลือกให้ทำบัญชีภายในและระบบ P32 ให้ครบตามแผนก่อน พร้อมเตรียมขอบเขตการตรวจตัวตนและสิทธิ์สำหรับตัวเชื่อมกลาง เมื่อได้ contract และทดสอบเชื่อมจริงแล้วจึงปิด local login ที่ Backend ของการติดตั้งนั้น

โครงปัจจุบันแยก services/middleware และประกอบ dependency ที่ server แล้ว แต่ยังไม่มีตัวเชื่อม SSO หรือค่าตั้งสลับโหมด การรับข้อมูลจากคู่ระบบไม่ทำให้เข้าสู่ระบบหรือได้รับสิทธิ์โดยอัตโนมัติ

รายละเอียดและเกณฑ์รับงานอยู่ใน [แนวทางรองรับ Login กลาง](central-login-plan.md) โดยงานนี้ไม่แทรกก่อนงานหลักของ P32

## แหล่งข้อกำหนด

- ข้อเสนอฉบับลงนาม §4.1 หน้าเอกสาร 23–24: ผู้ใช้และบทบาท
- ข้อเสนอฉบับลงนาม §4.2: ฟังก์ชันสนับสนุนด้านบัญชีและสิทธิ์
- P32-NFR01: สิทธิ์และความเป็นส่วนตัว
- Master V1.1 §7, SEC01–SEC03: บัญชี JWT สิทธิ์ และ CSRF/Origin
- ข้อมูลกลาง MD06/MD08: แยกรหัสอ้างอิงบุคคลออกจากบัญชีผู้ใช้

## บทบาท

รหัสภาษาอังกฤษด้านล่างเป็นชื่อภายในที่เสนอสำหรับ P32
ยังไม่ใช่ค่า enum ที่ตกลงรับจาก IF01

| บทบาท | รหัสภายในที่เสนอ | ขอบเขตสำคัญ |
|---|---|---|
| นักศึกษาในโครงงาน | student | ส่งและดูงานของโครงงานที่ตนเกี่ยวข้อง จัดการผลงานของตนตามสิทธิ์ |
| อาจารย์ที่ปรึกษา | advisor | ตรวจรายงานและรับรองเอกสารเฉพาะโครงงานที่ได้รับมอบหมาย |
| ผู้ดูแลวิชา | course_manager | จัดการข้อมูลรายวิชา ตรวจงานและดำเนินการตามอำนาจและขอบเขตที่รับผิดชอบ |
| กรรมการสอบ | examiner | เปิดเอกสารเฉพาะโครงงานที่ได้รับแต่งตั้ง รุ่นนี้ยังไม่มีหน้ากรอกคะแนนรายกรรมการ |
| นักศึกษาผู้ชม Portfolio ภายใน | portfolio_viewer | ต้องยืนยันสถานะและมีสิทธิ์ ดูเฉพาะรายการและไฟล์ที่เจ้าของเปิดชม |
| ผู้ดูแลระบบ | system_admin | ดูแลบัญชี ค่าตั้ง และงานเทคนิคตามที่ได้รับมอบหมาย ไม่มีอำนาจอนุมัติทางวิชาการจากบทบาทนี้เพียงอย่างเดียว |

ผู้ได้รับมอบหมายให้บันทึกข้อมูลบางรายการได้รับเฉพาะสิทธิ์ที่มอบหมาย
ไม่ถือว่าได้รับสิทธิ์ทั้งหมดของผู้ดูแลวิชา

## อาจารย์ที่ได้รับหลายบทบาท

ตามข้อยืนยันของผู้พัฒนาวันที่ 3 พฤศจิกายน 2569 บัญชีอาจารย์คนเดียวอาจได้รับทั้ง advisor และ course_manager พร้อมกันได้ การมอบหมายเก็บเป็นสองรายการของ user_id เดียวกันใน p32.user_roles ซึ่ง primary key (user_id, role_code) รองรับอยู่แล้ว จึงไม่ต้องแก้ schema เพื่อรองรับการมีหลายบทบาท

- advisor เป็นหน้าที่ที่ปรึกษาของโครงงานที่ได้รับมอบหมาย
- course_manager เป็นหน้าที่ดูแลวิชาในขอบเขตที่ได้รับมอบหมาย
- อาจารย์อาจได้รับเพียง course_manager หากไม่ได้รับมอบหมายหน้าที่ที่ปรึกษา
- การได้รับบทบาทหนึ่งไม่ทำให้อีกบทบาทเพิ่มเอง และคู่บทบาทนี้ไม่ให้ system_admin โดยอัตโนมัติ
- ตรวจบทบาทที่ตรงกับการกระทำร่วมกับรายวิชา/โครงงาน ไม่เปลี่ยนทุก API ให้รับ advisor หรือ course_manager แทนกันทั้งหมด

ตารางและ service รองรับการมีหลายบทบาท การเพิ่ม–ถอนบทบาทมี [API และประวัติ](api/role-changes.md) ส่วนความเกี่ยวข้องกับรายวิชาและโครงงานตรวจในฟังก์ชัน SQL ของแต่ละโมดูล

## หลักการตรวจสิทธิ์

กติกาต่อไปนี้ใช้กับ routes ธุรกิจ โมดูลที่เปิดใช้ในโหมดพัฒนาตรวจบทบาทใน middleware และตรวจความเกี่ยวข้องรายโครงงานใน SQL ของโมดูลนั้น หลักฐานรายเส้นทางอยู่ใน [ตารางสิทธิ์](permission-matrix.md)

- คนเดียวมีหลายบทบาทได้
- บทบาทอย่างเดียวไม่ให้สิทธิ์เข้าถึงทุกโครงงาน
- Backend ตรวจบทบาท การกระทำ และความเกี่ยวข้องกับข้อมูลทุกคำขอ
- การซ่อนปุ่มใน React เป็นเพียงการแสดงผล ไม่ใช่การบังคับสิทธิ์
- ตรวจสิทธิ์ไฟล์ทุกครั้ง รวมการดาวน์โหลดด้วย URL โดยตรง
- การนำเข้ารายชื่อไม่สร้างบัญชีที่มีสิทธิ์โดยอัตโนมัติ
- student_ref, person_id และ user_id ไม่ถือว่าเป็นรหัสเดียวกันโดยอัตโนมัติ
- ไม่มีบทบาทผู้อนุญาตเผยแพร่แยกจากเจ้าของผลงาน
- Portfolio จำกัดผู้ชมภายในมหาวิทยาลัยตามฉบับผ่าน

## การอ่านบทบาทจากฐานข้อมูล

`createAuthorizationRepository(database).findRoleCodesByUserId(userId)` อ่านรหัสบทบาทจาก `p32.user_roles` ร่วมกับบัญชี active/verified ด้วย parameterized SQL และคืนรายการ `role_code` Query error ส่งต่อให้ผู้เรียก ไม่แปลงเป็นผลไม่มีสิทธิ์

`hasAnyRole` ตรวจ UUID และ `allowedRoles` ที่กำหนดใน Backend แล้วคืน boolean ไม่มีสิทธิ์พิเศษให้ `system_admin` ข้ามกฎบทบาทอื่น ผล `true` เป็นเงื่อนไขบทบาทเท่านั้น ความเกี่ยวข้องกับโครงงานตรวจต่อในโมดูล

`createRequireRoles` ใช้ `request.auth.userId` หลัง `requireSession` โดย `true` เท่านั้นจึงทำต่อ `false` ตอบ `403 FORBIDDEN` ไม่มีตัวตนตอบ `401 AUTH_REQUIRED` ผลผิดรูปแบบหรือ error ส่งต่อ error handler พร้อม no-store และ request ID

ผลตรวจรายขั้นของส่วนนี้ (3 พฤศจิกายน 2569) อยู่ใน [บันทึกพัฒนาบัญชีและ migration](history/auth-and-migration-notes-202611.md)

## แบบข้อมูลบัญชีขั้นแรก

ข้อมูลในตาราง p32.users:

- user_id: รหัสบัญชีภายในแบบ UUID
- username: ชื่อบัญชี ไม่ซ้ำ และเป็นตัวพิมพ์เล็ก
- email: อีเมล ไม่ว่าง ไม่มีช่องว่างหัวท้าย และไม่ซ้ำแบบตรงตัว
- email_verified_at: เวลายืนยันอีเมล; NULL หมายถึงยังไม่ยืนยัน
- display_name: ชื่อแสดงผล
- password_hash: สำหรับเก็บ hash ของรหัสผ่าน
- is_active: สถานะเปิดใช้บัญชี เริ่มต้นเป็น false
- created_at: เวลาสร้างบัญชี
- updated_at: เวลาแก้ไข ต้องกำหนดตอน UPDATE; ยังไม่มี trigger อัปเดตให้อัตโนมัติ

ฐานข้อมูลไม่อนุญาตให้ is_active เป็น true
ขณะที่ email_verified_at ยังเป็น NULL

การตรวจรูปแบบ โดเมน และกติกาเปรียบเทียบอีเมลใน Backend
ยังไม่ได้พัฒนา

## ข้อมูลบทบาทและการมอบหมาย

- p32.roles เก็บรายการบทบาทภายในทั้ง 6
- p32.user_roles เชื่อมบัญชีกับบทบาท
- PRIMARY KEY (user_id, role_code) ป้องกันบทบาทซ้ำต่อบัญชี
- assigned_by อ้างบัญชีผู้มอบหมาย และ assigned_at เก็บเวลามอบหมาย
- FOREIGN KEY บังคับให้บัญชี บทบาท และผู้มอบหมายมีอยู่จริง
- p32_app มีสิทธิ์ SELECT เท่านั้นบนสองตารางนี้

บทบาทระดับบัญชีต้องตรวจร่วมกับขอบเขตรายวิชาและความเกี่ยวข้อง
กับโครงงานก่อนอนุญาตให้เข้าถึงข้อมูล

assigned_by เป็นข้อมูลผู้มอบหมาย ไม่ได้พิสูจน์อำนาจของบุคคลนั้น
กระบวนการมอบหมายและเพิกถอนบทบาทผ่าน Backend ยังต้องพัฒนา

ผลทดสอบอยู่ใน [การจัดการ migrations](migrations.md)

## โมดูลรหัสผ่าน

ไฟล์: backend/src/security/password.js
ใช้ argon2 รุ่น 0.45.1

- hashPassword(password) สร้าง hash ด้วย Argon2id
- verifyPassword(passwordHash, password) ตรวจรหัสผ่านกับ hash เดิม
- ใช้ memoryCost 65536 KiB, timeCost 3 และ parallelism 1
- ไลบรารีสร้าง salt แบบสุ่มให้แต่ละครั้ง
- คงช่องว่างและตัวพิมพ์ของรหัสผ่านตามที่รับมา
- ปฏิเสธค่าว่างและข้อมูลผิดประเภทด้วย TypeError
- นโยบายความยาวรหัสผ่านจะกำหนดในขั้นตรวจข้อมูลสมัครบัญชี

ไฟล์ทดสอบ: backend/test/password.test.js
คำสั่ง: npm.cmd test จากโฟลเดอร์ backend

ผลวันที่ 1 พฤศจิกายน 2569: ผ่าน 4 รายการ ไม่ผ่าน 0 รายการ
ครอบคลุมรหัสถูก/ผิด การสุ่ม salt ช่องว่าง และข้อมูลไม่ถูกต้อง

## แนวทางเข้าสู่ระบบ

หลักที่ใช้กับบัญชีภายในแล้ว และแผนสำหรับคู่ระบบที่ยังไม่มี endpoint:

- ใช้บัญชีภายใน P32 และรหัสผ่านแยกจากอีเมลมหาวิทยาลัย
- สร้าง password_hash ด้วยไลบรารีจัดการรหัสผ่านที่ได้รับการดูแล
- ใช้ JWT ใน HttpOnly cookie ตาม Master
- ตรวจ CSRF และ Origin สำหรับคำขอเปลี่ยนข้อมูล
- รองรับการออกจากระบบและเพิกถอน session
- ไม่แชร์รหัสผ่าน JWT key หรือ session กับคู่ระบบ
- แยก API key คู่ระบบออกจากบัญชีผู้ใช้เว็บ

## นโยบายอีเมลระหว่างพัฒนาและใช้งานจริง

แนวทางที่ตกลงไว้และยังต้องพัฒนา:

- ใช้บัญชีและรหัสผ่านภายใน P32
- ระหว่างพัฒนา อนุญาตเฉพาะอีเมลทดสอบที่ระบุไว้
- ใช้ข้อมูลโครงงานสมมติสำหรับทดสอบ
- ก่อนใช้งานจริง จำกัดอีเมลตามรายการโดเมนมหาวิทยาลัย
- โดเมนเบื้องต้นคือ live.rmutl.ac.th และ rmutl.ac.th
  โดยต้องยืนยันความถูกต้องก่อนเปิดใช้งานจริง
- เก็บรายการอีเมลทดสอบและโดเมนที่อนุญาตในค่าตั้ง Backend
- ต้องยืนยันเจ้าของอีเมลก่อนเปิดใช้บัญชี
- อีเมลที่ยืนยันแล้วไม่ให้บทบาทหรือสิทธิ์โครงงานโดยอัตโนมัติ
- เชื่อมบัญชีกับข้อมูลบุคคลจากแหล่งที่ตรวจยืนยันแล้ว
  ไม่จับคู่จากชื่อหรือรหัสที่ผู้สมัครกรอกเพียงอย่างเดียว

ปัจจุบันยังไม่มีตัวตรวจนโยบายอีเมลและระบบส่งอีเมลยืนยัน

## ร่างขั้นตอนออกบัญชี P32

สถานะแผนปัจจุบัน พักร่างนี้ไว้ระหว่างรอข้อตกลง Login กลาง ใช้บัญชีทดสอบสำหรับพัฒนา หากต้องเปิดบัญชี P32 ให้ผู้ใช้จริงจึงนำขั้นตอนด้านล่างกลับมาพิจารณา

เสนอให้เริ่มด้วยบัญชีแบบเชิญ ผู้ได้รับอนุญาตใน P32 ส่งคำเชิญไปยังอีเมลที่ตรวจเทียบกับรายชื่อแล้ว เจ้าของอีเมลเปิดลิงก์และตั้งรหัสผ่าน P32 ของตนเอง บัญชีเริ่มใช้งานหลังใช้คำเชิญสำเร็จ ส่วนการให้บทบาทและการผูกขอบเขตใช้ขั้นตอนมอบหมายแยกกัน

| รหัส | เกณฑ์ทดสอบก่อนเปิดใช้ |
|---|---|
| ACCOUNT-01 | Backend ตรวจผู้มีอำนาจออกคำเชิญและอีเมลตามค่าตั้ง ในเครื่องพัฒนาใช้รายการอีเมลทดสอบ ส่วนโดเมนจริงรอการยืนยันก่อนเปิดใช้ |
| ACCOUNT-02 | คำเชิญผูกกับอีเมลที่ระบบอนุมัติ เก็บค่าแฮชของ token และตรวจอายุรวมถึงสถานะใช้แล้ว |
| ACCOUNT-03 | ใช้คำเชิญพร้อมกันได้ผลสำเร็จเพียงครั้งเดียว การบันทึกบัญชีและการใช้คำเชิญสำเร็จใน transaction เดียว |
| ACCOUNT-04 | เมื่อยืนยันสำเร็จ ให้บันทึกเวลายืนยันและเปิดบัญชี การยืนยันอีเมลเพียงอย่างเดียวให้สิทธิ์ได้แค่ล็อกอินใน P32 |
| ACCOUNT-05 | กู้บัญชีเป็นขั้นแยก ใช้ token สำหรับตั้งรหัสผ่านใหม่ครั้งเดียวและหมดอายุ รวมถึงเพิกถอนเซสชันเดิมเมื่อเปลี่ยนรหัสสำเร็จ |

ข้อเสนอรอยืนยันคือจะเปิดบัญชีผ่านคำเชิญ หรือให้เจ้าของอีเมลเริ่มสมัครเองจากหน้าเว็บแล้วตรวจสิทธิ์ภายหลัง ทั้งสองแบบใช้กติกายืนยันอีเมลและมอบหมายบทบาทแยกกัน

## เรื่องที่ยังต้องยืนยันก่อนใช้ข้อมูลจริง

- กระบวนการออกบัญชีและตรวจยืนยันตัวบุคคล
- การจับคู่บัญชีภายในกับรหัสบุคคลจาก IF01
- ผู้มีอำนาจมอบหมายและเพิกถอนสิทธิ์แต่ละขอบเขต
- วิธีตรวจสถานะนักศึกษาผู้ชม Portfolio
- นโยบายรหัสผ่าน การเก็บรักษาข้อมูล และการกู้บัญชี

เรื่องรอยืนยันเหล่านี้ไม่ขัดขวางการพัฒนาบัญชีทดสอบด้วยข้อมูลสมมติ

## ส่วนตรวจข้อมูลและ credentials

| ไฟล์ใน backend/src | หน้าที่ |
|---|---|
| modules/auth/auth.validation.js | ตรวจข้อมูลและปรับรูปแบบชื่อบัญชี |
| modules/auth/auth.repository.js | createAuthRepository รับ pool/client และค้นบัญชีด้วย parameterized query; คง named export เดิมสำหรับคำสั่งตรวจเก่า |
| modules/auth/auth.service.js | ตรวจรหัสผ่านและสถานะบัญชี |
| security/password-policy.js | เก็บเพดานความยาวรหัสผ่านร่วมกับ seed |

กติกาปัจจุบัน:

- รับเฉพาะ username และ password ที่เป็น string
- username ตัดช่องว่างหัวท้ายและเปลี่ยนเป็นตัวพิมพ์เล็ก
- username หลังปรับรูปแบบยาว 1–128 Unicode code points
- password คงตัวพิมพ์และช่องว่าง ยาว 1–1024 Unicode code points
- seed กำหนดรหัสผ่าน 15–1024 Unicode code points
- ขั้นเข้าสู่ระบบไม่ใช้เกณฑ์ความแข็งแรงของรหัสผ่านแทนการตรวจ hash

ลำดับการเรียก:

1. parseLoginInput ตรวจข้อมูล; คืนข้อมูลที่ตรวจแล้วหรือ null
2. authenticateCredentials รับเฉพาะข้อมูลที่ผ่าน validation แล้ว
3. Repository ค้นบัญชีผ่าน p32_app
4. Service ตรวจ Argon2 hash, is_active และ email_verified_at

Service คืนเฉพาะ userId, username และ displayName เมื่อผ่าน
กรณีไม่พบ รหัสผ่านผิด ปิดบัญชี หรือยังไม่ยืนยันอีเมล คืน null
ข้อผิดพลาดของ repository ส่งต่อให้ชั้นเรียกจัดการ ไม่ถือว่าเป็นผลสำเร็จ

เมื่อไม่พบบัญชี ใช้ dummy hash ตรวจรหัสผ่านด้วย
server สร้าง dummy Argon2 hash จากค่าสุ่มครั้งเดียวก่อน listen แล้วส่งให้ auth service
แนวทางนี้ยังไม่ได้พิสูจน์ว่าเวลาตอบสนองทุกกรณีเท่ากัน

auth service คืนเฉพาะผล credentials; login controller เรียกสร้าง session ต่อเมื่อผ่าน
การเข้าสู่ระบบไม่ได้มอบสิทธิ์เข้าถึงรายวิชาหรือโครงงานโดยอัตโนมัติ

## Session repository

ไฟล์: backend/src/modules/auth/session.repository.js

createSessionRepository รับ pool หรือ client ที่มี query เข้ามา
เพื่อรองรับการใช้ client เดียวกันตลอด transaction

| ฟังก์ชัน | หน้าที่ |
|---|---|
| createSession | สร้าง session และคืน metadata โดยไม่คืน CSRF digest |
| findActiveSession | ค้น session ที่ตรงเจ้าของ ยังไม่หมดอายุ ไม่ถูกเพิกถอน และบัญชี active/verified |
| revokeSession | เพิกถอนเฉพาะ session ที่ตรงเจ้าของและยังไม่ถูกเพิกถอน |

findActiveSession คืนแถวข้อมูลภายในหรือ null
ผลภายในมี csrf_token_hash สำหรับตรวจต่อ ห้ามส่ง object นี้ตรงออก API

revokeSession คืน true เมื่อเพิกถอนใหม่หนึ่งรายการ
คืน false เมื่อไม่พบ เจ้าของไม่ตรง หรือเพิกถอนไปแล้ว
การเรียกซ้ำไม่เปลี่ยนเวลาเพิกถอนเดิม
สามารถเพิกถอน session ที่หมดอายุแล้วได้

ชั้น API ใช้ userId จาก JWT ที่ตรวจแล้วและเทียบกับ active session
ห้ามใช้ userId ที่ผู้เรียกส่งมาเพื่อเลือกบัญชีในการตรวจตัวตน

### ตรวจร่วมกับฐานพัฒนา

ไฟล์: backend/scripts/check-session-repository.js

ต้องมีบัญชี seed student_demo และ admin_demo แล้ว
รันจากโฟลเดอร์ backend:

```powershell
npm.cmd run db:check:sessions
$LASTEXITCODE
```

สคริปต์อนุญาตเฉพาะ host ภายในเครื่อง
และตรวจการเชื่อมจริงว่าเป็น p32_app บน p32_dev

ตรวจ session ปกติ เจ้าของผิด ไม่พบ หมดอายุ บัญชีปิด
รวมถึงการเพิกถอนครั้งแรก ซ้ำ และรายการหมดอายุ

สร้าง session สมมติและเปลี่ยนสถานะบัญชีภายใน transaction
จากนั้น rollback และตรวจว่าไม่เหลือ session ทดสอบ
พร้อมเปรียบเทียบข้อมูลบัญชีที่อ่านไว้ก่อนและหลัง

สคริปต์ผ่านเมื่อเรียกโดยตรง ณ 2 พฤศจิกายน 2569
ผลนี้แยกจาก npm.cmd test (ผลล่าสุด 228 รายการ ณ 3 พฤศจิกายน 2569)
และยังไม่ใช่การทดสอบ HTTP login/logout หรือ JWT

## CSRF helper และ Session Service

ไฟล์หลัก:

- backend/src/security/csrf.js
- backend/src/modules/auth/session.service.js

CSRF helper ใช้ HMAC-SHA256 ผูก token กับ UUID ของ session และบัญชี
พร้อมกุญแจ Backend โดยบันทึกเฉพาะ SHA-256 digest ลงฐานข้อมูล
ตรวจ token ร่วมกับบริบทและ digest ผ่าน timingSafeEqual

Session Service ตรวจว่ามีฟังก์ชันของ Repository และ CSRF helper ครบ
ก่อนสร้าง service และมีฟังก์ชันดังนี้:

| ฟังก์ชัน | หน้าที่ |
|---|---|
| startSession | สร้าง UUID ใหม่ กำหนดอายุเริ่มต้น 30 นาทีระดับวินาที และบันทึก CSRF digest |
| getCsrfToken | ค้น active session และคืน token เดิมเมื่อบริบทและ digest ตรงกับกุญแจปัจจุบัน |

startSession รับ userId จากผลตรวจ credentials ภายใน Backend
คืนเฉพาะ sessionId, userId และ expiresAt
getCsrfToken รับ sessionId/userId จากข้อมูลยืนยันตัวตนที่ Backend ตรวจแล้ว
และคืน null เมื่อไม่พบ active session หรือ digest ไม่ตรงกับกุญแจปัจจุบัน
ข้อผิดพลาดของ Repository ถูกส่งต่อให้ชั้นเรียกจัดการ

เมื่อเปลี่ยนกุญแจ CSRF session เดิมจะขอ token ผ่าน service นี้ไม่ได้
ปัจจุบัน HTTP /csrf และ CSRF middleware คืน 401 เมื่อ service ขอ token ไม่ได้
ส่วน Frontend ที่จะพัฒนาต้องจัดการให้เข้าสู่ระบบใหม่
มี GET /csrf สำหรับ authenticated session และ POST /logout ที่บังคับ Origin/session/CSRF แล้ว
ส่วน POST /login ใช้ pre-login challenge แยกตามหัวข้อด้านล่าง

### ตรวจ Session Service กับฐานพัฒนา

ไฟล์: backend/scripts/check-session-service.js
ต้องมีบัญชี seed student_demo ที่ active และมีเวลายืนยันอีเมลจำลองแล้ว
รันจากโฟลเดอร์ backend:

```powershell
node --env-file=.env scripts/check-session-service.js
$LASTEXITCODE
```

สคริปต์จำกัด host ภายในเครื่องและตรวจการเชื่อมจริงว่าเป็น
p32_app บน p32_dev ที่ไม่ใช่ superuser
ใช้กุญแจสุ่มชั่วคราวโดยไม่แสดงกุญแจหรือ token

ตรวจการสร้างสอง session อายุและ digest, token ข้าม session,
การขอ token ซ้ำ, เปลี่ยนกุญแจ และเพิกถอน session แรก
โดย session ที่สองยังใช้งานได้
ทุกกรณีอยู่ใน transaction เดียว จากนั้น rollback และตรวจว่า UUID ทดสอบไม่เหลือ

ผลวันที่ 2 พฤศจิกายน 2569: checks passed และ exit 0
ผลนี้แยกจาก unit tests และยังไม่ใช่การทดสอบ JWT/cookie หรือ HTTP CSRF protection

## JWT และการตรวจ session

ไฟล์หลัก:

- backend/src/security/jwt.js
- backend/src/modules/auth/session-auth.service.js

JWT helper ใช้ jose 6.2.15 และยอมรับอัลกอริทึม HS256
กำหนด issuer เป็น p32-api, audience เป็น p32-web และ typ เป็น JWT
กุญแจรับเป็น hex ตัวพิมพ์เล็ก 64 ตัวอักษร หรือ 32 bytes
กุญแจต้องสุ่มและแยกจากกุญแจ CSRF มี auth config และค่าตั้ง development แล้ว
server ใช้กุญแจ JWT จากค่าตั้งเพื่อตรวจ token ของ /me โดยไม่แสดงกุญแจ

| Claim | ความหมาย |
|---|---|
| sub | UUID ของบัญชีผู้ใช้ |
| jti | UUID ของ session |
| iat | เวลาสร้าง JWT ระดับวินาที |
| exp | เวลาหมดอายุที่ตรงกับ session |

signSession รับ session จาก Backend และปฏิเสธเวลาหมดอายุที่พ้นแล้ว
เวลาที่ไม่ตรงระดับวินาที หรืออายุเกิน 30 นาทีจากเวลาที่สร้าง JWT
verifySession ตรวจลายเซ็น metadata และ claims ที่กำหนด
คืนเฉพาะ userId/sessionId/expiresAt หรือ null เมื่อ token ไม่ผ่าน
ไม่ใส่รหัสผ่าน อีเมล หรือบทบาทลง JWT ที่ helper สร้าง

authenticateSessionToken ตรวจ JWT ก่อนค้น active session
จากนั้นเทียบ userId/sessionId/expiresAt กับผลฐานข้อมูลให้ตรงกัน
Repository บังคับ session ยังไม่หมดอายุ ไม่ถูกเพิกถอน และบัญชี active/verified
เมื่อผ่าน คืน userId/username/displayName/sessionId/expiresAt สำหรับใช้ภายใน Backend
โดยไม่คืน CSRF digest; ข้อผิดพลาดของระบบส่งต่อให้ชั้นเรียกจัดการ

การตรวจตัวตนนี้ยังไม่ใช่การอนุญาตทำงานตามบทบาทหรือโครงงาน
ชั้น HTTP ของ /me มีแล้ว ส่วนการตรวจสิทธิ์ตามบทบาท/ขอบเขตยังต้องพัฒนาต่อ

### ตรวจ JWT/session กับฐานพัฒนา

ต้องมีบัญชี seed student_demo และ admin_demo แล้ว รันจากโฟลเดอร์ backend:

```powershell
node --env-file=.env scripts/check-session-auth.js
$LASTEXITCODE
```

สคริปต์ตรวจ local host, p32_app/p32_dev และ non-superuser
ใช้กุญแจ JWT/CSRF สุ่มชั่วคราวแยกกันโดยไม่แสดงค่า
ตรวจ token ปกติ, JWT ผิด, เจ้าของผิด, เวลาหมดอายุไม่ตรง,
บัญชีถูกระงับ, JWT หมดอายุ และ session ถูกเพิกถอน
กรณีเพิกถอนยืนยันว่า JWT ยังตรวจผ่าน แต่ authentication คืน null

ทุกการเปลี่ยนข้อมูลอยู่ใน transaction บน client เดียว
จากนั้น rollback ตรวจว่า UUID ทดสอบไม่เหลือ
และเปรียบเทียบข้อมูลบัญชีที่เลือกไว้ก่อน/หลังให้ตรงกัน
ผลวันที่ 2 พฤศจิกายน 2569: checks passed และ exit 0
ยังไม่ใช่การทดสอบ cookie/HTTP login/logout หรือการวัดประสิทธิภาพ

## ค่าตั้งและ cookie

ไฟล์หลัก:

- backend/src/config/auth.config.js
- backend/src/modules/auth/session.cookie.js

readAuthConfig รับ object ค่าตั้งโดยไม่แก้ input ตรวจ NODE_ENV ว่าเป็น
development/test/production และตรวจ P32_WEB_ORIGIN ให้เป็น canonical origin
ไม่มี path/query/userinfo หรือ / ปิดท้าย
HTTP อนุญาตเฉพาะ loopback ใน development/test ส่วน production ต้อง HTTPS

P32_JWT_SECRET_HEX และ P32_CSRF_SECRET_HEX ต้องเป็น hex ตัวพิมพ์เล็ก 64 ตัวอักษร
สุ่มแต่ละกุญแจด้วย crypto.randomBytes(32).toString('hex') และห้ามใช้ค่าเดียวกัน
เก็บกุญแจเฉพาะ .env ฝั่ง Backend ไม่เก็บใน Git, logs หรือ VITE_*
server ตรวจ config ก่อนโหลด pool และเปิด HTTP

| Origin | ชื่อ cookie | นโยบาย |
|---|---|---|
| HTTP loopback สำหรับ development/test | p32_session_dev | HttpOnly, SameSite=Lax, Path=/, Secure=false |
| HTTPS | __Host-p32_session | HttpOnly, Secure, SameSite=Lax, Path=/, ไม่มี Domain |

cookie helper มี readSessionToken/setSessionCookie/clearSessionCookie
ตัวอ่านจำกัด header ที่ 8192 bytes และ token ที่ 4096 ตัวอักษร
ปฏิเสธชื่อ session cookie ซ้ำและ token ผิดรูปแบบ ก่อนส่งให้ JWT service ตรวจ
setSessionCookie กำหนด expires ตาม session ส่วน clearSessionCookie ใช้ขอบเขตเดิม
การล้าง cookie อย่างเดียวไม่ใช่การเพิกถอน session ฝั่ง server

มี tests ของ Set-Cookie/clear header ผ่าน Express แล้ว
ยังไม่ใช่หลักฐานพฤติกรรม browser cookie storage, TLS หรือ HTTP login/logout

## HTTP และข้อมูลผู้ใช้ปัจจุบัน

ไฟล์หลัก:

- backend/src/app.js และ backend/src/server.js
- backend/src/middleware/request-context.middleware.js
- backend/src/middleware/api-error.middleware.js
- backend/src/modules/auth/auth.middleware.js
- backend/src/modules/auth/auth.routes.js และ auth.controller.js

createApp รับ webOrigin, requireSession, authService, jwtService, sessionService, sessionRepository,
sessionCookie, loginCsrfProtection, loginCsrfCookie และ logger ไม่อ่าน .env หรือเปิดพอร์ตเอง
ประกอบ requestContext, health route, Origin guard หน้า auth router, 404 และ error handler ตามลำดับ
server โหลด config/pool และประกอบ JWT/cookie/repository/service/middleware
แล้วเปิดรับเฉพาะ 127.0.0.1:3003 ในสภาพแวดล้อมพัฒนาปัจจุบัน

requestContext สร้าง UUID ใหม่ในทุกคำขอ ไม่เชื่อ request ID ที่ client ส่งมา
กำหนด X-Request-Id และใช้ค่าเดียวกันใน request_id ของ error response
requireSession อ่าน cookie ตรวจ JWT และ active session แล้วกำหนด request.auth
คืน 401/code AUTH_REQUIRED เมื่อไม่มีตัวตนที่ผ่านการตรวจ
พร้อม WWW-Authenticate: Session realm="P32" ซึ่งเป็น scheme ที่ P32 กำหนด

GET /api/v1/auth/me ส่งกลับ 200 ในรูปแบบ:

```json
{
  "user": {
    "userId": "UUID ของผู้ใช้ที่ผ่านการตรวจ",
    "username": "ชื่อบัญชี",
    "displayName": "ชื่อที่แสดง"
  }
}
```

ไม่ส่ง sessionId, JWT, password hash หรือ CSRF digest ใน JSON ของ /me; JWT ส่งผ่าน HttpOnly session cookie เท่านั้น
ทุกคำตอบที่ผ่าน requireSession มี Cache-Control: no-store
เส้นทางที่ไม่มีในแอปคืน 404/code NOT_FOUND

error handler คืน code/message/request_id ตาม contract กลาง
รองรับ parser errors ที่รู้จักด้วย 400/413/415 ส่วนข้อผิดพลาดอื่นคืน 500/INTERNAL_ERROR
โดยไม่ส่ง raw message/stack/body/token ออกไป และ log เฉพาะ code/request ID
เมื่อ headers ส่งแล้วจะส่ง error ต่อ และเมื่อ logger ล้มเหลวยังตอบคำขอได้

## HTTP login และการจำกัดคำขอ

ไฟล์ใน backend/src/modules/auth:

| ไฟล์ | หน้าที่ |
|---|---|
| login-csrf.controller.js และ login-csrf.cookie.js | ออก challenge และจัดการ HttpOnly nonce cookie |
| login-csrf.middleware.js | ตรวจ nonce cookie กับ X-CSRF-Token ก่อน credentials |
| login-rate-limit.middleware.js | จำกัดคำขอตาม IP ก่อนอ่าน JSON/ตรวจรหัสผ่าน |
| login-input.middleware.js | parser จำกัดชนิด/ขนาด แล้ว validateLoginRequest เก็บ DTO ใน request.loginInput |
| login-account-rate-limit.middleware.js | จำกัดตามชื่อบัญชีที่ผ่าน validation ไม่รวม IP/password ใน key |
| login.controller.js | เรียก credentials → session ใหม่ → JWT → cookies → user DTO |

crypto helper ของ challenge อยู่ที่ backend/src/security/login-csrf.js
GET /api/v1/auth/login-csrf ไม่ต้องมี session คืน JSON ที่มีเฉพาะ csrfToken
และตั้ง cookie p32_login_csrf_dev หรือ __Host-p32_login_csrf ตามนโยบาย HTTPS
cookie เป็น HttpOnly/SameSite=Lax/Path=/ และไม่มี Domain เช่นเดียวกับ session policy
ใช้ nonce สุ่ม 32 bytes กับ HMAC-SHA256 ผูก nonce/expiry แยกบริบทจาก authenticated CSRF
challenge อายุ 600 วินาที; เป็น stateless challenge ไม่ใช่ token ใช้ครั้งเดียว
ไม่ใช้ challenge cookie เป็น session ID และไม่ยกระดับเป็น authenticated session

POST /api/v1/auth/login ตรวจตามลำดับ:

1. Origin แบบ exact ตามค่าตั้ง
2. IP quota
3. Login challenge cookie และ X-CSRF-Token ที่จับคู่กันและยังไม่หมดอายุ
4. application/json เท่านั้น; body ไม่เกิน 16384 bytes, strict JSON และ inflate=false
5. validateLoginRequest ใช้ parseLoginInput เดิม รับเฉพาะ username/password
6. Account quota จาก username ที่ตัดช่องว่าง/แปลงเป็นตัวพิมพ์เล็กแล้ว
7. auth service ตรวจ Argon2 และสถานะ active/verified
8. สร้าง authenticated session UUID ใหม่ ลงนาม JWT ล้าง challenge cookie ตั้ง session cookie

สำเร็จคืน 200 พร้อม object user ที่มี userId/username/displayName เท่านั้น
ไม่มี JWT/hash/password ใน JSON และมี Cache-Control: no-store
Frontend ที่จะพัฒนาต้องขอ /csrf ของ session หลัง login เพื่อใช้กับ logout/คำขอเปลี่ยนข้อมูล
token จาก /login-csrf และ /csrf เป็นคนละบริบท ใช้แทนกันไม่ได้

| กรณี | ผล |
|---|---|
| Origin ไม่ผ่าน | 403/ORIGIN_NOT_ALLOWED |
| Login challenge ไม่ผ่าน | 403/CSRF_INVALID |
| ชนิดข้อมูล charset หรือ compression ไม่รองรับ | 415/UNSUPPORTED_MEDIA_TYPE |
| Body เกิน 16 KiB | 413/PAYLOAD_TOO_LARGE |
| JSON ผิดรูปแบบ | 400/INVALID_JSON |
| Fields/length/types ไม่ผ่าน validation | 400/INVALID_LOGIN_INPUT |
| บัญชีไม่พบ รหัสผิด ปิดบัญชี หรือไม่ยืนยันอีเมล | 401/INVALID_CREDENTIALS พร้อมข้อความเดียวกัน |
| IP หรือ account quota เกิน | 429/LOGIN_RATE_LIMITED พร้อม Retry-After |
| ข้อผิดพลาดภายใน | 500/INTERNAL_ERROR ผ่าน error handler |

ค่าเริ่มต้นสำหรับพัฒนา: IP 60 requests/60 วินาที; account 5 requests/60 วินาที
นับทุกคำขอที่ถึง limiter แต่ละตัว รวมผลสำเร็จ ไม่ใช่ counter เฉพาะรหัสผ่านผิด
ชื่อบัญชีใช้ SHA-256 ของบริบทและชื่อที่ normalize เป็น key ไม่เก็บชื่อดิบใน key
hash นี้ไม่ใช่การเข้ารหัสหรือหลักประกันว่าข้อมูลไม่สามารถระบุตัวบุคคลได้
การเปลี่ยน IP/password/query ไม่รีเซ็ต account quota และไม่มีคำสั่งปิดบัญชีถาวรจาก limiter
ทั้งสองตัวใช้ MemoryStore แยก instance สร้างครั้งเดียวต่อ router และ store error ไม่ปล่อยผ่าน
MemoryStore นับเฉพาะ process และรีสตาร์ตล้างตัวนับ ต้องใช้ shared store เมื่อติดตั้งหลาย process

### โควตาแยกตามต้นทางของผู้ใช้ (CFR-04.11, 24 ธันวาคม 2569)

`frontend/server.mjs` ต่อที่อยู่ของผู้เชื่อมต่อท้าย `X-Forwarded-For` ทุกคำขอ ส่วน Backend ตั้ง `trust proxy` เป็น `loopback`
และอ่านจากท้าย ค่าที่ผู้ใช้ปลอมมาอยู่ด้านหน้าจึงไม่ถูกใช้ IPv6 จัดกลุ่ม /56
`next.config.ts` ไม่ยอมเปิดเว็บถ้าเริ่มด้วย `next dev` หรือ `next start` ตรงๆ เพราะจะปลอมต้นทางได้

- ผู้ใช้ที่ออกอินเทอร์เน็ตด้วยที่อยู่เดียวกัน เช่น Wi-Fi มหาวิทยาลัยผ่าน NAT ยังใช้ 60 ครั้ง/นาทีร่วมกัน ทวนตัวเลขเมื่อรู้เครือข่ายจริง
- ถ้ามี reverse proxy (เช่น nginx) บนเครื่องเดียวกัน ต้องให้ต่อท้าย `X-Forwarded-For` ด้วย ถ้าไม่ต่อ ผู้ใช้จะปลอมต้นทางได้
- ถ้า proxy หรือหน้าเว็บอยู่คนละเครื่องกับ Backend ต้องปรับ `trust proxy` ใน `backend/src/app.js` ก่อนใช้จริง

ถ้า startSession คืน metadata แล้วขั้นลงนาม/เขียน cookies/ตอบสำเร็จล้มเหลว
controller พยายาม await revokeSession ของ session ใหม่ และคืน cookie headers เดิมเมื่อยังไม่ส่ง headers
การเพิกถอนเป็น best effort ไม่ใช่ transaction rollback; หากล้มเหลวซ้ำอาจเหลือ session จนหมดอายุ
บันทึกเฉพาะ LOGIN_SESSION_CLEANUP_FAILED/request_id แล้วส่ง error เดิมให้ error handler
เมื่อ headers ส่งแล้วไม่สามารถคืน headers ได้ และยังไม่มี browser/network-failure verification

## Origin และ CSRF สำหรับคำขอเปลี่ยนข้อมูล

ไฟล์หลัก:

- backend/src/middleware/origin.middleware.js
- backend/src/modules/auth/csrf.controller.js
- backend/src/modules/auth/csrf.middleware.js

Origin guard อยู่หน้า /api/v1/auth router
GET/HEAD/OPTIONS ผ่านชั้นนี้ ส่วน method อื่นต้องมี Origin ตรง webOrigin แบบ exact
ค่าตั้งต้องเป็น canonical origin และไม่ใช้ Host/X-Forwarded-Host ที่ client ส่งมาเป็น allowlist
นโยบายปัจจุบันปฏิเสธ Origin ที่หายไป ว่าง เป็น null ไม่ตรง หรือซ้ำ
ด้วย 403/ORIGIN_NOT_ALLOWED ไม่ fallback ไปใช้ Referer
การผ่านชั้น Origin ไม่ใช่การยืนยันตัวตนหรือการอนุญาตทำงาน

GET /api/v1/auth/csrf ต้องผ่าน requireSession ก่อน
controller ใช้ sessionId/userId จาก request.auth เรียก Session Service เดิม
คืนเฉพาะ object { csrfToken } พร้อม no-store
หาก service คืน null ให้เข้าสู่ระบบใหม่ด้วย 401/AUTH_REQUIRED
ไม่รับ IDs จาก query/body เพื่อเลือก session ที่จะออก token

createRequireCsrf ใช้กับ routes เปลี่ยนข้อมูลหลัง requireSession
อ่าน X-CSRF-Token เท่านั้น ไม่รับ token จาก query/body
ตรวจ string ความยาว 43 ASCII base64url ก่อนเรียก service
จึงปฏิเสธค่าที่หายไป ชนิดผิด ขนาดผิด header ซ้ำ และ line breaks ด้วย 403/CSRF_INVALID

เมื่อรูปแบบผ่าน จะเรียก getCsrfToken ด้วย IDs ที่ตรวจแล้ว
service ตรวจ active session/digest/current key และคืน token ที่คาดหวัง
หากคืน null ให้ 401 ถ้าค่าผิด contract หรือเกิด exception ส่งต่อ error handler
ถ้าทั้งสอง token รูปแบบถูก จึงเปรียบเทียบ buffer ขนาดเท่ากันด้วย timingSafeEqual
ตรงกันจึง next ไม่ตรงกันคืน 403 และไม่มีการส่ง token กลับใน error/log

การบังคับนี้เชื่อมกับ POST /logout แล้ว
POST /login ใช้ createRequireLoginCsrf และ challenge ก่อนมี authenticated session ตามหัวข้อ HTTP login
ห้ามนำ middleware ที่พึ่ง request.auth นี้ไปใช้กับ login โดยตรง
API คู่ทีมยังไม่มี endpoint และต้องใช้ authentication/scope ของระบบคู่เชื่อมแยกจากเส้นทางผู้ใช้เว็บ

## Logout เฉพาะ session ปัจจุบัน

ไฟล์: backend/src/modules/auth/logout.controller.js

POST /api/v1/auth/logout ต้องผ่าน Origin → requireSession → requireCsrf
ก่อนถึง controller จากนั้น await revokeSession ด้วย sessionId/userId จาก request.auth
เมื่อคำสั่งเสร็จ จึง clearSessionCookie และตอบ 204 โดยไม่มี body พร้อม no-store
ไม่ใช้ userId/sessionId จาก body/query และไม่เพิกถอน session อื่นของบัญชี

ถ้า request ถูกปฏิเสธก่อน controller จะไม่เรียกเพิกถอนหรือส่ง cookie มาล้าง
ถ้าคำสั่งฐานล้มเหลว controller จะไม่ล้าง cookie หรือตอบสำเร็จ แต่ส่ง error ต่อ
หากคำขออื่นเพิกถอนระหว่างตรวจและ UPDATE จน revokeSession คืน false
controller ยังล้าง cookie และตอบ 204 ได้ ส่วนคำขอที่ session ถูกเพิกถอนก่อน requireSession
จะได้ 401 ตามลำดับการตรวจ จึงไม่ได้รับประกันว่า logout ซ้ำทุกกรณีจะได้ 204

### ตรวจ HTTP กับ PostgreSQL จริง

ต้องมี .env ของ development/local p32_app บน p32_dev ที่ไม่ใช่ superuser
และบัญชี seed student_demo ที่ active/verified พร้อม admin_demo
ต้องมี .env.seed ที่ตั้ง P32_SEED_STUDENT_PASSWORD ตรงกับบัญชีที่ seed แล้ว
อ่านรหัสผ่านภายใน process ไม่แสดงค่า และไม่ได้โหลด .env.seed ตอนเปิด server ปกติ
รันจาก backend:

```powershell
node --env-file=.env --env-file=.env.seed scripts/check-auth-http.js
$LASTEXITCODE
```

สคริปต์ใช้ createApp, cookie reader, JWT, middleware, controller และ repository จริง
เปิด HTTP ที่ 127.0.0.1 บนพอร์ตว่าง ใช้กุญแจสุ่มชั่วคราวแยกจากกุญแจจริง
และใช้ database client เดียวกับ transaction เพื่อเห็น session ที่ยังไม่ commit

| กรณี | ผลที่ตรวจ |
|---|---|
| Public /login-csrf | 200/token จับคู่กับ nonce cookie และขอใหม่ได้คู่ใหม่ |
| Login ไม่มี Origin/challenge หรือมีค่าไม่ผ่าน | 403 ก่อน credentials ไม่มี Set-Cookie/session เปลี่ยน |
| Login media type/JSON/size/fields ผิด | 415/400/413/400 ก่อน credentials |
| Login รหัสผิด ไม่พบชื่อ หรือบัญชีถูกปิด | 401/INVALID_CREDENTIALS ข้อความเดียวกัน ไม่มี session ใหม่ |
| Login สำเร็จสองครั้ง | user DTO เท่านั้น, session IDs ใหม่ต่างกัน, JWT ตรง active session, ตั้ง session/ล้าง challenge cookies |
| Login แล้ว /me → /csrf → /logout | ใช้งานได้และ JWT เดิมใช้ /me ต่อไม่ได้หลังเพิกถอน |
| Login account quota/IP quota | 429/Retry-After ไม่เปลี่ยน snapshot sessions |
| Active session/JWT ตรงกัน | 200 พร้อม userId/username/displayName เท่านั้น |
| ไม่มี cookie | 401/AUTH_REQUIRED |
| Cookie ผิดรูปแบบ | 401/AUTH_REQUIRED |
| JWT ยังผ่านแต่เจ้าของไม่ตรง session | 401/AUTH_REQUIRED |
| Session ถูกเพิกถอน แม้ JWT ยังผ่าน | 401/AUTH_REQUIRED |
| /csrf ของ active session | 200/token ตรง digest ในฐานและขอซ้ำได้ค่าเดิม |
| /csrf ไม่มี cookie/เจ้าของผิด/เพิกถอน | 401/AUTH_REQUIRED |
| Logout ไม่มี Origin หรือ Origin ไม่ตรง | 403/ORIGIN_NOT_ALLOWED ไม่มี Set-Cookie และ snapshot session ไม่เปลี่ยน |
| Logout ไม่มี session cookie | 401/AUTH_REQUIRED ไม่มี Set-Cookie และ snapshot session ไม่เปลี่ยน |
| Logout ไม่มี CSRF header รูปแบบผิด หรือ token ของอีก session | 403/CSRF_INVALID ไม่มี Set-Cookie และ snapshot session ไม่เปลี่ยน |
| Logout ผ่านทุกชั้น | 204/body ว่าง ส่ง header cookie วันหมดอายุในอดีต และเพิกถอนเฉพาะ session ปัจจุบัน |
| ส่ง JWT เดิมหลัง logout | ลายเซ็นยังผ่าน แต่ /me, /csrf และ logout ซ้ำได้ 401 |
| อีก session ของบัญชีเดียวกันหลัง logout | /me และ /csrf ยังได้ 200 และ token เดิม |

ตรวจ request ID, no-store, ไม่มี X-Powered-By ในผลสำเร็จ และไม่มี error logs
สร้าง sessions ผ่าน service และ HTTP login ตรวจ snapshot ก่อน/หลังคำขอที่ถูกปฏิเสธและผลของ logout
กรณีบัญชีถูกปิดใช้ SAVEPOINT เปลี่ยน is_active ชั่วคราวแล้ว ROLLBACK TO SAVEPOINT
ปิด server ทดสอบก่อน ROLLBACK จากนั้นตรวจ UUID sessions ทดสอบไม่เหลือ
เปรียบเทียบ sessions ทั้งตารางและฟิลด์บัญชีที่เลือกไว้ก่อน/หลังให้ตรงกัน
ผลผู้พัฒนารันวันที่ 3 พฤศจิกายน 2569:
Auth HTTP/database checks passed (/login-csrf, /login, /me, /csrf and /logout); test data rolled back. และ exit 0

สคริปต์รันแยกจาก npm.cmd test ไม่เพิ่มจำนวน tests ของชุดนั้น
ครอบคลุม HTTP login และ protected logout แล้ว แต่ยังไม่ใช่ browser cookie storage/TLS,
การยืนยันอีเมลจริง หรือ performance benchmark

## หน้าเข้าสู่ระบบ React

- LoginPage จัดข้อความแนะนำระบบและการ์ดบัญชี แยกจาก LoginForm และ authApi
- ธีมกรมท่า/ทองใช้ตัวแปรจาก index.css; สีทองสำหรับข้อความบนพื้นอ่อนแยกเป็น color-gold-ink
- มี label, autocomplete, สถานะกำลังส่ง/ข้อผิดพลาด และปุ่มแสดง/ซ่อนรหัสผ่านที่ใช้คีย์บอร์ดได้
- คงการขอ login CSRF ก่อนส่งข้อมูล ช่องว่างรหัสผ่าน การกันส่งซ้ำ และล้างรหัสผ่านเมื่อคำขอจบตามเดิม
- ไม่เพิ่มฟังก์ชันสมัคร/กู้รหัสผ่าน/SSO หรือเปลี่ยนชื่อบัญชีเป็นการเข้าสู่ระบบด้วยอีเมลจากการปรับหน้าตา
- มี layout สำหรับกำลังตรวจบัญชีและข้อผิดพลาด; ถ้า /me ล้มเหลวให้ตรวจสอบอีกครั้งผ่านการโหลดหน้าใหม่
- ผู้พัฒนายืนยัน Login/refresh กับระบบจริงก่อนปรับรูปแบบ; หลังปรับผ่าน API tests 15, lint/build ในโปรเจคจริง และ Chrome/API จำลองทั้ง desktop/mobile, show/hide, error, login/refresh/logout และ retry แล้ว ผู้พัฒนายืนยัน happy path Login/refresh/Logout/refresh กับระบบจริงแล้ว ส่วน session expiry/error states ยังรอผล

## สถานะและงานที่เหลือ

ผลตรวจวันที่ 3 พฤศจิกายน 2569 อยู่ใน [บันทึกพัฒนาบัญชีและ migration](history/auth-and-migration-notes-202611.md) สถานะงานปัจจุบันใช้ [เช็กลิสต์หลัก](remaining-work-checklist.md) และ [ผลตรวจล่าสุด](progress.md)
