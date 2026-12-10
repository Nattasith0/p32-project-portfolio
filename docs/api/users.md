# API ค้นหาบัญชีสำหรับผู้ดูแล

อัปเดตวันที่ 4 พฤศจิกายน 2569: ลงทะเบียนใน `createApp` และประกอบ Service กับ runtime repository ใน `server.js` แล้ว ผู้พัฒนายืนยัน Backend 475 tests ผ่านทั้งหมด และตัวตรวจ HTTP กับ PostgreSQL จริงทั้งค้นหา บัญชี และเปลี่ยนบทบาทผ่านพร้อม exit code `0` เก็บ checkpoint `0a6d0f3` แล้ว ผู้พัฒนายืนยัน working tree clean

## วัตถุประสงค์และสิทธิ์

ให้ผู้ดูแลระบบค้นหาบัญชี P32 ก่อนเลือกดูหรือเพิ่ม–ถอนบทบาท ทุกคำขอต้องผ่าน session ที่ใช้งานได้ และมีบทบาท `system_admin` จากฐานข้อมูล

บทบาท `advisor` หรือ `course_manager` เพียงอย่างเดียวไม่ให้สิทธิ์เรียก API นี้ แม้บัญชีเดียวจะมีทั้งสองบทบาท ข้อมูล `userId` หรือ `role` จาก query/header ไม่ใช้แทนตัวตนที่ Backend ยืนยันแล้ว

บัญชีที่ค้นพบยังไม่ได้รับสิทธิ์เพิ่มโดยอัตโนมัติ ข้อมูลอ้างอิงจาก P31/IF01 ไม่ถือเป็นบัญชี P32 หรือหลักฐานยืนยันเจ้าของอีเมล

## คำขอ

```http
GET /api/v1/admin/users?q=student&limit=20
```

| Query | กฎ |
|---|---|
| `q` | ต้องส่งเป็น string หลังตัดช่องว่างหัวท้ายต้องมี 2–100 Unicode code points ไม่รับ NUL หรือ UTF-16 ที่ไม่สมบูรณ์ |
| `limit` | ไม่ส่งใช้ 20; รับเลขฐานสิบในรูป string ตั้งแต่ 1–50 ไม่รับ leading zero, เครื่องหมาย หรือเลขทศนิยม |
| `after` | ไม่ส่งเริ่มหน้าแรก; เมื่อส่งต้องเป็น UUID และปรับเป็น lowercase |

รับเฉพาะสามฟิลด์นี้ ไม่รับฟิลด์ซ้ำที่ถูก parse เป็น array, structured object หรือฟิลด์อื่น เช่น `role`, `userId`, `sort`, `offset`

ค้น substring ของ `username` และ `display_name` ด้วย `ILIKE` ตาม collation ของฐาน ใช้ SQL parameters และ `ESCAPE '!'` เพื่อให้ `%`, `_` และ `!` ในคำค้นเป็นตัวอักษรจริง อีเมลไม่ใช่ฟิลด์ค้นหาของ API รุ่นนี้

## ผลสำเร็จและการแบ่งหน้า

HTTP `200` ส่งข้อมูลตามรูปแบบนี้:

```json
{
  "users": [
    {
      "userId": "00000000-0000-4000-8000-000000000002",
      "username": "student_demo",
      "displayName": "นักศึกษาทดสอบ",
      "isActive": true,
      "emailVerified": true
    }
  ],
  "nextCursor": null
}
```

คืนเฉพาะห้าฟิลด์ของแต่ละบัญชี ไม่คืน email value, password/hash, tokens หรือบทบาทของบัญชีนั้น หากค้นไม่พบ คืน `users: []` และ `nextCursor: null`

เรียงตาม `user_id` แบบแน่นอน แล้วใช้ `user_id > after` สำหรับหน้าถัดไป Repository อ่านเผื่อหนึ่งแถวภายใน แต่ตอบกลับไม่เกิน `limit` หากมีหน้าถัดไป `nextCursor` คือ userId ของแถวสุดท้ายที่ส่งกลับ ไม่ใช่แถวเผื่อ

Client ต้องล้าง cursor เมื่อเปลี่ยนคำค้น รุ่นนี้ไม่มี total count หรือ offset และไม่รับประกัน snapshot เดียวกันข้ามคำขอเมื่อมีบัญชีเปลี่ยนแปลงระหว่างหน้า Cursor ใช้ระบุตำแหน่ง ไม่ใช้ให้สิทธิ์เข้าถึงข้อมูล

บัญชี inactive/unverified ยังถูกค้นพบได้ เพื่อให้ผู้ดูแลตรวจและถอนบทบาท การมอบหมายบทบาทยังต้องผ่าน readiness guard ของ `p32.change_user_role` ตามเดิม

