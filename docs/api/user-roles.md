# API อ่านบทบาทปัจจุบันของบัญชีที่เลือก

อัปเดต 9 พฤศจิกายน 2569 ผู้พัฒนารัน Backend tests ผ่าน 497 ข้อ และตรวจ API อ่านบทบาทพร้อม API ค้นหาผ่าน HTTP กับ PostgreSQL จริง ทั้งสอง route ผ่านและ rollback session ชั่วคราวด้วย exit code 0

ผู้พัฒนาเก็บ checkpoint API อ่านบทบาทที่ `3afa803` และยืนยัน working tree สะอาด

## วัตถุประสงค์และสิทธิ์

หลังผู้ดูแลค้นหาและเลือกบัญชี ให้ดูสถานะบัญชีและบทบาทที่ได้รับอยู่จริง เพื่อใช้กับหน้าจอเพิ่ม–ถอนบทบาท ทุกคำขอจะต้องผ่าน session และ `system_admin` ของผู้เรียกก่อนอ่านข้อมูลเป้าหมาย

บัญชีเป้าหมายอาจ inactive หรือยังไม่ยืนยันอีเมลได้ ผู้ดูแลยังต้องตรวจและถอนสิทธิ์ที่ค้างอยู่ได้ เงื่อนไขนี้ไม่ลดการตรวจ session/สถานะของผู้เรียก และไม่เปลี่ยน readiness guard ใน API มอบหมายบทบาท

ต้องอ่านจาก `p32.user_roles` ร่วมกับ `p32.roles` ไม่อนุมานบทบาทจากชื่อบัญชี โดเมนอีเมล หรือข้อมูลอ้างอิงจาก P31 หนึ่งบัญชีมีหลายบทบาทได้ เช่น `advisor` และ `course_manager` โดยไม่ถือว่าเป็น `system_admin` อัตโนมัติ

## คำขอและผลลัพธ์

```http
GET /api/v1/admin/users/:userId/roles
```

`userId` เป็น UUID ของบัญชีที่เลือก ตรวจชนิดและความยาวก่อนปรับ hexadecimal เป็น lowercase ไม่ trim หรือแปลง object เป็น string การตรวจรูปแบบ UUID ไม่ใช่การตรวจสิทธิ์หรือยืนยันว่าบัญชีมีอยู่

ตัวอย่างผลตอบกลับ HTTP 200

```json
{
  "user": {
    "userId": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    "username": "faculty_demo",
    "displayName": "อาจารย์ทดสอบ",
    "isActive": true,
    "emailVerified": true
  },
  "roles": [
    { "roleCode": "advisor", "roleName": "อาจารย์ที่ปรึกษา" },
    { "roleCode": "course_manager", "roleName": "ผู้ดูแลวิชา" }
  ]
}
```

คืนข้อมูลบัญชีห้าฟิลด์แบบเดียวกับ API ค้นหา และบทบาทแต่ละรายการมีสองฟิลด์แบบเดียวกับ role catalog ไม่คืนอีเมล password/hash, token หรือข้อมูลผู้มอบหมาย/เวลามอบหมายจาก endpoint รุ่นนี้ บทบาทเรียงตามรหัสและอ่านใน SQL statement เดียวกับข้อมูลบัญชี

พบบัญชีแต่ไม่มีบทบาทให้ตอบ 200 พร้อม `roles: []`; ไม่พบบัญชีให้ตอบ 404 ส่วน malformed UUID ตอบ 400/`INVALID_USER_ROLES_INPUT`, session ไม่พร้อม 401/`AUTH_REQUIRED`, ไม่มีสิทธิ์ 403/`FORBIDDEN`, ไม่พบบัญชี 404/`USER_NOT_FOUND` และข้อผิดพลาดภายใน 500/`INTERNAL_ERROR`

HTTP ใช้สถานะและ DTO ข้างต้น พร้อม no-store และ request ID หากส่ง query parameters ให้ตอบ 400 หลังตรวจสิทธิ์ผู้เรียก

## พื้นฐานที่อยู่ในโครงการแล้ว

