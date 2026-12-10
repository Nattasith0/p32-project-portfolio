# API รายการบทบาทสำหรับผู้ดูแล P32

สถานะ ณ 3 พฤศจิกายน 2569: endpoint ลงทะเบียนแล้ว tests โปรเจคจริง 303/0; ผู้พัฒนาตรวจ server จริงไร้ cookie ได้ AUTH_REQUIRED และส่งผล browser ตามบัญชี Student ได้ FORBIDDEN / Admin ได้รายการบทบาทครบ 6 แบบ ตรงกรณี 401/403/200 ตามโค้ด

## วัตถุประสงค์

อ่านรายการบทบาทของระบบสำหรับหน้าจัดการบัญชีและการมอบหมายบทบาทในอนาคต การอ่านรายการไม่มอบหมายบทบาทให้บัญชี และไม่ใช่การนำเข้าบทบาทจาก IF01

## คำขอเป้าหมาย

GET /api/v1/admin/roles

- ใช้ P32 session cookie ที่ Backend ตรวจแล้ว
- ผ่าน requestContext → requireSession → requireRoles โดยกำหนด allowedRoles เป็น system_admin ใน Backend
- ไม่มี request body หรือ filter/pagination ในรุ่นแรก ตารางเป็น catalog บทบาทระบบขนาดเล็ก
- userId/roles/allowedRoles จาก body/query/header ไม่ใช้เป็นตัวตนหรือกฎอนุญาต
- GET นี้ไม่เปลี่ยนข้อมูล ส่วน API มอบหมาย/เพิกถอนต้องมีข้อกำหนดแยก
- อาจารย์อาจได้รับ advisor และ course_manager พร้อมกันตามการมอบหมาย บทบาทเหล่านี้ไม่ให้ system_admin อัตโนมัติ นโยบาย API จัดการบัญชีนี้ยังใช้ system_admin ตามเดิม

## ผลสำเร็จเป้าหมาย

HTTP 200 พร้อม Cache-Control: no-store และ X-Request-Id

```json
{
  "roles": [
    { "roleCode": "advisor", "roleName": "อาจารย์ที่ปรึกษา" },
    { "roleCode": "student", "roleName": "นักศึกษาในโครงงาน" }
  ]
}
```

ตัวอย่างแสดงเพียงสองรายการ รูปแบบจริงคืนทุกบทบาทใน catalog เรียงตาม role_code ปัจจุบันมีหกบทบาทจาก migration ถ้าไม่มีรายการคืน roles เป็น []

- roleCode และ roleName เป็น string ที่ไม่ว่าง
- roleCode ใช้ตัวพิมพ์เล็กและ underscore ตามชื่อภายใน P32
- ไม่คืนคอลัมน์อื่นจาก repository โดยอัตโนมัติ
- บทบาทภายใน P32 ยังไม่ใช่ enum ที่ยืนยันรับจากระบบคู่เชื่อม

## ผลผิดพลาดเป้าหมาย

| สถานะ | code | กรณี |
|---|---|---|
| 401 | AUTH_REQUIRED | ไม่มีหรือ session ใช้งานไม่ได้ |
| 403 | FORBIDDEN | บัญชีไม่มี system_admin |
| 500 | INTERNAL_ERROR | ตรวจสิทธิ์/อ่านข้อมูลล้มเหลว หรือ dependency คืนข้อมูลผิด contract |

ใช้ body code/message/request_id และ X-Request-Id ตาม error handler เดิม พร้อม no-store ไม่เปิดเผย query, token, รายการบทบาทที่อนุญาต หรือรายละเอียดฐานข้อมูลใน error response

## เกณฑ์ตรวจการทำงาน

- Admin ได้รายการที่เรียงลำดับและมีเพียง roleCode/roleName
- Student ถูกปฏิเสธก่อนอ่าน catalog และไม่มี session ถูกแก้/ล้าง
- ไม่มี/หมดอายุ/ถูกเพิกถอน session ได้ 401 ก่อนอ่านบทบาทหรือ catalog
- ส่งชื่อบัญชีหรือบทบาทปลอมมากับคำขอไม่เปลี่ยนผล
- Query error ไม่กลายเป็นรายการว่างหรือผลสำเร็จ
- /api/health และ auth endpoints เดิมยังทำงานตามเดิม

