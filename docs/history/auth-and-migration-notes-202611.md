# บันทึกพัฒนาบัญชี บทบาท และ migration — พฤศจิกายน 2569

ย้ายจาก `docs/auth.md` และ `docs/migrations.md` วันที่ 3 ธันวาคม 2569 เพื่อให้ไฟล์หลักเหลือกติกาที่ใช้งาน เนื้อหาด้านล่างคงตามเดิม ผลตรวจเป็นของ revision รุ่นนั้น

## ส่วนที่ 1 — จาก auth.md: ระบบเพิ่ม–ถอนบทบาท

### ประวัติการเปลี่ยนบทบาท (4 พฤศจิกายน 2569)

มีตาราง p32.user_role_audit แล้วจาก migration 1793757955992_create-user-role-audit.js โดย p32_migrator เป็นเจ้าของ และ p32_app มี SELECT เท่านั้น ไม่มี INSERT/UPDATE/DELETE/TRUNCATE หรือ SELECT WITH GRANT OPTION

เก็บ target_user_id, role_code, action (assign/revoke), actor_user_id, reason (1–500 Unicode code points ตาม CHECK), request_id และ occurred_at จากนาฬิกาฐานข้อมูล โดยอ้างอิง users/roles โดยตรง จึงเก็บประวัติไว้ได้เมื่อถอนแถวจาก user_roles

ผู้พัฒนายืนยันกับ p32_dev: migration Applied 1/exit 0, เจ้าของและสิทธิ์ถูกต้อง, ตารางว่างก่อนทดสอบ; p32_app ถูกปฏิเสธ INSERT จริง จากนั้น p32_migrator เพิ่มประวัติทดสอบได้หนึ่งแถว, invalid_action ถูก user_role_audit_action_valid ปฏิเสธ และหลัง ROLLBACK เหลือประวัติทดสอบ 0 แถว ไม่ได้มอบหมายบทบาทจริง

มีฟังก์ชัน p32.change_user_role สำหรับเปลี่ยนบทบาทและบันทึก audit ของการเปลี่ยนจริงในคำสั่งเดียวแล้ว ตามรายละเอียดด้านล่าง ประกอบ HTTP API เปลี่ยนบทบาทแล้วตามหัวข้อ app/server และไม่ได้เพิ่ม trigger บังคับ audit ให้ทุกคำสั่งของเจ้าของฐาน Controller รับ actor จาก session ที่ Backend ตรวจแล้ว และ request ID จาก requestContext ของ server ไม่เชื่อค่าบริบทสองอย่างนี้จาก client

