# P32 Frontend

Next.js App Router + React + TypeScript (strict) สำหรับ P32
Backend แยกเป็น Node.js + Express.js; การตรวจสิทธิ์และ PostgreSQL อยู่ฝั่ง Backend

## เริ่มพัฒนา

ใช้ Node.js 22.23.4 ขึ้นไป เปิด Express จากโฟลเดอร์ backend ก่อน แล้วรันใน frontend:

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

เปิด http://localhost:5173 โดย Backend ต้องตั้ง P32_WEB_ORIGIN=http://localhost:5173
`dev` และ `start` เริ่มผ่าน `server.mjs` ซึ่งส่งที่อยู่ของผู้ใช้ให้ Backend ใช้จำกัดการเข้าสู่ระบบ เรียก `next dev` หรือ `next start` ตรงๆ จะไม่ยอมเริ่ม ([เหตุผล](../docs/auth.md))
หากพอร์ตไม่ว่างให้หยุด dev server เดิมก่อน อย่าเปลี่ยนพอร์ตโดยไม่ปรับ Origin ของ Backend

## ตรวจโค้ดและสร้างเว็บ

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

ทดสอบ production บนเครื่องตนเองด้วย npm.cmd run start หลัง build
ผล build อยู่ใน .next/ ไม่ต้องเก็บใน Git และไม่ใช้ vite preview หรือโฟลเดอร์ dist
ชุด API tests เดิมคงเป็น JavaScript fixtures และใช้ tsx โหลดโมดูล TypeScript ที่กำลังทดสอบ
TypeScript ตรวจ source ของแอปและ next.config.ts แบบ strict; lint และ tests เป็นคนละขั้น

## โครงสร้าง

- src/app/layout.tsx: HTML ภาษาไทย, metadata และ global CSS
- src/app/page.tsx: route หน้าแรก
- src/App.tsx: Client Component จัดสถานะบัญชีและประกอบหน้าจอ
- src/types/auth.ts: User, LoginInput และสถานะ session ที่จำกัดค่าถูกต้อง
- src/components/layout/: แถบเมนู พื้นที่ทำงานตามบทบาท และหน้าแรก
- src/components/ui/: ชิ้นส่วนร่วม เช่น Kit, FileDrop, Steps และ TaskHero
- src/components/<ชื่องาน>/: หน้าของแต่ละโมดูล เช่น reports, exam-requests, signature, imports และ auth
- src/assets/fonts/: ฟอนต์ IBM Plex Sans Thai
- server.mjs: ตัวเริ่มหน้าเว็บของ dev และ start
- src/api/: ตรวจข้อมูล JSON จาก Express ก่อนคืนผลที่ UI ใช้ได้
- next.config.ts: ส่ง /api/:path* ไป Express ผ่าน rewrites

Component จัดหน้าไม่วางใน src/pages เพราะ Next.js ใช้โฟลเดอร์นั้นสร้าง routes อัตโนมัติ
เพิ่มหน้าจอใหม่ใน src/app ตาม App Router และเก็บ component ที่ใช้ร่วมกันใน src/components

## การเชื่อมต่อและความปลอดภัย

Browser เรียก /api ผ่าน origin ของ Frontend; Next ส่งต่อไป http://127.0.0.1:3003 โดยปริยาย
P32_API_ORIGIN เป็นค่าฝั่ง server สำหรับเปลี่ยนปลายทาง Express: ใส่เป็น canonical HTTP(S) origin ไม่มี path/credentials/query
หากเปลี่ยนค่านี้ให้ restart dev server; สำหรับ production ต้องกำหนดก่อน build และใช้ค่าเดียวกันตอน start
ห้ามเพิ่ม Route Handler ใต้ app/api ทับเส้นทางที่ส่งต่อให้ Express โดยไม่ทบทวน contract

Cookie/session/Origin/CSRF/roles ยังตรวจที่ Express; JWT ไม่เก็บใน localStorage และไม่ส่งใน HTML ของหน้าเว็บ
การเรียกบัญชีอยู่ฝั่ง browser และใช้ no-store; อย่าเปลี่ยนไป cache ข้อมูลผู้ใช้รวมกันบน server
อย่าคัดลอก backend/.env มา Frontend หรือใช้ NEXT_PUBLIC_* กับกุญแจ รหัสผ่าน หรือค่าฐานข้อมูล
TypeScript ไม่ทดแทน runtime validation ของข้อมูลจาก API

รายละเอียดการย้ายและวิธีทดสอบดู ../docs/history/frontend-next-migration-20261104.md
