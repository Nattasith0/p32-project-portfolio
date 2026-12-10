# การย้าย P32 Frontend เป็น Next.js + TypeScript

วันที่: 4 พฤศจิกายน 2569 (Asia/Bangkok)
Baseline ที่ผู้พัฒนายืนยัน: f47fbd8; frontend ก่อนหน้าอยู่ใน b3efba4

## ขอบเขต

Frontend ใช้ Next.js 16.4.5 App Router, React 19.3.1 และ TypeScript 5.9.3 แบบ strict
Backend คง Node.js + Express.js/JavaScript; ไม่มี migration ฐานข้อมูลสำหรับงานนี้
คงธีมกรมท่า–ทอง ฟอร์ม Login/Logout และสถานะบัญชีเดิม

## สิ่งที่เปลี่ยน

- แทน Vite, index.html และ src/main.jsx ด้วย src/app/layout.tsx และ src/app/page.tsx
- แปลงโค้ดแอปจาก .js/.jsx เป็น .ts/.tsx พร้อม props, User, LoginInput และ session state ที่แยกแต่ละสถานะ
- ย้าย LoginPage ไป components/auth เพราะ src/pages เป็น directory สำหรับ Next routes
- ใช้ 'use client' กับส่วนโต้ตอบและ session effect; HTML เริ่มต้นแสดง loading โดยไม่ดึงบัญชีผู้ใช้ระหว่าง build
- ให้ JSON จาก API เป็น unknown และตรวจ shape ตอน runtime ก่อนใช้งาน
- ส่ง /api/:path* ไป Express ผ่าน next.config.ts; คง URL localhost:5173 และ Backend port 3001
- เพิ่ม typecheck, เปลี่ยน build/start และให้ tsx รัน API tests เดิมกับ source TypeScript
- เก็บ .next/ และ *.tsbuildinfo นอก Git; อัปเดต lockfile พร้อมเอา dependency Vite ออก

## วิธีรัน

เปิด Backend ตาม README เดิม แล้วเปิดอีก Terminal:

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding\frontend'
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

เปิด http://localhost:5173/ หากเปิด dev server เดิมไว้ให้หยุดด้วย Ctrl+C ก่อน
Express ต้องอนุญาต origin นี้ใน P32_WEB_ORIGIN ตามค่าที่ตรวจไว้เดิม
Production local: npm.cmd run build แล้ว npm.cmd run start
P32_API_ORIGIN เป็นค่า server-only ปริยาย http://127.0.0.1:3001; เปลี่ยนค่า production แล้วต้อง build ใหม่
การติดตั้งจริงยังต้องตรวจ HTTPS/โดเมน/reverse proxy/backup ตามแผนระยะ 10

## การตรวจ

คำสั่ง Frontend: npm.cmd test, npm.cmd run typecheck, npm.cmd run lint, npm.cmd run build และ npm.cmd audit
ชุด API tests มี 23 ข้อ ครอบคลุม current user, login challenge/login, logout, JSON ผิดรูปแบบ, 401/403/429, network/abort และการไม่ส่งคำขอซ้ำ

Browser verification ใช้ Next production -> Express app และ crypto จริง (Argon2/JWT/cookie/Origin/CSRF) กับ query executor/users/sessions ในหน่วยความจำ
ตรวจ login ผิด/ถูก, ล้างรหัสผ่าน, กันกดซ้ำ, password spaces, refresh, logout, account lookup failure/retry, HttpOnly และ admin roles 401/403 รวมถึงปฏิเสธ Origin ภายนอก
ตรวจ desktop และความกว้าง 1024/768/390/320 ไม่มี horizontal overflow
การทดสอบนี้ไม่อ่าน .env และไม่เชื่อม PostgreSQL; ยังต้องให้ผู้พัฒนาลองบัญชี seed กับฐานข้อมูลจริงผ่าน Next อีกครั้งก่อนเก็บ checkpoint

หลักฐานและสำรองก่อนย้ายอยู่ใน D:/Class/Project/p32-next-migration-20261104/ โดยไม่รวมไฟล์ .env
ผลตรวจจริงหลังนำเข้าโครงการจะบันทึกท้ายเอกสารนี้

## การย้อนกลับ

ก่อน commit ใหม่สามารถคืน Frontend และเอกสารเฉพาะชุดนี้จาก baseline f47fbd8 หรือสำรองที่ระบุไว้
ตรวจและเก็บงานที่ทำภายหลังแยกก่อนคืนไฟล์เสมอ แล้วติดตั้ง lockfile ของรุ่นที่คืนด้วย npm.cmd ci
ถ้า commit การย้ายแล้ว ให้ใช้ git revert กับ commit การย้ายที่ยืนยันแล้วเพื่อเก็บประวัติ
งานนี้ไม่ได้เปลี่ยน Backend หรือฐานข้อมูล จึงไม่มีคำสั่ง rollback ฐานข้อมูล

## ผลตรวจหลังนำเข้าโครงการจริง

- Node.js 22.23.4; npm ci --ignore-scripts ติดตั้งตาม lockfile สำเร็จและ audit 0 vulnerabilities
- npm test: 23 ผ่าน / 0 ไม่ผ่าน / exit 0
- npm run typecheck (next typegen แล้ว tsc --noEmit): exit 0
- npm run lint: exit 0
- npm run build: exit 0 มีเฉพาะ route / และ /_not-found
- เปิด Next dev ชั่วคราวในโปรเจคจริงบนพอร์ตว่าง: HTML ภาษาไทย, title, initial loading และ /LoginPage 404 ผ่าน แล้วปิด process ทดสอบแล้ว
- Source Frontend ทุกไฟล์ตรง SHA256 กับชุดที่ทดสอบ browser; Backend 93 ไฟล์ตรง baseline
- npm audit ในสำเนาที่ใช้ lockfile เดียวกัน: 0 vulnerabilities
- หลักฐาน JSON: D:/Class/Project/p32-next-migration-20261104/verification.json
- เครื่องมือ Git ฝั่งผู้ช่วยรายงาน work tree error จึงไม่ได้ยืนยัน git diff --check หรือสร้าง commit; ให้ผู้พัฒนาตรวจจาก PowerShell ในโครงการ
- PostgreSQL และบัญชี seed จริงหลังย้าย: ยังไม่ได้ตรวจซ้ำ การยืนยัน browser ข้างต้นใช้ fixtures

## ผลยืนยันจากผู้พัฒนา

วันที่ 4 พฤศจิกายน 2569 ผู้พัฒนาตอบว่าใช้งานผ่านแล้ว หลังได้รับขั้นตอนเปิด Next.js และทดลอง Login/refresh/Logout ด้วยบัญชีเดิม การยืนยันนี้เป็นการทดลองใช้งานของผู้พัฒนา ส่วนผู้ช่วยไม่ได้รันสคริปต์ PostgreSQL ซ้ำ การย้ายรอเก็บ Git checkpoint

Next dev สร้าง frontend/AGENTS.md อัตโนมัติสำหรับแนวทางทำงานกับ Next.js รุ่นนี้ ให้เก็บร่วมกับ checkpoint การย้าย