## สถานะ HTTP และข้อผิดพลาด

| สถานะ | Code | ความหมาย |
|---|---|---|
| 200 | — | ค้นหาสำเร็จ รวมถึงผลว่าง |
| 400 | `INVALID_USER_SEARCH_INPUT` | Query ไม่ผ่านการตรวจ |
| 401 | `AUTH_REQUIRED` | Session หาย ผิด หมดอายุ หรือถูกเพิกถอน |
| 403 | `FORBIDDEN` | Session ใช้ได้แต่ไม่มี `system_admin` |
| 500 | `INTERNAL_ERROR` | ฐานข้อมูล/timeout/ผลผิดสัญญาหรือข้อผิดพลาดภายใน |

ข้อผิดพลาดมี `code`, ข้อความคงที่ และ `request_id` ที่ตรงกับ `X-Request-Id` ไม่ส่งรายละเอียด SQL, คำค้น, อีเมล หรือข้อความภายในของ error

คำตอบใช้ `Cache-Control: no-store` และไม่เปลี่ยน session cookie การตรวจสิทธิ์เกิดก่อนตรวจคำค้นและค้นหาบัญชี ตรวจบทบาทใหม่ทุกคำขอ

`HEAD` ใช้กฎเดียวกับ GET และไม่มี response body ส่วน method อื่นไม่เรียกค้นหา Unsafe methods ผ่าน Origin guard เดิมก่อน; POST ที่ Origin ผ่านและมีสิทธิ์จะไป fallback `404` เพราะไม่มี POST route สำหรับค้นหา

## โครงสร้างโค้ด

| ส่วน | หน้าที่ |
|---|---|
| [Validation](../../backend/src/modules/users/user-search.validation.js) | ตรวจและแปลง query โดยไม่เปลี่ยน input เดิม |
| [Repository](../../backend/src/modules/users/user-search.repository.js) | SELECT ห้าคอลัมน์ด้วย parameters และ bounded lookahead |
| [Runtime repository](../../backend/src/modules/users/user-search.runtime.repository.js) | จัดการ client, READ ONLY, timeout และปิด transaction |
| [Service](../../backend/src/modules/users/user-search.service.js) | ตรวจผลฐานข้อมูล สร้าง DTO และ cursor |
| [Controller](../../backend/src/modules/users/user-search.controller.js) | ตรวจสัญญาและเลือกฟิลด์ HTTP, ตอบ 400 เฉพาะ domain error ที่รู้จัก |
| [Routes](../../backend/src/modules/users/user-search.routes.js) | บังคับ session และ `system_admin` ก่อน handler |
| [App](../../backend/src/app.js) / [Server](../../backend/src/server.js) | ลงทะเบียน route และประกอบ Service กับ runtime repository |

Service และ Controller ปฏิเสธผลผิดรูปแบบ แถวซ้ำ ลำดับผิด หรือ cursor ไม่ถูกต้อง แทนการส่งผลสำเร็จที่คลาดเคลื่อน การค้นหาไม่ retry เมื่อฐานข้อมูลล้มเหลว และไม่แปลงข้อผิดพลาดเป็นผลว่าง

## เวลาจำกัดและการคืน connection

การค้นหาหนึ่งครั้งใช้ client เดียวจาก Pool เดิม:

1. `BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY`
2. กำหนด `SET LOCAL statement_timeout = '5s'`, `lock_timeout = '2s'` และ `idle_in_transaction_session_timeout = '15s'`
3. เรียก Repository แล้วจบด้วย `ROLLBACK` ก่อนคืนผลและคืน client

ทุกคำสั่งใช้ client `query_timeout` 10 วินาที ค่าจำกัดเหล่านี้เป็นต่อคำสั่ง/ช่วง idle ไม่ใช่เวลารวมของ HTTP request

คืน client เพื่อใช้ต่อเมื่อยืนยัน ROLLBACK command tag และไม่พบ connection error หาก query, cleanup หรือ connection ล้มเหลว ให้ error ไหลขึ้นและทิ้ง client ที่ state ไม่แน่นอน

`LIMIT` จำกัดผลลัพธ์ แต่ contains search อาจอ่านหลายแถว การเลือก index และความเร็วบนข้อมูลจำนวนมากยังต้องวัดเพิ่มเติม ไม่มีการเปลี่ยน schema, grants หรือ dependency ในงาน API นี้

## วิธีตรวจในเครื่องพัฒนา

รันจากโฟลเดอร์ `backend` โดยใช้ `.env` ของ local `p32_app` บน `p32_dev` และมีบัญชี demo จาก seed เดิม:

```powershell
npm.cmd test

node --env-file=.env scripts/check-user-search.js
$LASTEXITCODE

node --env-file=.env scripts/check-user-search-runtime.js
$LASTEXITCODE

node --env-file=.env scripts/check-user-search-http.js
$LASTEXITCODE
```

