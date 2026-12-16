# CI ของ P32 (PLAN-36 / D09)

ไฟล์ workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) รันทุก pull request และทุก push เข้า `project-structure` บน Windows ด้วย Node 22.23.4 ใช้ fixture ในโค้ด ไม่มี secret

| job | ตรวจอะไร |
| --- | --- |
| `lint` | `oxlint` ของ Frontend ([ค่าตั้ง](../frontend/.oxlintrc.json)) และ Backend ([ค่าตั้ง](../backend/.oxlintrc.json)) |
| `backend-test` | test ของ Backend, ชุดสิทธิ์และขั้นตอนงานบน PGlite, ตัวตรวจ IF03 |
| `frontend` | test, typecheck แล้วจึง build |

job ไม่ผ่านเมื่อมี error ส่วน warning เดิมของ Frontend ยังไม่ทำให้ตก

## คำสั่ง lint ของ Backend ในเครื่อง

รันจากโฟลเดอร์หลัก หลัง `npm ci` ใน `frontend/`

```powershell
frontend\node_modules\.bin\oxlint.cmd -c backend/.oxlintrc.json backend/src backend/scripts backend/test backend/migrations backend/examples --ignore-pattern "**/node_modules/**"
```

## ยังไม่ครอบคลุม

- กู้คืนและกรณีหลาย connection บน PostgreSQL จริง (`backend/examples/restore-drill/check.mjs`) รันในเครื่อง
- ตรวจหน้าจอในเบราว์เซอร์ และ `npm audit`
- กฎ `complexity` และ `max-depth` ยังไม่เปิด เพราะโค้ดเดิมต้องแยกฟังก์ชันก่อน (PLAN-21)

## กติกาทีม

ดูหัวข้อ 5 ใน [README](../README.md)