| ไฟล์ใน backend | หน้าที่ |
|---|---|
| `src/modules/users/user-roles.validation.js` | Pure parser สำหรับ UUID เป้าหมาย |
| `src/modules/users/user-roles.repository.js` | อ่านบัญชีและบทบาทด้วย SELECT ที่ระบุเจ็ดคอลัมน์และ parameter UUID |
| `test/user-roles.validation.test.js` | ตรวจชนิด รูปแบบ ขอบเขต และการปรับ case |
| `test/user-roles.repository.test.js` | ตรวจ query, input guard, ผลว่าง/หลายบทบาท และ error propagation |

Repository ใช้ LEFT JOIN เพื่อให้บัญชีที่ไม่มีบทบาทยังมีแถวข้อมูลบัญชี ตัวอย่าง Service แปลงแถวนี้เป็น `roles: []` และให้ `USER_NOT_FOUND` เมื่อ query คืนศูนย์แถว

ใช้ SQL parameters ไม่ต่อ userId ลงใน SQL ตรวจ UUID ก่อน query และส่ง database error เดิมขึ้นโดยไม่ retry/ไม่แปลงเป็นผลว่าง ไม่เปลี่ยน schema, grants หรือ dependency

## หลักฐานและงานต่อไป

ตัวอย่างผ่าน validation 4 tests และ repository 8 tests รวม 12/0; Backend ทั้งชุดในพื้นที่แยก 487/0 ผู้พัฒนาคัดลอกและส่งผล Backendจริงล่าสุด487/0แล้ว ก่อนบทเรียนนี้baselineคือ475/0

SQL integration ใน PGlite PostgreSQL 18.6 ใช้ migrations schema/users/roles จริงกับข้อมูลสังเคราะห์และสิทธิ์ p32_app ผ่าน 8 กลุ่ม: หลายบทบาท, บัญชีมี/ไม่มีบทบาท, บัญชีหาย, inactive verified/unverified, projection เจ็ดคอลัมน์, target/case ไม่ขยายผล, invalid UUID ไม่ถึงฐาน และ READ ONLY/data unchanged ไม่อ่าน .env หรือเชื่อม p32_dev

Service ตรวจว่าทุกแถวเป็นบัญชีที่ขอและข้อมูลบัญชีตรงกัน ปฏิเสธบทบาทซ้ำหรือข้อมูลผิดรูปแบบ และเลือกคืนเฉพาะฟิลด์ตามสัญญา API ผู้พัฒนารัน Service ผ่าน 7 ข้อ และ Backend รวม 494 ข้อ

## การประกอบ HTTP

`server.js` ส่ง `userRolesService` ให้ `createApp` ซึ่งลงทะเบียน `GET /api/v1/admin/users/:userId/roles` ใต้กลุ่มเดียวกับการค้นหาบัญชี จึงตรวจ session และ `system_admin` ก่อนเข้า controller ส่วน caller ที่ประกอบเฉพาะการค้นหาสามารถละ `userRolesService` ได้

การอ่านบทบาทและค้นหาบัญชีใช้ `createReadOnlyTransaction` ร่วมกัน โดยตั้ง statement timeout 5 วินาทีและ lock timeout 2 วินาที จบ transaction ด้วย ROLLBACK และคืน connection หลังตรวจผลการจบ transaction

ผู้พัฒนายืนยัน Backend tests 497 ข้อ และชุดเฉพาะ HTTP/runtime 45 ข้อ PGlite สำหรับ SQL และ DTO ผ่าน 10 กลุ่ม

## ตรวจ HTTP กับ PostgreSQL จริง

สคริปต์ `backend/scripts/check-user-search-http.js` ใช้ HTTP server บน loopback และบัญชี admin/student สำหรับทดสอบ ตรวจการค้นหาบัญชีและอ่านบทบาทผ่าน runtime READ ONLY พร้อมเปรียบเทียบผลอ่านบทบาทกับ SQL อ้างอิง ครอบคลุม 200, 400, 401, 403, 404 และ 500 รวมถึงการเพิกถอนและ rollback session ชั่วคราว

สคริปต์ผ่าน 11 ขั้นกับ PGlite และ CLI guards 4 กรณี ผู้พัฒนายืนยันผล PostgreSQL จริงแล้ว สามารถตรวจซ้ำจาก `backend` ด้วยคำสั่งด้านล่าง

```powershell
node --env-file=.env scripts/check-user-search-http.js
$LASTEXITCODE
```

ผลสำเร็จจะแสดงข้อความผ่านของ user search และ user roles พร้อม exit code `0` จากนั้นบันทึกผลใน [เช็กลิสต์](../progress.md)