ตัวตรวจ HTTP เปิด server ชั่วคราวบน loopback พอร์ตว่าง และสร้างกุญแจชั่วคราวเอง ใช้ JWT/session/authorization/Service/runtime จริง โดย session ทดสอบอยู่ใน transaction ของ client หลักที่จะ ROLLBACK ส่วนการค้นหาใช้ worker READ ONLY แยก

ตรวจ `200/400/401/403/500`, cursor paging เทียบ reference SQL, empty page, HEAD, Origin/method guard, no-store และ DTO จากนั้นปิด HTTP, rollback และตรวจว่า metadata ของ session เดิมตรงก่อนทดสอบ พร้อมยืนยัน session IDs ชั่วคราวเหลือ 0 ไม่แสดงรายชื่อบัญชี กุญแจ JWT หรือ CSRF hash ใน CLI

สำหรับ HTTP 500 ตัวตรวจแทน SELECT สุดท้ายด้วย `SELECT 1 / 0` เพื่อยืนยันการ rollback และ error handler ส่วน statement/lock timeout จริงตรวจแยกใน runtime checker

Regression ของระบบเดิม:

```powershell
node --env-file=.env --env-file=.env.seed scripts/check-auth-http.js
$LASTEXITCODE

node --env-file=.env scripts/check-role-change-http.js
$LASTEXITCODE
```

CLI ตรวจ local host, development, user/database และตรวจ non-superuser/server address จากฐานก่อนทำงาน ใช้ runtime credentials ใน `.env`; ตัวตรวจ auth เดิมอ่านรหัสผ่าน demo จาก `.env.seed` ภายใน process โดยไม่แสดงค่า

## ผลตรวจที่ผู้พัฒนายืนยัน

| ชุดตรวจ | ผล |
|---|---|
| Backend ทั้งชุดล่าสุด | 497 ข้อผ่าน รวม HTTP อ่านบทบาท |
| App/auth fixtures ที่เลือก | 46 ผ่าน; ใช้ app/JWT จริงกับ session rows/query executor จำลอง |
| ค้นหาฐานจริงแบบอ่านอย่างเดียว | ผ่าน, rollback, exit 0 |
| Runtime กับ PostgreSQL จริง | ผ่าน; เวลาสังเกต statement timeout 5,229 ms และ lock timeout 2,121 ms, exit 0 |
| HTTP ค้นหาและอ่านบทบาท + PostgreSQL จริง | ทั้งสอง route ผ่าน พร้อม rollback session ชั่วคราวและ exit code 0 วันที่ 9 พฤศจิกายน 2569 |
| Auth regression ห้า endpoint | `/login-csrf`, `/login`, `/me`, `/csrf`, `/logout` ผ่านและ rollback / exit 0 |
| Role-change HTTP regression | ผ่านและยกเลิก test sessions, roles และ audit / exit 0 |

ผู้ช่วยเทียบไฟล์โค้ด/tests/checkers ที่เกี่ยวข้อง 23 ไฟล์ตรงกับตัวอย่างที่ตรวจไว้แล้ว ผล native ทั้งสามตัวตรวจหลังประกอบ API มาจากข้อความที่ผู้พัฒนาส่งวันที่ 4 พฤศจิกายน 2569

การตรวจเพิ่มเติมในพื้นที่แยกใช้ PGlite PostgreSQL 18.6 รวม HTTP/JWT/SQL จริง โดยจำลอง target metadata/รูปแบบผล driver และแยกฐานหลักกับ worker หลักฐานนี้แยกจากผล native ข้างบน

เวลาทดสอบ timeout ไม่ใช่ benchmark ของการค้นหา ผลตรวจนี้ยังไม่ครอบคลุม browser UI ใหม่, idle termination, client timeout/network loss จริง หรือ deployment production ส่วน role-change checker ใช้ runtime จริงแบบ no-op และ effective changes ใน transaction ที่ rollback ตามขอบเขตเดิม

API อ่านบทบาทปัจจุบันผ่าน HTTP กับ PostgreSQL จริงแล้ว ขั้นถัดไปคือหน้าจอค้นหาและเพิ่ม–ถอนบทบาทพร้อมเหตุผลและการยืนยัน [API อ่านบทบาท](user-roles.md) · [เช็กลิสต์](../progress.md)

อ้างอิง: [node-postgres parameterized queries](https://node-postgres.com/features/queries), [PostgreSQL pattern matching](https://www.postgresql.org/docs/18/functions-matching.html), [LIMIT และลำดับข้อมูล](https://www.postgresql.org/docs/18/queries-limit.html), [ค่าจำกัดเวลา](https://www.postgresql.org/docs/18/runtime-config-client.html)
