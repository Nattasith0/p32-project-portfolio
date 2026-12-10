# API เพิ่ม–ถอนบทบาท P32

สถานะ ณ 4 พฤศจิกายน 2569: app/server mount endpoint และประกอบ runtime service แล้ว ผู้พัฒนาส่ง suite 398/0 กับ native auth regression ผ่าน/rollback/exit 0 ไฟล์จริงตรงตัวอย่าง ผู้พัฒนารัน check-role-change-http.js กับ PostgreSQL จริงผ่านแล้ว: checks passed; test sessions, roles and audit rolled back. และ exit 0

## คำขอเป้าหมาย

POST /api/v1/admin/role-changes

ใช้ session cookie, Origin ตรง P32_WEB_ORIGIN และ X-CSRF-Token ของ session นั้น ส่ง Content-Type: application/json พร้อม body ไม่เกิน 16 KiB ไม่รับ compressed payload

```json
{
  "targetUserId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "roleCode": "advisor",
  "action": "assign",
  "reason": "มอบหมายอาจารย์ที่ปรึกษาตามหน้าที่"
}
```

Body ต้องมีเพียงสี่ฟิลด์ action เป็น assign/revoke; roleCode ใช้รายการ ROLE_CODES ที่มีอยู่ใน P32 targetUserId ต้องเป็น UUID เหตุผลตัดช่องว่างหัวท้ายแล้วมีข้อความ 1–500 Unicode code points ไม่รับ NUL/UTF-16 ที่ไม่สมบูรณ์

actorUserId มาจาก session ที่ Backend ตรวจแล้ว และ requestId มาจาก requestContext ไม่รับสองฟิลด์นี้ใน body และไม่ใช้ตัวตน/บทบาทจาก query/header ผู้มี advisor/course_manager หลายบทบาทไม่ได้ system_admin อัตโนมัติ

## ลำดับการตรวจ

requestContext → Origin → requireSession → system_admin → CSRF → JSON parser → controller → validation/service → runtime transaction → SQL function

Router ใหม่สร้าง Origin guard ภายใน ผู้ประกอบแอปต้องวาง requestContext ก่อน mount; parser อยู่หลังการตรวจสิทธิ์/CSRF Runtime/SQL function ตรวจ actor อีกครั้งก่อนเปลี่ยนข้อมูล และเปลี่ยน role/audit ใน transaction เดียว

## ผลสำเร็จ

HTTP 200 ทั้งการเปลี่ยนจริงและสถานะที่ตรงอยู่แล้ว พร้อม Cache-Control: no-store และ X-Request-Id ไม่สร้าง/ล้าง session cookie

```json
{ "changed": true, "auditId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd" }
```

No-op คืน changed=false/auditId=null และไม่เพิ่มประวัติหรือแก้ assignment metadata ไม่คืน fields ภายในอื่นของ repository

## ผลผิดพลาด

| HTTP | code | กรณี |
|---|---|---|
| 400 | INVALID_ROLE_CHANGE_INPUT | ฟิลด์/ชนิด/ค่าของ body ไม่ผ่าน |
| 400 | INVALID_JSON | JSON ผิดรูปแบบหรือ scalar ไม่ผ่าน strict parser |
| 401 | AUTH_REQUIRED | ไม่มี/หมดอายุ/เพิกถอน session หรือ session ไม่พร้อมตอนตรวจ CSRF |
| 403 | ORIGIN_NOT_ALLOWED | Origin หายหรือไม่ตรง |
| 403 | FORBIDDEN | ไม่มี system_admin หรือฐานปฏิเสธ actor ตอนเปลี่ยนข้อมูล |
| 403 | CSRF_INVALID | CSRF หาย/ผิด/ไม่ใช่ของ session นี้ |
| 404 | ROLE_TARGET_NOT_FOUND / ROLE_NOT_FOUND | ไม่พบบัญชีหรือบทบาท |
| 409 | ROLE_TARGET_NOT_READY / LAST_SYSTEM_ADMIN / ROLE_CHANGE_BUSY | สถานะไม่อนุญาตการเปลี่ยน |
| 413 | PAYLOAD_TOO_LARGE | Body เกินขนาด |
| 415 | UNSUPPORTED_MEDIA_TYPE | Content-Type/charset/compression ไม่รองรับ รวมกรณีไม่มี body ที่ request.is ตรวจชนิดไม่ได้ |
| 500 | INTERNAL_ERROR | SQL/network/timeout/contract ที่ไม่รู้จัก; ไม่คืน SQLSTATE หรือรายละเอียดฐาน |

รูปแบบ error เป็น code/message/request_id และ no-store ตามระบบเดิม ไม่ใช้ error.status/message ของฐานเป็นคำตอบสาธารณะ ไม่มี automatic retry ของ mutation การขาดการตอบกลับ COMMIT ไม่ได้พิสูจน์ว่าฐานไม่ได้เปลี่ยน

GET/PUT/DELETE ของ router นี้ไม่ทำ mutation และตกไป 404 ตาม fallback ของแอป ไม่ใช่การเปลี่ยน API GET /api/v1/admin/roles เดิม

## หลักฐานและงานที่ยังเหลือ

- Controller/runtime จริงอยู่ในโครงการและผู้พัฒนารัน Backend suite 367/0
- Native runtime script ผ่าน/exit 0: statement 5058 ms/lock 2088 ms ด้วย SQL อ่าน และ role/audit snapshot ไม่เปลี่ยน ไม่ใช่ HTTP หรือ performance benchmark
- ตัวอย่าง router ใช้ JWT/cookie/session/CSRF/authorization/controller/service/runtime/repository จริงกับ session rows/role lookup/pg client จำลอง ผ่าน route tests ใหม่ 23 ข้อ, focused รวม login-input 34/0 และ full suite 390/0 ในสำเนาแยก
- JSON parser กลางแยกจาก createLoginJsonParser โดยคง export เดิมและ validation เดิม Login regression อยู่ใน full suite ที่ผ่านแล้ว
- ผู้พัฒนายืนยัน app/server/callers ทุกจุดแล้วพร้อม suite 398/0 รวม full-app ใหม่แปดข้อ และ native auth regression ผ่าน/rollback/exit 0
- สคริปต์ใหม่ check-role-change-http.js ตรวจ HTTP no-op ผ่าน runtime connection แยกที่ตรวจ snapshot ก่อน COMMIT และ effective role changes ผ่าน raw repository/client transaction ที่จะ rollback พร้อม guards/หลายบทบาท/audit/domain errors ตัวอย่างผ่าน HTTP+PGlite แยกห้ากลุ่ม ผู้พัฒนาส่งผล PostgreSQL จริงผ่าน/rollback/exit 0 แล้ว รอตรวจ staged/เก็บ checkpoint ก่อน UI ไม่ใช้ผลนี้อ้างว่า effective mutation ผ่าน native runtime COMMIT แล้ว
