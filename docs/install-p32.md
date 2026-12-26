# ติดตั้ง P32 บนเครื่องพัฒนา

## 1. เตรียมเครื่องและฐานข้อมูล

ใช้ Node.js 22.23.4, npm 10.9.9 และ PostgreSQL 18.6 ตามสภาพแวดล้อมที่โครงการใช้ แตก ZIP ลงโฟลเดอร์ที่เขียนได้ แล้วเปิด PowerShell ในโฟลเดอร์ที่มี `backend` และ `frontend` พอร์ตเริ่มต้นคือ PostgreSQL 5432, Backend 3003 และ Frontend 5173

ใช้ขั้นตอน SQL ใน [README หัวข้อ 3.3.2](../README.md#full-database) สร้าง `p32_dev` พร้อมบัญชี `p32_migrator` และ `p32_app` ตั้งรหัสผ่านแยกกัน แล้วให้ `p32_app` เชื่อมฐานได้ตามคู่มือ กรณีใช้ฐานพัฒนาที่มีอยู่ ให้ตรวจชื่อฐานและค่าตั้งก่อนรัน migrations

## 2. ติดตั้ง Backend และสร้างข้อมูลสมมติ

รันในโฟลเดอร์ `backend`

```powershell
npm.cmd ci --ignore-scripts
Copy-Item .env.example .env
Copy-Item .env.migrations.example .env.migrations
Copy-Item .env.seed.example .env.seed
```

ใช้คำสั่ง Copy-Item ครั้งแรกบนชุดที่แตกใหม่ หากมีไฟล์ค่าตั้งอยู่แล้วให้เปิดตรวจและแก้เฉพาะค่าที่ต้องใช้ จากนั้นเติมค่าต่อไปนี้

| ไฟล์ | ค่าที่ต้องตั้ง |
| --- | --- |
| `backend/.env` | ตั้งพอร์ต PostgreSQL ตามเครื่องและรหัสผ่าน `p32_app` ใช้ `P32_WEB_ORIGIN=http://localhost:5173` และตั้ง `P32_ENABLE_REPORT_SUBMISSION=true` สำหรับลองเส้นทางรายงานในเครื่อง |
| `backend/.env.mail` | ไม่บังคับ ใช้เมื่อต้องการส่งอีเมลแจ้งเตือน ดู [วิธีตั้งค่า](api/email-notifications.md) |
| `backend/.env.migrations` | ตั้งพอร์ต PostgreSQL ให้ตรงกันและใช้รหัสผ่าน `p32_migrator` |
| `backend/.env.seed` | ตั้ง `P32_ALLOW_DEV_SEED=true` และรหัสผ่านของบัญชีสมมติทั้งสี่ช่อง แต่ละรหัสต้องต่างกันและมีอย่างน้อย 15 ตัวอักษร |

สร้างค่า JWT และ CSRF คนละค่าด้วย Node.js คัดลอกสองบรรทัดไปใส่ `P32_JWT_SECRET_HEX` และ `P32_CSRF_SECRET_HEX` ใน `.env` เก็บค่าไว้บนเครื่องนี้

```powershell
node -e "const c = require('node:crypto'); for (let i = 0; i < 2; i++) console.log(c.randomBytes(32).toString('hex'))"
```

ตรวจฐาน ติดตั้ง migrations และสร้างบัญชีสมมติจากโฟลเดอร์เดิม

```powershell
npm.cmd run db:check
npm.cmd run db:migrate:check
npm.cmd run db:migrate:up
npm.cmd run db:seed:check
npm.cmd run db:seed:reports
npm.cmd start
```

## 3. Build และเปิด Frontend

เปิด PowerShell อีกหน้าต่างใน `frontend` รันจากโฟลเดอร์ที่แตกชุดติดตั้งไว้

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

เปิด [หน้า P32 บนเครื่อง](http://localhost:5173/) และเข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ใน `.env.seed` หน้าแรกจะแสดงภาพสรุปการเริ่มใช้ครั้งแรกของแต่ละบัญชีในเบราว์เซอร์ กด **เริ่มใช้งาน** เพื่อปิดภาพสรุป หรือกด **ดูคู่มือตามบทบาท** เพื่ออ่านขั้นตอนและเปิดหน้างานจริง คู่มือแบบละเอียดเปิดได้จาก **คู่มือการใช้งาน** ในเมนูหลัก

เมื่อลง migration `1794416400000` และ `1794420000000` แล้ว ให้เข้า `/courses/manage` ด้วย `course_manager_report_demo` เลือก `P32-REPORT-DEMO` และบันทึกช่วงรับรายงานให้เปิดครอบคลุมเวลาที่จะทดลองก่อน มิฉะนั้นระบบปฏิเสธการส่งทุกฉบับ ดู [ช่วงรับรายงาน](report-workflow.md#report-windows)

ตั้งแต่ migration `1794423600000` คำขอสอบต้องให้ที่ปรึกษารับรองที่ `/advisor/exam-requests` ก่อน ผู้ดูแลจึงเห็นในคิว และตั้งแต่ `1794427200000` ต้องบันทึกผลตรวจความซ้ำของฉบับนั้นก่อนลงมีสิทธิ์สอบ ดู [คำขอสอบ](api/exam-requests.md)

| บัญชีสมมติ | จุดตรวจหลังเข้าสู่ระบบ |
| --- | --- |
| `student_demo` | กดส่งรายงานโครงงาน เห็นโครงงานสมมติ `P32-REPORT-DEMO` |
| `advisor_report_demo` | เห็นเมนูตรวจรายงานสำหรับที่ปรึกษา |
| `course_manager_report_demo` | เห็นเมนูรายงานสำหรับผู้ดูแลรายวิชา |
| `admin_demo` | เห็นเมนูบัญชีและบทบาท |

ตรวจ [สถานะ API ผ่าน Next.js](http://localhost:5173/api/health) แล้วลองออกจากระบบ หากพอร์ตถูกใช้อยู่ ให้ตรวจว่าเป็น P32 ที่เปิดไว้แล้วหรือโปรแกรมอื่นก่อนจัดการโปรเซส

## ข้อมูลรายวิชาที่ใช้งานจริง

ชุดติดตั้งมีแบบฟอร์ม Word ENG.P.01–ENG.P.03 ใน `backend/assets` การนำเข้ากำหนดการ ภาพประกาศ และ PDF คู่มือของ ENGSE212 ใช้ไฟล์ต้นฉบับจากผู้ดูแลรายวิชาตาม [คู่มือ ENGSE212](api/engse212-2569-2.md) บัญชีจาก seed เป็นข้อมูลสมมติสำหรับทดสอบในเครื่อง แนวทางทดสอบและกู้คืนอยู่ใน [เอกสารตรวจรวม](phase-10-verification.md)