การผ่าน repository/service tests ของตัวอย่างยังไม่ใช่หลักฐานว่า endpoint นี้เปิดใช้งานหรือบังคับสิทธิ์กับ PostgreSQL จริงแล้ว

## การประกอบในแอป

- createApp รับ authorizationService และ roleService เป็น dependencies เพิ่ม และ mount router ที่ /api/v1/admin/roles ก่อน 404 handler
- ทุก caller ของ createApp ต้องให้ dependencies เหล่านี้ด้วย; auth-only fixtures ใช้ stub ที่ assert.fail หากถูกเรียกผิดงาน ส่วน server และ check-auth-http.js สร้าง factories จาก pool/client เดิม
- Full-app tests ใหม่ใช้ JWT และ active-session verification จริง พร้อม role/catalog repositories ที่รับ query executor จำลอง ตรวจทั้ง endpoint ใหม่และ regression ของ health/auth
- Tests โปรเจคจริงผ่าน 303 รายการแล้ว และมีผลผู้พัฒนาจากระบบจริงสำหรับไร้ cookie/Student/Admin; การทดสอบอัตโนมัติส่วนฐานข้อมูลยังใช้ query executor จำลอง ส่วน happy path กับข้อมูลจริงยืนยันผ่าน browser แล้ว

## Frontend API client สำหรับหน้าแสดงบทบาท

เตรียม src/types/roles.ts และ src/api/rolesApi.ts ใน Frontend โดย getRoleCatalog(signal?) เรียก endpoint นี้ผ่าน relative URL/Next rewrites ใช้ same-origin cookies, no-store และไม่ตาม redirect ตรวจ HTTP 200 และ role DTO ก่อนคืนเฉพาะ roleCode/roleName เป็น objects ใหม่

RoleCatalogApiError เก็บ status กับ requestId ที่เป็น UUID เพื่อแยก 401/403 จากข้อผิดพลาดอื่น ไม่อ่าน error body และไม่แปลง failure เป็น catalog ว่าง ค่า [] ใช้เฉพาะ response สำเร็จที่ไม่มีรายการ Network/abort/JSON errors ส่งต่อให้ caller ไม่มี retry อัตโนมัติ รายการ catalog ไม่ใช่สิทธิ์ของผู้ใช้ที่กำลังเข้าใช้งาน การอนุญาตยังตรวจที่ Backend ทุกคำขอ

ผู้พัฒนาคัดลอกสามไฟล์ (รวม test/rolesApi.test.js) แล้ว ผู้ช่วยเทียบ source ตรงตัวอย่าง และผู้พัฒนาส่ง Frontend tests 34/0 รวมใหม่ 11, lint 0 warnings/errors, typecheck exit 0; tests ใช้ fetch mocks ไม่ใช่ผล API จริง ส่วนหน้า /admin/roles อีกห้าไฟล์อยู่ในโครงการจริงแล้วและผ่าน Frontend 34/0/lint/typecheck/default Turbopack build ตามผลผู้พัฒนา ผล browser จริงยืนยันตามภาพรายการครบ 6/หน้าปฏิเสธสิทธิ์ และข้อความ anonymous/Login/refresh ผ่านแล้ว ดูขอบเขตหลักฐานใน [คู่มือหน้าจอ](../history/frontend-roles-ui-20261104.md)

ก่อนทำฟอร์มเพิ่ม–ถอนให้เลือกบัญชี ต้องเพิ่มข้อมูลค้นหาบัญชีและบทบาทที่ได้รับจาก Backend ซึ่งยังไม่มี endpoint ในปัจจุบัน ขั้น UI จะใช้ธีมเดิมและรองรับ loading/empty/unauthenticated/forbidden/error ตามผล API