รายละเอียดข้อกำหนดและผลตรวจอยู่ใน [เอกสาร migrations](../migrations.md#ตารางประวัติการเปลี่ยนบทบาท)

### ฟังก์ชันเปลี่ยนบทบาท (4 พฤศจิกายน 2569)

Migration 1793762107856_create-user-role-change-function.js สร้าง p32.change_user_role(actor_user_id UUID, target_user_id UUID, role_code TEXT, action TEXT, reason TEXT, request_id UUID) คืนหนึ่งแถว changed/audit_id โดย effective change คืน true/UUID และสถานะที่ตรงอยู่แล้วคืน false/NULL ไม่แก้ assigned_by/assigned_at หรือเพิ่ม audit ซ้ำ

- actor ที่ระบุต้อง active, verified และมี system_admin ปัจจุบัน; การตรวจนี้ไม่ใช่การพิสูจน์ JWT หรือผู้ใช้มนุษย์ ฟังก์ชันเชื่อว่าผู้เรียก Backend ส่ง actor จาก session ที่ตรวจแล้ว
- target ต้องมีบัญชี; assign ต้อง active/verified ส่วน revoke อนุญาตล้างบทบาทของบัญชีที่ปิดอยู่ได้
- ป้องกันการถอน system_admin เมื่อไม่มีผู้ดูแล active/verified คนอื่น กฎนี้ครอบคลุมการถอนผ่านฟังก์ชันนี้; งานปิด/ลบบัญชีในอนาคตต้องมี guard ที่สอดคล้องกัน
- เป็น SECURITY DEFINER ของ p32_migrator, search_path=pg_catalog,pg_temp และระบุ schema ของตารางทุกจุด ถอน PUBLIC EXECUTE และให้ p32_app EXECUTE โดยไม่มี grant option; direct DML บน user_roles/audit ยังคงถูกปฏิเสธ
- รับ READ COMMITTED เท่านั้น ใช้ advisory transaction lock (32,1) ร่วมกับ development seed และล็อกบัญชีที่เกี่ยวข้อง; คำขอที่แย่ง advisory lock ตอบ ROLE_CHANGE_BUSY การรอ user-row locks ยังต้องมี timeout และจบ transaction อย่างถูกต้องใน repository ที่จะพัฒนาต่อ
- การเปลี่ยนบทบาทและ audit เป็นงานเดียวกัน เมื่อ audit ล้มเหลวจะย้อน role INSERT/DELETE ของคำสั่งนั้นด้วย ไม่จับ error แล้วรายงานสำเร็จ

ผู้พัฒนายืนยันฐานจริง: Applied 1/exit 0, owner/definer/search_path/ACL และตาราง SELECT-only ถูกต้อง; เรียกด้วย p32_app เพิ่ม/เพิ่มซ้ำ/ถอน/ถอนซ้ำได้ true/false/true/false มี audit เฉพาะ assign/revoke และ rollback เหลือ 0; active_admins=1, actor นักศึกษาถูก ROLE_CHANGE_FORBIDDEN และถอนผู้ดูแลคนสุดท้ายถูก LAST_SYSTEM_ADMIN หลัง rollback บทบาทเดิมอยู่ครบ

การตรวจ lock จริงใช้สอง connections p32_app: A ถือ key (32,1) โดยตรง, B เรียกฟังก์ชันแล้วได้ ROLE_CHANGE_BUSY และ rollback; หลังปล่อย A, B รับ key ได้ lock_available=true และ rollback สำเร็จ ผลนี้ไม่ใช่การทดสอบถอนผู้ดูแลพร้อมกันสองคน ตัวอย่างแยกผ่าน 21 กลุ่มตรวจใน PGlite รวม fault injection ให้ audit ล้มเหลวและตรวจ rollback บทบาท; ดู [รายละเอียดและ SQLSTATE](../migrations.md#ฟังก์ชันเปลี่ยนบทบาทพร้อมประวัติ)

### Repository สำหรับเปลี่ยนบทบาท

ไฟล์ backend/src/modules/roles/role-change.repository.js มี createRoleChangeRepository(database).changeUserRole({actorUserId,targetUserId,roleCode,action,reason,requestId}) รับ query executor แบบ pool/client ตามรูปแบบ repository เดิม ส่งค่าทั้งหกเป็น parameters ให้ SELECT changed,audit_id FROM p32.change_user_role($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::uuid) และคืนเฉพาะ changed/auditId

ตรวจว่าฐานคืนหนึ่งแถวและ changed เป็น boolean: true ต้องมี audit UUID, false ต้องมี NULL หากผลผิด contract ให้ throw; SQLSTATE/network errors ส่งต่อเป็น error เดิม ไม่มีการลอง mutation ซ้ำหรือแปลง error เป็น no-op
Repository ไม่อ่าน .env และไม่ตรวจตัวตนมนุษย์หรือ HTTP input; Backend ที่จะประกอบต้องส่ง actor จาก session และ requestId จาก server ส่วน service ตรวจข้อมูลและ map domain errors แล้ว แต่ยังไม่ได้ประกอบ HTTP route
ความผิดพลาดของ network หรือรูปแบบผลตอบกลับหลังส่งคำสั่งไม่ได้พิสูจน์ว่า mutation ไม่เกิดขึ้น จึงไม่ใช้เป็นเหตุให้ retry อัตโนมัติ; atomic role/audit rollback เป็นกฎของฟังก์ชันเมื่อ SQL ภายในล้มเหลว

### วิธีตรวจ repository กับ PostgreSQL จริง

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding\backend'
node --env-file=.env scripts/check-role-change-repository.js
$LASTEXITCODE
```

สคริปต์ตรวจว่า NODE_ENV=development, PGHOST เป็น loopback และ PGUSER/PGDATABASE เป็น p32_app/p32_dev ก่อนโหลด pool จากนั้นตรวจชื่อบัญชี ฐาน non-superuser และ host(inet_server_addr()) จริงก่อนเขียน
ใช้ client เดียวและ READ COMMITTED, รับ advisory transaction key (32,1), ตรวจ demo accounts/roles ก่อนเขียน โดย student_demo ต้องมี student และไม่มี advisor/system_admin; หากข้อมูลไม่ตรงให้หยุด ไม่ลบหรือปรับข้อมูลให้ผ่านเอง

ตรวจ assign/audit, repeated assign ที่ไม่เปลี่ยน assignment metadata, revoke/repeated revoke และ error P3202 ของ actor นักศึกษา ผ่าน repository จริง แล้ว ROLLBACK ใน finally ตรวจ audit เฉพาะ UUID คำขอสุ่มทั้งห้าเหลือ 0 และ role snapshot รวม assigned_by/assigned_at ตรงกับก่อนทดสอบ
ไม่มี COMMIT ในสคริปต์; main ปิด client เฉพาะด้วย release(true) และ pool.end แม้เกิดข้อผิดพลาด บันทึกเฉพาะชื่อขั้นตอนและ error code ไม่แสดงรหัสผ่าน/hash/SQL parameters

Timeout ของ connection ทดสอบ: server statement_timeout=5s, lock_timeout=2s และ client query_timeout=10s; เป็นค่าเฉพาะ connection ที่สคริปต์จะปิด ไม่เปลี่ยน pool.js ส่วนกลาง และ client timeout ไม่ใช่การรับประกันการ cancel SQL ฝั่ง server
runtime transaction/timeout และ HTTP error mapping ประกอบแล้วตามหัวข้อด้านล่าง โดยค่าตั้งของสคริปต์ตรวจ repository แยกจาก runtime

### หลักฐานการตรวจ repository

- ผู้ช่วยเทียบไฟล์ repository/test/script จริงทั้งสามตรงกับตัวอย่างโดยปรับ line endings
- ผู้พัฒนาส่ง npm test: 311 ผ่าน/0 ไม่ผ่าน/skipped 0 วันที่ 4 พฤศจิกายน 2569 (attachment 809005a2-18df-4047-b2a3-d82cdf3ebf84) รวม unit repository 8 ข้อ
- ตัวอย่าง repository ผ่าน integration กับ committed migration ใน PGlite PostgreSQL 18.6 จำนวน 21 กลุ่มแยกจาก native PostgreSQL
- สคริปต์ตรวจผ่าน 8 กรณีใน PGlite รวม error หลัง role INSERT แล้วย้อนทั้ง role/audit และ guard ปฏิเสธ DB role/name/superuser/address/busy/pre-existing role; network metadata และ busy response ในชุดนี้เป็น mock ส่วน SQL/role writes จริงในฐาน in-memory
- ผู้ช่วยตรวจ production CLI guard ปฏิเสธก่อน import pool (exit 1) โดยไม่เชื่อมฐาน
- ผู้พัฒนารันสคริปต์กับ p32_app/p32_dev จริง ได้ Role change repository database checks passed; test data rolled back. และ exit 0 จึงยืนยัน native repository flow และ rollback cleanup ตาม assertions แล้ว
- เพิ่ม validation/service/controller แล้วตามหัวข้อถัดไป; มี router เปลี่ยนบทบาทแล้ว ส่วนหน้า UI ยังรอพัฒนา และยังไม่ถือว่าระยะ 2 จบ

### Service สำหรับเปลี่ยนบทบาท

ไฟล์ role-change.validation.js รับเฉพาะ targetUserId, roleCode, action และ reason ครบสี่ฟิลด์ ไม่รับ actorUserId/requestId จาก body UUID ต้องตรงรูปแบบและปรับเป็นตัวพิมพ์เล็ก ใช้รายชื่อบทบาทร่วมจาก authorization.service.js; action เป็น assign/revoke เท่านั้น เหตุผลตัดช่องว่างหัวท้ายแล้วต้องมีข้อความ 1–500 Unicode code points ไม่รับ NUL หรือ UTF-16 ที่ไม่สมบูรณ์ และไม่แก้ข้อความภายใน

createRoleChangeService({ roleChangeRepository }).changeUserRole({ actorUserId, requestId, input }) ตรวจ server context แยกจาก body ก่อนเรียก repository คืนเฉพาะ changed/auditId และตรวจผลลัพธ์ซ้ำ การตรวจรูปแบบ UUID ไม่ใช่การยืนยันตัวตน: เมื่อประกอบ HTTP ต้องรับ actor จาก session ที่ตรวจแล้ว และ request ID จาก server

| กรณี | Domain error |
|---|---|
| Body ไม่ผ่าน validation | INVALID_ROLE_CHANGE_INPUT |
| P3202 ผู้ดำเนินการไม่มีสิทธิ์ | FORBIDDEN |
| P3203 ไม่พบบัญชีเป้าหมาย | ROLE_TARGET_NOT_FOUND |
| P3204 ไม่พบบทบาท | ROLE_NOT_FOUND |
| P3205 บัญชีเป้าหมายไม่พร้อมรับบทบาท | ROLE_TARGET_NOT_READY |
| P3206 ถอนผู้ดูแลพร้อมใช้คนสุดท้าย | LAST_SYSTEM_ADMIN |
| P3207 มีคำขอเปลี่ยนบทบาทถือ lock อยู่ | ROLE_CHANGE_BUSY |

RoleChangeError มี code จากรายการที่กำหนดและข้อความกลาง ไม่แนบรายละเอียด PostgreSQL ส่วน P3201, SQL/network errors ที่ไม่รู้จักส่งต่อ error เดิม โดย P3201 อาจเกิดจาก isolation ของ server จึงไม่เหมารวมเป็นข้อมูลผู้ใช้ผิด ไม่มีการลอง mutation ซ้ำอัตโนมัติ และผล network failure ไม่ได้พิสูจน์ว่าฐานข้อมูลไม่เปลี่ยน

### วิธีตรวจ service กับ PostgreSQL จริง

รันจาก backend ด้วย .env ของ local development p32_app/p32_dev เช่นเดียวกับ repository:

```powershell
node --env-file=.env scripts/check-role-change-repository.js
$LASTEXITCODE
node --env-file=.env scripts/check-role-change-service.js
$LASTEXITCODE
```

สคริปต์ทั้งสองใช้ scripts/checks/role-change-database.checks.js ร่วมกัน โดยคำสั่ง repository เดิมยังใช้ได้ ตัวตรวจ service เรียก validation → service → repository → ฟังก์ชัน SQL จริง และคาดว่า actor นักศึกษาจะถูกแปลงเป็น FORBIDDEN แทน raw P3202 ทั้งสองใช้ client เดียวและ guards/timeout/rollback/cleanup ตามหัวข้อ repository ไม่ใช้ COMMIT

หลักฐานวันที่ 4 พฤศจิกายน 2569:

- ผู้พัฒนาส่งผล Backend 331 tests/pass 331/fail 0/skipped 0 (attachment 75e2b36c-a873-4d7e-bedd-ce4aceab824e) รวม validation 8 และ service 12 ข้อ
- ผู้ช่วยเทียบไฟล์จริงเจ็ดไฟล์กับตัวอย่างแล้ว ตรงกันหลังปรับ BOM/line endings/บรรทัดว่างท้ายไฟล์
- ตัวอย่าง service ผ่าน integration แปดกลุ่มกับ migrations/repository จริงใน PGlite; สคริปต์ตรวจ repository/service ผ่านอีกชุดละแปดกลุ่ม โดยจำลอง network metadata และ busy-lock response ไม่ถือเป็น native network/concurrency test
- ผู้พัฒนารัน PostgreSQL จริงทั้งสองคำสั่ง ได้ Role change repository database checks passed; test data rolled back. และ Role change service database checks passed; test data rolled back. พร้อม exit 0 ทั้งคู่

ประกอบ controller/routes/server พร้อม session/system_admin/Origin/CSRF และ runtime timeout แล้วตามหัวข้อถัดไป ค่า timeout ของ runtime ใช้ SET LOCAL ใน transaction ของคำขอ ไม่เปลี่ยน pool ส่วนกลาง ผลตรวจ native HTTP role-change ผ่านแล้วตามหัวข้อด้านล่าง

### Controller สำหรับเปลี่ยนบทบาท

role-change.controller.js รับ roleChangeService ผ่าน factory ตรวจ actor จาก request.auth.userId และ request ID จาก request.requestId แยกจาก request.body; body/query/header ที่ผู้ใช้ส่งมาไม่เป็นตัวตนของผู้ดำเนินการ Service ยังคงตรวจ body สี่ฟิลด์เดิม

ผลสำเร็จทั้ง changed=true และ no-op เป็น HTTP 200 คืนเพียง changed/auditId ตรวจ result contract ก่อนเขียน response จับเฉพาะ RoleChangeError ที่รู้จักและตอบ code/message/request_id จากรายการคงที่ ไม่อ่าน HTTP status/message/detail จากข้อผิดพลาดฐานข้อมูล ทุกคำตอบของ controller มี Cache-Control: no-store ส่วน requestContext เป็นผู้ตั้ง X-Request-Id

| HTTP status | Domain errors |
|---|---|
| 400 | INVALID_ROLE_CHANGE_INPUT |
| 403 | FORBIDDEN |
| 404 | ROLE_TARGET_NOT_FOUND, ROLE_NOT_FOUND |
| 409 | ROLE_TARGET_NOT_READY, LAST_SYSTEM_ADMIN, ROLE_CHANGE_BUSY |

Unknown errors/P3201/network failures ส่งต่อ generic error handler และไม่ retry การมี UUID ถูกต้องใน controller ไม่ใช่การตรวจตัวตนหรือ role; router ต้องบังคับ Origin/session/system_admin/CSRF และ parser/size guard ก่อนเรียก

ผู้พัฒนาส่งผลวันที่ 4 พฤศจิกายน 2569: controller tests 17/0 และ suite รวม 348/0 (attachment ba906273-5c56-4be9-9940-69f40c3ae4bd) ผู้ช่วยเทียบ controller/test จริงตรงตัวอย่างหลังปรับ line endings/BOM/บรรทัดว่างท้ายไฟล์ Tests ส่วนใหญ่ใช้ service/response จำลอง และมี service/validation จริงกับ repository จำลองสองกรณี ไม่ใช่ผลตรวจ HTTP endpoint ที่ mount ในแอปแล้ว

### Runtime repository สำหรับเปลี่ยนบทบาท

role-change.runtime.repository.js อยู่ในโครงการจริงแล้ว สร้างด้วย createRoleChangeRuntimeRepository(pool) และใช้แทน raw repository ใน role-change service ได้โดยไม่เปลี่ยน method contract ใช้ pool.connect เพื่อถือ client เดียวตั้งแต่ BEGIN READ COMMITTED → SET LOCAL timeout → raw repository/ตรวจผล → COMMIT จากนั้นจึงคืนผล

ตั้ง statement_timeout=5s, lock_timeout=2s, idle_in_transaction_session_timeout=15s เฉพาะ transaction และ query_timeout=10s ต่อคำสั่งฝั่ง Node; pool เดิมมี connectionTimeoutMillis=5000 อยู่แล้ว ค่าพวกนี้ไม่ใช่เวลารวมสูงสุดของ HTTP request และยังไม่ใช่ผล benchmark

เมื่อ SQL/result ผิดพลาดก่อน COMMIT พยายาม ROLLBACK แล้วส่ง error เดิมต่อและทิ้ง client ด้วย release(true) แม้ rollback ล้มเหลว ไม่ retry เมื่อได้รับ command tag COMMIT จึงคืนผลและคืน client ที่พร้อมใช้ให้ pool พร้อมรองรับ connection error events หากคำตอบ COMMIT สูญหายอาจ commit ไปแล้ว ROLLBACK ภายหลังไม่พิสูจน์ว่าไม่มีการเปลี่ยนข้อมูล

ผู้พัฒนาส่งผลวันที่ 4 พฤศจิกายน 2569: focused runtime tests 19/0 และ suite รวม 367/0 (attachment c890014a-a2d8-473b-956b-409c76855058) ไฟล์ runtime/test จริงตรงตัวอย่าง ตัวอย่างผ่าน integration กับ service/migrations จริงใน PGlite อีกแปดกลุ่ม รวม local settings คืนเดิม, audit failure/malformed result rollback และคำตอบ COMMIT สูญหาย โดย pool/network/command tag เป็น adapters ไม่ใช่ native timeout หรือ HTTP tests

### ตรวจ runtime และ timeout กับ PostgreSQL จริง

เตรียมตัวอย่าง scripts/check-role-change-runtime.js ให้ผู้พัฒนาคัดลอกเอง แล้วรันจาก backend:

```powershell
node --check .\scripts\check-role-change-runtime.js
node --env-file=.env scripts/check-role-change-runtime.js
$LASTEXITCODE
```

ใช้ .env เฉพาะ development/local p32_app/p32_dev ตรวจ user/db/non-superuser/physical loopback ทุก connection และ seed admin_demo/student_demo ต้อง active/verified มีบทบาทตามที่กำหนด โดย student_demo ต้องไม่มี system_admin

| กรณี | สิ่งที่ตรวจ |
|---|---|
| No-op ผ่าน service/runtime/function จริง | ขอ student ที่ student_demo มีอยู่แล้ว ถือ advisory key (32,1), เทียบ snapshot และบังคับ changed=false/audit_id=NULL ก่อนยอม COMMIT; ค่าตั้งคืนเดิมหลัง COMMIT |
| Actor นักศึกษา | เรียก function จริงภายใต้ guard/lock, ต้องถูก FORBIDDEN และ rollback; ถ้า function คืนสำเร็จแทน error จะหยุดก่อน COMMIT |
| statement timeout | แทนเฉพาะ SQL สุดท้ายใน runtime ด้วย SELECT pg_sleep(6), คาด SQLSTATE 57014 จาก server หลังประมาณ 5 วินาที |
| lock timeout | อีก connection ถือ row lock ด้วย SELECT FOR UPDATE; runtime ใช้ SELECT FOR SHARE แทน mutation คาด SQLSTATE 55P03 หลังประมาณ 2 วินาที แล้ว rollback ทั้งคู่ |
| Cleanup | เปรียบเทียบ roles/audit ของสองบัญชีกับก่อนเริ่ม และ request IDs สุ่มทั้งสี่ต้องไม่มี audit |

ตัวตรวจ timeout ไม่เรียก mutation function ในสองกรณี timeout และไม่ได้ทดสอบให้ idle timeout ตัด connection จริง No-op มี COMMIT ที่ไม่เปลี่ยนข้อมูล ส่วนกรณีปฏิเสธ/timeout ใช้ ROLLBACK จึงไม่อ้างว่าทุกกรณีใช้ rollback-only รูปแบบสำเร็จคือ Role change runtime database checks passed; roles and audit unchanged. พร้อม exit 0; ตาราง milliseconds เป็นเวลาที่สังเกตในการตรวจ ไม่ใช่ benchmark

สคริปต์ตัวอย่างผ่านการตรวจแยกแปดกลุ่มด้วย PGlite: SQL no-op/forbidden และ cleanup จริง, ปฏิเสธ DB target/seed ที่ไม่ตรง และหยุดก่อน COMMIT หาก supposed no-op คืน changed=true; physical metadata/locker/timeout responses เป็น simulation ผู้ช่วยตรวจ production CLI guard ปฏิเสธก่อน import pool แล้ว ผู้พัฒนารัน native runtime check วันที่ 4 พฤศจิกายน 2569 ผ่าน/exit 0 ได้ statement_timeout 5058 ms และ lock_timeout 2088 ms พร้อมข้อความ roles and audit unchanged; ผู้ช่วยเทียบสคริปต์จริงตรงตัวอย่างแล้ว

app/server ประกอบ runtime repository และ mount HTTP mutation endpoint แล้วตามหัวข้อการประกอบด้านล่าง เตรียมตัวอย่าง router พร้อม Origin → session → system_admin → CSRF → JSON parser กลาง → controller แล้ว ตาม [ร่าง API](../api/role-changes.md) ผู้พัฒนาคัดลอก router/JSON helper สี่ไฟล์แล้ว ไฟล์จริงตรงตัวอย่างและส่งผล focused 34/0, suite 390/0 ผ่าน attachment d0869610-44ba-4da7-aeff-13646cdf5282; session rows/role lookup/pg client ในชุดตรวจยังเป็น fixture ส่วน app/server/callers อีกหกไฟล์ผู้พัฒนาคัดลอกและยืนยัน suite 398/0 แล้วตามหัวข้อถัดไป


### การประกอบ role-change ใน app/server

เตรียม app.js ให้รับ roleChangeService เป็น dependency และ mount /api/v1/admin/role-changes ก่อน fallback/error handler Router ตรวจ Origin ภายในจึงไม่ต้องเพิ่ม Origin guard ซ้ำ ส่วน requestContext ของแอปยังอยู่ก่อน router ทุกตัว

server.js สร้าง createRoleChangeRuntimeRepository(pool) และ createRoleChangeService({ roleChangeRepository }) แล้วส่งเข้า createApp จึงใช้ runtime transaction/timeout ที่ตรวจ native แล้ว ไม่ส่ง raw repository ให้ mutation endpoint ของ server

ปรับ callers ทุกจุด: auth.login.integration.test.js, auth.middleware.test.js และ check-auth-http.js รับ roleChangeService ที่ assert.fail เมื่อถูกเรียกผิดงาน เพื่อไม่เปลี่ยนบทบาทจาก auth-only fixture/transaction ส่วน roles.app.test.js เพิ่ม fixture ของ mutation และ full-app cases ใหม่แปดข้อ

ตัวอย่างผ่าน focused 40/0 ก่อนจัดรูปแบบ test และ full suite 398/0 หลังจัดรูปแบบ ไม่มี .env/native PostgreSQL ในการรันสำเนา Full-app cases ใช้ session/JWT จริงและ CSRF service/role/mutation fixtures; router tests เดิมครอบ crypto/runtime chain กับ pg client จำลอง

ผู้พัฒนาคัดลอกหกไฟล์แล้ว ผู้ช่วยเทียบเนื้อหาจริงตรงตัวอย่าง ผลวันที่ 4 พฤศจิกายน 2569 ผ่าน attachment 72aaac6d-390f-45a9-9ae2-a7fd3ec6a293: suite 398/0 และ native auth regression ห้า endpoints ผ่าน/rollback/exit 0 ด้วยคำสั่งจาก backend:

```powershell
node --env-file=.env --env-file=.env.seed scripts/check-auth-http.js
$LASTEXITCODE
```

สคริปต์เปิด HTTP ทดสอบบนพอร์ตว่างเองและ rollback sessions เหมือนเดิม Dependency ใหม่ใน fixture ปฏิเสธ mutation บทบาทโดยตั้งใจ จึงไม่ได้ใช้ผล auth checker นี้แทนการตรวจ HTTP เปลี่ยนบทบาทกับฐานจริง ต้องตรวจขั้นนั้นก่อนหน้า UI/ปิดงานระยะ 2

### ตรวจ HTTP เพิ่ม–ถอนบทบาทกับ PostgreSQL

ไฟล์ scripts/check-role-change-http.js อยู่ในโครงการจริงแล้วและตรงกับตัวอย่างที่ตรวจ จาก backend รัน:

```powershell
node --check .\scripts\check-role-change-http.js
node --env-file=.env scripts/check-role-change-http.js
$LASTEXITCODE
```

ใช้ local development p32_app/p32_dev ตรวจ physical target/non-superuser และ seed admin_demo/student_demo ที่ active/verified นักศึกษาต้องมี student และไม่มี advisor/course_manager/system_admin ต้องมีผู้ดูแลพร้อมใช้หนึ่งคนเพื่อทดสอบ LAST_SYSTEM_ADMIN หาก fixture ไม่ตรงให้หยุด สร้าง session ชั่วคราวด้วย service และกุญแจสุ่มเฉพาะการตรวจ ไม่ใช้รหัสผ่าน seed

HTTP no-op ใช้ runtime repository จริงบน connection แยก ครอบ guard รับเฉพาะ assign student ที่มีอยู่แล้วและตรวจ changed=false/audit_id=NULL พร้อม role/audit snapshot ก่อน COMMIT ส่วน HTTP เพิ่ม advisor/course_manager และถอนบทบาทใช้ raw repository จริงบน client transaction ทดสอบ แล้วหยุด server ก่อน ROLLBACK เพื่อไม่คง effective changes ไว้ ไม่ได้ใช้ผลนี้อ้างว่า effective mutation ผ่าน runtime COMMIT กับฐานจริงแล้ว

ตรวจ Origin/session/role/CSRF, JSON/media type/ขนาด, ห้าม actor/request ID จาก body, assign/no-op/revoke/no-op, บัญชีสามบทบาทที่ยังไม่เป็น admin, audit สี่รายการตรง actor/target/action/reason/request ID, missing target/last-admin ผ่าน SAVEPOINT recovery และ regression /me/role catalog สุดท้าย session/role/audit snapshot ต้องกลับ baseline และไม่เหลือ UUID ทดสอบ

ตัวอย่างผ่าน syntax/production guard ก่อน pool import และชุดตรวจแยกห้ากลุ่ม ใช้ HTTP/app/crypto/migrations/SQL จริงใน PGlite สองฐานเพื่อจำลอง main/runtime sessions ส่วน metadata/pool/command tags เป็น adapters รวมกรณีผิด target/fixture, unexpected no-op และ failure หลัง role/audit INSERT แล้วย้อนข้อมูลได้ ผู้พัฒนารัน native HTTP checker วันที่ 4 พฤศจิกายน 2569 แล้ว ได้ข้อความ Role change HTTP/database checks passed; test sessions, roles and audit rolled back. และ exit 0 ตาม assertions ของสคริปต์ ยืนยัน runtime no-op บน connection แยก, effective assign/no-op/revoke ใน transaction ทดสอบ, audit สี่รายการ/สิทธิ์หลายบทบาท/domain guards และ cleanup ของ session/role/audit แล้ว

ผลสำเร็จที่ผู้พัฒนายืนยัน: Role change HTTP/database checks passed; test sessions, roles and audit rolled back. พร้อม exit 0 สคริปต์นี้ไม่เพิ่มจำนวน npm test และไม่ใช่ผล browser/TLS/SSO หรือปิดงานระยะ 2

## ส่วนที่ 2 — จาก auth.md: สถานะการพัฒนาวันที่ 3 พฤศจิกายน 2569

### สถานะการพัฒนา

ยืนยันตามผลผู้พัฒนาวันที่ 3 พฤศจิกายน 2569:

- npm.cmd test ผ่าน 228 ไม่ผ่าน 0 duration 7620.0705 ms และ exit code 0
- tests 26 ไฟล์ ครอบคลุม password/credentials/repository/session/JWT/config/cookies/CSRF/input/quota/controllers และ HTTP fixtures
- full-app login tests ใช้ Argon2/JWT/CSRF และ middleware จริง แต่ query executor/session repository จำลอง
- check-auth-http.js รันแยก ใช้ repository กับ PostgreSQL จริงบน client transaction เดียว และผ่านห้า endpoints พร้อม rollback/cleanup/exit 0
- controller tests ตรวจ error paths และ cleanup failure แยกจากสคริปต์ฐานจริง ไม่ถือว่า cleanup เป็น rollback
- audit รวมล่าสุดรายงาน 0 vulnerabilities หลังติดตั้ง express-rate-limit 8.7.3 วันที่ 3 พฤศจิกายน 2569
- auth.repository รองรับ factory รับ pool/client และคง named export เดิมแบบ lazy import เพื่อใช้กับคำสั่งตรวจเดิม
- ข้อมูลบัญชี/roles/user_roles/auth_sessions และสิทธิ์ฐานข้อมูลผ่าน migrations/SQL checks ตามเอกสาร migrations

ผล dependency audit เป็นข้อมูล advisory ขณะตรวจ ไม่ใช่การรับรองความปลอดภัยทั้งระบบ
ชุดตรวจฐานจริงใช้บัญชีและเวลายืนยันอีเมลจำลองของ seed
ไม่ได้ยืนยันว่าการยืนยันเจ้าของอีเมลจริงทำงานแล้ว

ยังต้องพัฒนาและตรวจ:

- ตรวจ browser journey session expiry/error states กับ Backend จริงหลังปรับ UI; Login/refresh/Logout/refresh ผู้พัฒนายืนยันแล้ว
- การทดสอบ cookie/CSRF ใน browser และ TLS/reverse proxy ของ deployment จริง
- การตรวจบทบาท/การกระทำ/ขอบเขตข้อมูล และ Origin/CSRF สำหรับ routes ธุรกิจ
- สมัครบัญชี นโยบายอีเมล ส่งอีเมลยืนยัน กู้บัญชี และเชื่อมอัตลักษณ์มหาวิทยาลัยตามที่ตกลง
- การมอบหมาย/เพิกถอนบทบาท พร้อมประวัติ และข้อมูลความเกี่ยวข้องรายวิชา/โครงงาน
- shared rate-limit store, proxy configuration และปรับ quota/วัด performance ก่อนใช้จริง

รายละเอียดเพิ่มเติม:

- [การจัดการ migrations](../migrations.md)
- [ข้อมูลทดสอบสำหรับพัฒนา](../development-seed.md)
- [เช็กลิสต์ความคืบหน้า](../progress.md)

## ส่วนที่ 3 — จาก migrations.md

### ผลตรวจ migration แรก วันที่ 1 พฤศจิกายน 2569

สภาพแวดล้อม:
- Node.js 22.23.4
- PostgreSQL 18.6
- pg 8.23.1
- node-pg-migrate 9.0.0

ผลต่อไปนี้อ้างอิงการรันจริงที่ผู้พัฒนารายงานในบทเรียน

| กรณีตรวจ | ผลที่พบ | สถานะ |
|---|---|---|
| ตรวจด้วย p32_migrator | preflight passed | ผ่าน |
| ตรวจด้วย p32_app | target rejected | ผ่าน |
| รัน migration ครั้งแรก | Applied 1 migration(s) | ผ่าน |
| รันซ้ำ | Applied 0 migration(s) | ผ่าน |
| เจ้าของ p32 และ p32_meta | p32_migrator ทั้งคู่ | ผ่าน |
| ประวัติ migration | หนึ่งแถว ตรงกับชื่อไฟล์แรก | ผ่าน |
| p32_app: USAGE บน p32 | true | ผ่าน |
| p32_app: CREATE บน p32 | false | ผ่าน |
| p32_app: USAGE บน p32_meta | false | ผ่าน |

## ส่วนที่ 4 — จาก auth.md: ข้อความสถานะสิทธิ์รุ่น 3 พฤศจิกายน 2569

ย้ายออกจาก `docs/auth.md` วันที่ 3 ธันวาคม 2569 ข้อความ “ยังรอพัฒนา” ด้านล่างเป็นสถานะ ณ วันนั้น ไม่ใช่สถานะปัจจุบัน

สถานะ ณ 3 พฤศจิกายน 2569: Backend login/session/logout ผ่าน HTTP และ PostgreSQL ด้วยบัญชีสมมติแล้ว; หน้า Login มีแล้วและผู้พัฒนายืนยัน Login/รีเฟรชคงบัญชี และ Logout/รีเฟรชกลับฟอร์ม Login; สิทธิ์รายโครงงานยังรอพัฒนา

service และตารางปัจจุบันรองรับการมีหลายบทบาท ส่วนการมอบหมายผ่าน API ประวัติ และการตรวจ scope รายวิชา/โครงงานยังรอพัฒนา Tests เพิ่มเติม 4 cases อยู่ในโปรเจคจริงแล้ว ผู้พัฒนารัน suite 274/0 วันที่ 3 พฤศจิกายน 2569 (duration 5337.5397 ms); ยังไม่ได้มอบหมายบทบาทเพิ่มให้บัญชีใดจากการเพิ่ม tests

รายการนี้เป็นกติกาที่ต้องบังคับกับ routes ธุรกิจ ปัจจุบันตรวจตัวตนและ session แล้ว
การตรวจบทบาท/การกระทำ/ความเกี่ยวข้องรายโครงงานยังไม่ได้พัฒนา

### การอ่านบทบาทจากฐานข้อมูล

มี backend/src/modules/authorization/authorization.repository.js แล้ว โดย createAuthorizationRepository(database).findRoleCodesByUserId(userId) อ่านรหัสบทบาทจาก p32.user_roles ร่วมกับบัญชี active/verified ผ่าน parameterized SQL และคืนรายการ role_code เท่านั้น Query error ส่งต่อให้ผู้เรียก ไม่แปลงเป็นผลไม่มีสิทธิ์

ผู้พัฒนารัน unit suite 235/0 และ scripts/check-authorization-repository.js กับ local p32_app/p32_dev ผ่าน/exit 0 วันที่ 3 พฤศจิกายน 2569 สคริปต์ใช้ transaction แบบอ่านอย่างเดียวและ ROLLBACK ตรวจบทบาท demo, บัญชีไม่พบ และ invalid UUID parameter แล้ว ผลนี้ยังไม่ใช่การบังคับสิทธิ์ใน routes หรือการตรวจสิทธิ์รายโครงงาน

มี authorization.service.js และ tests ในโปรเจคจริงแล้ว ผู้พัฒนารัน suite 248/0 วันที่ 3 พฤศจิกายน 2569 (duration 8944.1495 ms) รวม service tests ใหม่ 13 รายการ ผู้ช่วยตรวจ service/test ตรงตัวอย่างที่ทบทวนแล้ว

hasAnyRole ตรวจ UUID และกฎ allowedRoles ที่กำหนดใน Backend อ่านบทบาทปัจจุบันจาก repository และคืน boolean ไม่มีสิทธิ์พิเศษให้ system_admin ข้ามกฎบทบาทอื่น Query error หรือผลจาก repository ผิด contract ส่งต่อเป็น error ไม่อนุญาตแบบเงียบ ๆ ผล true เป็นเพียงเงื่อนไขบทบาท ยังไม่พิสูจน์ความเกี่ยวข้องกับโครงงาน

ผู้พัฒนารัน check-authorization-service.js ผ่านกับ PostgreSQL จริงแบบอ่านอย่างเดียว/ROLLBACK/exit 0 วันที่ 3 พฤศจิกายน 2569 แล้ว รวมกฎบทบาทที่มี/ไม่มี admin ไม่ข้ามสิทธิ์ advisor/student และ invalid input ไม่เรียก query

มี createRequireRoles และ HTTP fixture tests ใหม่ 14 รายการในโปรเจคจริงแล้ว พร้อม export ROLE_CODES จาก service เพื่อใช้รายชื่อบทบาทชุดเดียวกัน ผู้พัฒนารัน suite 262/0 วันที่ 3 พฤศจิกายน 2569 (duration 5344.6491 ms) หลังเติมไฟล์ middleware ที่ขาด การทดสอบชุดใหม่นี้ใช้ service จริงกับ repository จำลอง

Middleware ใช้ request.auth.userId หลัง requireSession และกฎ allowedRoles ที่ประกอบใน Backend; true เท่านั้นจึง next, false ตอบ 403/FORBIDDEN, ไม่มีตัวตนที่ถูกต้องตอบ 401/AUTH_REQUIRED, ผลไม่ใช่ boolean หรือ service error ส่งต่อ error handler พร้อม no-store/request IDs

ผูก middleware กับ [API รายการบทบาทสำหรับผู้ดูแล](../api/roles.md) ใน app/server แล้ว โดยใช้ system_admin; ผู้ช่วยตรวจไฟล์ชุดเชื่อมตรงตัวอย่างและรัน tests ในโปรเจคจริง 303/0 วันที่ 3 พฤศจิกายน 2569 ผู้พัฒนาตรวจ server จริงกรณีไม่มี cookie ได้ 401/AUTH_REQUIRED แล้ว ผู้พัฒนาส่งผล browser ตามบัญชีที่ทดสอบแล้ว Student ได้ FORBIDDEN และ Admin ได้ roles ครบ 6 รายการจากข้อมูลจริง ผู้พัฒนารัน regression check-auth-http.js หลังปรับ dependencies ผ่านห้า endpoints (/login-csrf, /login, /me, /csrf และ /logout) กับ PostgreSQL จริง พร้อม rollback/exit 0 แล้ว ส่วน Git checkpoint ยังไม่ได้ยืนยัน commit การตรวจสิทธิ์รายวิชา/โครงงานและ API มอบหมายบทบาทยังรอพัฒนา
