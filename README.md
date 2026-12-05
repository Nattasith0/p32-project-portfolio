# P32 — Project & Portfolio

ระบบบริหารและติดตามโครงงานนักศึกษา พร้อมแฟ้มสะสมผลงานดิจิทัล สำหรับนักศึกษาและผู้รับผิดชอบรายวิชาโครงงานวิศวกรรมซอฟต์แวร์

> **อยู่ระหว่างพัฒนาและรอทดสอบร่วมกับคู่ทีม** · ทบทวน README วันที่ **5 ธันวาคม 2569**
>
> GitHub สาขา `project-structure` เผยแพร่ชุดพื้นฐานและบัญชี/สิทธิ์ (ระยะ 1–2) พร้อมเอกสารบางรายการแล้ว ส่วนระบบเต็มในเครื่องพัฒนาไปมากกว่าชุดที่เผยแพร่ รายการที่ระบุว่า “ในเครื่อง” จึงยังทดลองไม่ได้ทั้งหมดจากการ clone GitHub และยังไม่พร้อมส่งมอบจริง

[Repository](https://github.com/Nattasith0/p32-project-portfolio) · [Issues](https://github.com/Nattasith0/p32-project-portfolio/issues) · [Trello](https://trello.com/b/2hlmppU9/p32-project-portfolio) · [เอกสาร](#documents)

<a id="overview"></a>
## 1. ภาพรวมโครงงาน

- **รหัสทีม ENGSE601:** T11 · กลุ่มโครงงาน P3.2 · รหัสทางเทคนิค P32
- **ระบบทำอะไร:** รวมข้อมูลรายวิชา การส่งและตรวจรายงานความก้าวหน้า คำขอและขั้นตอนสอบ การตรวจเล่ม และ Digital Portfolio ไว้ในระบบเดียว เก็บรุ่นเอกสาร ผลตรวจ และประวัติตามสิทธิ์ของแต่ละคน เพื่อช่วยให้นักศึกษาและอาจารย์ติดตามงานได้ต่อเนื่อง
- **ผู้ใช้หลัก:** นักศึกษาในโครงงาน อาจารย์ที่ปรึกษา และผู้ดูแลรายวิชา มีกรรมการสอบ ผู้ดูแลระบบ และนักศึกษาภายในผู้ชม Portfolio ตามสิทธิ์ของงาน
- **หน่วยงาน/ผู้ใช้เป้าหมาย:** สาขาวิศวกรรมซอฟต์แวร์และรายวิชาโครงงาน ENGSE212 ภาคเรียน 2/2569 กลุ่มนักศึกษา ที่ปรึกษา และผู้ดูแลรายวิชาเป็นกลุ่มเป้าหมายสำหรับ UAT ยังไม่ยืนยันการนัดหมายหรือผลตรวจรับ
- **สถานะตอนนี้:** ใช้ SRS 0.3 เป็นฐานพัฒนา ประวัติรายโมดูลและหน้ารวมเอกสาร ช่วงรับรายงาน (PLAN-12) รับรองคำขอสอบและผลตรวจภายนอก (PLAN-13) ประเมินทำต่อ/ตรวจเล่ม/กรอบแก้และกรณี I (PLAN-14) และ UX Focus ตรวจใน lab แล้ว งานถัดไปคือ PLAN-10 ตรวจรับหลักฐานส่งเล่มสมบูรณ์; SRS ใหม่ยังไม่เผยแพร่
- **ระบบที่ deploy แล้ว:** ยังไม่มี URL production ยืนยัน ปัจจุบันทดลองบนเครื่องพัฒนา มีเครื่องมือสำหรับ LAN แต่ยังไม่ยืนยันการทดสอบข้ามเครื่องในรอบล่าสุด; `http://localhost:5173` เป็นที่อยู่บนเครื่องที่รันระบบ

### 1.1 ขอบเขตที่มีบน GitHub แล้ว

ชุดพื้นฐานมี Next.js/Express, API health, Login/Logout, session, Origin/CSRF, หลายบทบาท การค้นหาบัญชีและจัดการบทบาท พร้อม migrations/seed และชุดทดสอบของชุดนั้น บทบาททางวิชาการที่เตรียมไว้ยังไม่เท่ากับรวมกระบวนการรายวิชาทั้งหมดแล้ว

ดู [ขอบเขตชุดเผยแพร่](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-scope.md) และ [ผลตรวจชุดพื้นฐาน](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-verification.md) ผลเดิมผูกกับชุดโค้ดที่บันทึกไว้ ไม่ใช่ผลทดสอบใหม่จากการปรับ README นี้

### 1.2 ส่วนที่พัฒนาไว้ในเครื่อง

รายการนี้อ้างขอบเขตพัฒนาจากบันทึกเดิม ไม่ใช่การรับรองว่าพัฒนาตาม SRS ล่าสุดครบหรือเชื่อมคู่ทีมจริงแล้ว

| ส่วนงาน | ความสามารถปัจจุบัน |
| --- | --- |
| บัญชีและสิทธิ์ | Login/Logout, session, Argon2id, Origin/CSRF, หลายบทบาท และประวัติการเปลี่ยนบทบาท |
| รับข้อมูลจำลอง IF01/IF02 | Preview ตรวจข้อมูล ยืนยันใน transaction เก็บรุ่นและใบรับผล ป้องกันแพ็กซ้ำ และจับคู่โครงงานกับรายวิชา |
| รายงานความก้าวหน้า | รายงาน 3 รอบ ส่งแก้เป็นรุ่นใหม่ รับรอง PDF ประวัติทุกฉบับ และช่วงรับตามเวลาไทย งานค้างใช้ช่วงรับภายหลังโดยคงรอบต้นทาง หลังปิดรอบ 3 ใช้ข้อยกเว้นรายกรณี |
| ข้อมูลรายวิชา | ประกาศพร้อมรูป ปฏิทิน กำหนดส่ง คู่มือ และเอกสาร/แบบฟอร์มตามรายวิชาและภาคเรียน |
| คำขอและสอบ | ที่ปรึกษาประเมินทำต่อและบันทึกข้อยกเว้น รับรองคำขอสอบพร้อม PDF ลงนาม ผู้ดูแลบันทึกผลตรวจภายนอกตรงฉบับก่อนให้สิทธิ์สอบ รวมกำหนดสอบ กรรมการ ผลสอบ และประวัติฉบับแก้ |
| ตรวจเล่มและกรณีพิเศษ | เช็กลิสต์ 5 หมวดพร้อมรุ่น รับรองเล่มและอนุมัติเข้าเล่ม กรอบแก้ปกติ 14 วันจากวันประกาศผล และวันเริ่ม/ครบกำหนด I ตามเอกสารอนุมัติ |
| Portfolio ของเจ้าของ | จัดการโปรไฟล์ ผลงาน ทักษะ PDF แนบ ตัวเลือกแสดง/แชร์ และดูตัวอย่างส่วนตัว |
| ส่งข้อมูลจำลอง IF03 | สร้างแพ็กและตรวจการส่งซ้ำกับผู้รับจำลอง รวมกรณีรับแพ็กแล้วผู้ส่ง timeout |
| ส่วนสนับสนุน | หน้ารวมเอกสารย้อนหลัง `/documents` ตามสิทธิ์ สถานะ/แจ้งเตือนรายงานในเว็บ ส่งออก XLSX/PDF และหน้าพิมพ์ ส่วน Dashboard แจ้งเตือน ส่งออก และ audit ยังมีงานทวนรวมตาม PLAN-19 |
| ส่วนติดต่อผู้ใช้ | UX Focus ใช้โครงหน้าและเมนูตามพื้นที่ทำงาน รองรับมือถือ/คีย์บอร์ดและกลับเข้าสู่ระบบเมื่อ session หมด ยังเหลือทวนทุกสถานะ โปรแกรมอ่านจอ และ UAT |

ขั้น **ตรวจรับเล่มฉบับสมบูรณ์** และ **เปิด Portfolio ให้ผู้ชมอื่นเข้าถึงจริง**
ยังเป็นงานที่ต้องทำต่อ ดูแผนย่อด้านล่าง ส่วน RTM รายข้ออยู่ในเครื่องที่ `docs/requirements-traceability.md` และยังไม่เผยแพร่



<a id="next-work"></a>
### 1.3 สถานะล่าสุดและงานถัดไป — 5 ธันวาคม 2569

รหัส commit ต่อไปนี้อ้างซอร์สในเครื่องซึ่งยังไม่ push: PLAN-12 `c6ea4e8`, PLAN-13 `a0132e0`, UX Focus `47b0ac8` และ PLAN-14 `5913ddc` การอัปเดตเอกสารรอบนี้ไม่ทำให้ความสามารถเหล่านี้ติดมาจากการ clone ชุดพื้นฐาน

| ลำดับถัดไป | ขอบเขต |
| --- | --- |
| PLAN-10 | นักศึกษาส่งหลักฐานว่าเข้าเล่มและส่งให้อาจารย์แล้ว อ้างเล่มฉบับอนุมัติเดิม ผู้ดูแลตรวจรับหรือส่งกลับ พร้อมประวัติ |
| PLAN-11/18 | Portfolio ของเจ้าของและผู้ชม ใช้สถานะนักศึกษาทดสอบก่อนเชื่อมตัวตนจริง |
| PLAN-15–19 | ตรวจสายงานรวม รายงาน คำขอ สอบ แก้ เล่ม และส่วน Dashboard แจ้งเตือน ส่งออก/audit ที่ยังขาด |
| คุณภาพและเตรียมส่งมอบ | เก็บ UX ทุกสถานะ คู่มือ การติดตั้ง สำรอง–กู้คืน NFR และความปลอดภัยใน lab ก่อนทดสอบร่วม/UAT |

รอคู่ทีม: Login กลาง IF01–IF03 และสถานะนักศึกษาจริง รอรายวิชา/มหาวิทยาลัย: วันเวลาจริง การรับรองการตีความเกณฑ์ 80% แม่ข่าย นโยบายเก็บข้อมูล และผู้ร่วม UAT

ฐานพัฒนา `p32_dev` ยังไม่ได้ลง migration ใหม่ของ PLAN-14 (`1794430800000`) ต้องสำรองและตรวจสถานะก่อนติดตั้งเมื่อเจ้าของอนุญาต ผล lab ใช้ฐานแยกและข้อมูลสมมติ

<a id="team"></a>
## 2. ทีมและหน้าที่

| สมาชิก | GitHub | บทบาทในโครงงาน | ฟีเจอร์หรือโมดูลที่รับผิดชอบ | งาน V&V ที่รับผิดชอบ |
| --- | --- | --- | --- | --- |
| ณัฐสิทธิ์ มะโนชัย | [@Nattasith0](https://github.com/Nattasith0) | ออกแบบและพัฒนาระบบ | สถาปัตยกรรม ฐานข้อมูล UI/API การเชื่อมคู่ทีม แก้ข้อบกพร่องและเตรียมติดตั้ง | ทดสอบส่วนที่พัฒนา เตรียมหลักฐาน/สภาพแวดล้อม และแก้ตามผลตรวจ |
| ฐิติภัทร์ ชุ่มมา | [@thitipat0](https://github.com/thitipat0) | เอกสารและตรวจสอบคุณภาพ | ข้อกำหนด ความถูกต้องของข้อมูล SRS/RTM เอกสารออกแบบและคู่มือ | กลยุทธ์/กรณีทดสอบ ตรวจตามบทบาท บันทึกข้อบกพร่อง/หลักฐาน และประสาน UAT |

- **อาจารย์ที่ปรึกษาโครงงาน:** อาจารย์นุรักษ์ ไชยศรี ตามข้อมูลใน SRS ของทีม
- **งานร่วมกัน:** ทบทวนข้อกำหนดและผลทดสอบ ตรวจรับงาน และนำเสนอ การแบ่งงานนี้ใช้กับงานต่อจากปัจจุบัน โดยคงผู้ทำจริงของผลงานเดิม

<a id="setup"></a>
## 3. เทคโนโลยีและการรันระบบ

### 3.1 เทคโนโลยีและโครงสร้าง

| ส่วน | เทคโนโลยี |
| --- | --- |
| Frontend | Next.js 16.4.5, React 19.3.1, TypeScript 5.9.3 |
| Backend | Node.js, Express 5.3.0, JavaScript แบบ ES modules |
| ฐานข้อมูล | PostgreSQL และ migrations ด้วย node-pg-migrate |
| บัญชีและ session | Argon2id, JWT ตรวจร่วมกับ active session, cookie และ CSRF |
| การตรวจโค้ด | Node.js test runner, tsx, PGlite, Oxlint และ TypeScript |

สภาพแวดล้อมที่ใช้ตรวจ: **Windows, Node.js 22.23.4, npm 10.9.9 และ PostgreSQL 18.6**
Frontend กำหนด Node.js ขั้นต่ำ `>=22.23.4` ใน [package.json](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/frontend/package.json)
ให้ติดตั้งด้วย lockfile ของแต่ละส่วน

```text
เบราว์เซอร์ → Next.js (localhost:5173) → /api/* → Express (127.0.0.1:3001) → PostgreSQL
```

```text
.
├── backend/
│   ├── src/          API, การตรวจสิทธิ์ และกฎการทำงาน
│   ├── migrations/   โครงสร้างฐานข้อมูลและสิทธิ์
│   ├── scripts/      ตรวจฐานข้อมูล, migrations และ seed สำหรับพัฒนา
│   ├── test/         Unit และ integration tests
│   ├── examples/     แพ็กจำลอง, HTTP checks และการซ้อมกู้คืน
│   ├── assets/       แบบฟอร์มที่ระบบใช้
│   └── .env.example  โครงค่าตั้งที่เว้นรหัสผ่านและกุญแจ
├── frontend/
│   ├── src/app/      Next.js routes
│   ├── src/components/
│   ├── src/api/      ตัวเรียก API และตรวจรูปแบบคำตอบ
│   ├── public/       รูป โลโก้ และภาพคู่มือ
│   └── test/         ชุดทดสอบฝั่ง Frontend
└── docs/             แผนงาน ข้อกำหนด API และคู่มือพัฒนา
```

- **บริการภายนอก:** รอ Login กลางและ IF01–IF03 จาก P1P2/P3.1/ผู้รับ P1; ตัวเชื่อมจำลองในเครื่องยังไม่ใช่บริการจริง LINE/อีเมลยังพัก
- **สิ่งที่ต้องติดตั้ง:** Git, Node.js ตามขั้นต่ำข้างต้น, npm, PostgreSQL พร้อม `psql`; Chrome/Chromium เมื่อใช้การสร้าง PDF ในชุดพัฒนาเต็ม ไม่ได้กำหนด Docker เป็นข้อบังคับ

### 3.2 ติดตั้งและทดสอบชุดที่เผยแพร่บน GitHub

คำสั่งใช้ PowerShell บน Windows สำหรับเครื่องใหม่:

```powershell
git clone --branch project-structure git@github.com:Nattasith0/p32-project-portfolio.git
Set-Location -LiteralPath '.\p32-project-portfolio'
npm.cmd ci --prefix backend --ignore-scripts
npm.cmd ci --prefix frontend
```

ก่อนลง migrations ให้สร้างฐาน `p32_dev` และบัญชี `p32_migrator`/`p32_app` แยกกัน คัดลอก `.env.example`, `.env.migrations.example`, `.env.seed.example` เฉพาะไฟล์ที่ยังไม่มี แล้วเติมค่าบนเครื่องตาม [คู่มือติดตั้งชุดพื้นฐาน](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-setup.md) ชุดนี้ seed บัญชี admin/student; ไม่ใช้คำสั่ง seed รายงานจากชุดเต็มกับชุดพื้นฐาน

เมื่อเตรียมฐานและค่าตั้งครบแล้ว:

```powershell
npm.cmd --prefix backend run db:check
npm.cmd --prefix backend run db:migrate:check
npm.cmd --prefix backend run db:migrate:up
npm.cmd --prefix backend run db:seed:check
npm.cmd --prefix backend run db:seed
```

เปิด Backend และ Frontend คนละหน้าต่าง:

```powershell
# หน้าต่างที่ 1
npm.cmd --prefix backend run dev
```

```powershell
# หน้าต่างที่ 2
npm.cmd --prefix frontend run dev
```

เปิด [http://localhost:5173](http://localhost:5173/) และ [API health](http://localhost:5173/api/health) การตอบ health ไม่แทนการตรวจฐานข้อมูลหรือความพร้อมคู่ทีม

รันชุดทดสอบและตรวจโค้ดของชุดพื้นฐานจากราก repo:

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
```

รัน typecheck และ build ตามลำดับ ไม่รันสองคำสั่งพร้อมกันให้เขียน `.next` ชนกัน ผลทดสอบเดิมของชุดที่เผยแพร่ดูในบันทึกผลตรวจ ไม่ใช้จำนวนทดสอบเป็นเปอร์เซ็นต์ความเสร็จของโครงงาน

### 3.3 ขั้นตอนเดิมสำหรับชุดพัฒนาเต็มในเครื่อง

<details>
<summary>ขยายขั้นตอนตั้งค่า ฐานข้อมูล ทดสอบ และแก้ปัญหาของชุดเต็ม</summary>

ใช้เมื่อมีซอร์สและไฟล์ของชุดพัฒนาเต็มแล้วเท่านั้น เส้นทาง `backend/examples`, เมนูรายวิชาและคำสั่ง seed รายงานด้านล่างยังไม่ได้เผยแพร่ครบใน `project-structure` เอกสารที่แสดงเป็นพาธมีในเครื่องและรออัปขึ้น GitHub

#### 3.3.1 เริ่มใช้งานในเครื่อง

คำสั่งตัวอย่างใช้ **PowerShell บน Windows** โดยเริ่มจากโฟลเดอร์รากที่มี `backend` และ `frontend`
สำหรับเครื่องใหม่ ให้เตรียม PostgreSQL ตาม [การเตรียมฐานข้อมูล](#full-database) ก่อน
คู่มือทีละขั้นและจุดตรวจอยู่ใน คู่มือติดตั้ง (`docs/install-p32.md`)

##### 3.3.1.1 ติดตั้ง dependencies

```powershell
npm.cmd ci --prefix backend --ignore-scripts
npm.cmd ci --prefix frontend
npm.cmd ci --prefix backend/examples/scoped-authorization
```

##### 3.3.1.2 เตรียมค่าตั้งเฉพาะเครื่อง

คำสั่งนี้คัดลอกเฉพาะไฟล์ที่ยังไม่มี เพื่อคงค่าตั้งเดิมของเครื่องไว้

```powershell
foreach ($p32EnvFile in @('.env', '.env.migrations', '.env.seed')) {
    $p32EnvTarget = Join-Path 'backend' $p32EnvFile
    if (-not (Test-Path -LiteralPath $p32EnvTarget)) {
        Copy-Item -LiteralPath ($p32EnvTarget + '.example') -Destination $p32EnvTarget
    }
}
```

จากนั้นเปิดไฟล์บนเครื่องและเติมค่าที่จำเป็น:

| ไฟล์ | ค่าที่ต้องตั้ง |
| --- | --- |
| `backend/.env` | PostgreSQL ของบัญชี `p32_app`, `NODE_ENV=development`, `P32_WEB_ORIGIN=http://localhost:5173` และกุญแจ JWT/CSRF |
| `backend/.env.migrations` | PostgreSQL ของบัญชี `p32_migrator` บนฐาน `p32_dev` |
| `backend/.env.seed` | `P32_ALLOW_DEV_SEED=true` และรหัสผ่านบัญชีสมมติทั้ง 4 ช่อง แต่ละรหัสต่างกันและยาวอย่างน้อย 15 ตัวอักษร |

สร้างกุญแจ JWT และ CSRF **คนละค่า** แล้วนำไปใส่ `P32_JWT_SECRET_HEX` และ `P32_CSRF_SECRET_HEX`
ใน `backend/.env` เท่านั้น:

```powershell
node -e "const c = require('node:crypto'); for (let i = 0; i < 2; i++) console.log(c.randomBytes(32).toString('hex'))"
```

ฟีเจอร์พัฒนาต่อไปนี้ปิดไว้ในไฟล์ตัวอย่าง ต้องเปิดเองใน `backend/.env` เมื่อต้องการทดลอง:

| ค่าตั้ง | ใช้เมื่อ |
| --- | --- |
| `P32_ENABLE_REPORT_SUBMISSION=true` | ทดลองรายงาน คำขอ สอบ ตรวจเล่ม Portfolio และส่วนที่ผูกกับชุดงานนี้ในโหมด development |
| `P32_ENABLE_IMPORT_MOCK=true` | ทดลอง preview/ยืนยันแพ็ก IF01/IF02 จำลองในโหมด development |
| `P32_CHROMIUM_PATH` | ระบุ executable ของ Chromium หากต้องใช้ตำแหน่งอื่นสำหรับสร้าง PDF |

ตัวสร้าง PDF บน Windows ใช้ Chrome ที่ติดตั้งไว้ได้
รายละเอียดอยู่ใน การส่งออกและพิมพ์รายงาน (`docs/api/report-submission-export.md`)
Frontend ใช้ Backend ที่ `http://127.0.0.1:3001` เป็นค่าเริ่มต้น;
หากเปลี่ยน `P32_API_ORIGIN` สำหรับชุด build ต้อง build Frontend ใหม่

##### 3.3.1.3 ตรวจฐาน ลง migrations และสร้างข้อมูลสมมติ

รันกับฐานพัฒนาที่เตรียมไว้และตรวจชื่อบัญชี/ฐานให้ตรงก่อน:

```powershell
npm.cmd --prefix backend run db:check
npm.cmd --prefix backend run db:migrate:check
npm.cmd --prefix backend run db:migrate:up
npm.cmd --prefix backend run db:seed:check
npm.cmd --prefix backend run db:seed:reports
```

Seed ชุดนี้ใช้เฉพาะฐาน `p32_dev` ในเครื่องผ่านบัญชี `p32_migrator`
สร้างบัญชีสมมติ `admin_demo`, `student_demo`, `advisor_report_demo`
และ `course_manager_report_demo` พร้อมโครงงานสาธิต
ใช้รหัสผ่านที่ตั้งใน `.env.seed` ดู ข้อมูลทดสอบสำหรับพัฒนา (`docs/development-seed.md`)

##### 3.3.1.4 เปิดเว็บ

PowerShell หน้าต่างที่ 1 — Backend:

```powershell
npm.cmd --prefix backend run dev
```

PowerShell หน้าต่างที่ 2 — Frontend:

```powershell
npm.cmd --prefix frontend run dev
```

เปิด [http://localhost:5173](http://localhost:5173/)
หากต้องการลอง Frontend ที่ build แล้ว ให้ใช้คำสั่งต่อไปนี้แทน Frontend dev server:

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend start
```

ตรวจ Backend ผ่าน [API health ของเว็บ](http://localhost:5173/api/health)
ซึ่งยืนยันการตอบกลับของ API แต่ไม่ได้ยืนยันการเชื่อมฐานข้อมูลหรือความพร้อมของคู่ระบบ
การลงปฏิทินและเอกสาร ENGSE212 เพิ่มเติมใช้ไฟล์ต้นทางตาม คู่มือรายวิชา (`docs/api/engse212-2569-2.md`)

<a id="full-database"></a>
#### 3.3.2 เตรียมฐานข้อมูลบนเครื่องใหม่

ทำส่วนนี้เฉพาะเครื่องที่ยังไม่มีฐานและบัญชีดังกล่าว
หากมีอยู่แล้ว ให้ตรวจเจ้าของและค่าตั้งเดิมก่อน ไม่ต้องสร้างซ้ำ

เปิด `psql` ด้วยบัญชีผู้ดูแล PostgreSQL; หากคำสั่งไม่อยู่ใน PATH ให้เรียก `psql.exe`
จากโฟลเดอร์ติดตั้ง PostgreSQL ของเครื่อง:

```powershell
psql -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -W
```

สร้างบัญชีแอปและบัญชี migration แยกกัน:

```sql
CREATE ROLE p32_migrator
WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

CREATE ROLE p32_app
WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
```

ตั้งรหัสผ่านแยกกันผ่านช่องรับรหัสผ่านของ `psql`:

```text
\password p32_migrator
\password p32_app
```

รัน `CREATE DATABASE` เป็นคำสั่งแยกนอก transaction แล้วให้สิทธิ์เชื่อมต่อ:

```sql
CREATE DATABASE p32_dev
WITH OWNER = p32_migrator ENCODING = 'UTF8' TEMPLATE = template0;

REVOKE ALL ON DATABASE p32_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE p32_dev TO p32_app;
```

`p32_migrator` เป็นเจ้าของฐานและใช้รัน migrations ส่วน `p32_app` ใช้ทำงานจาก Backend
สิทธิ์ของ schema ตาราง และฟังก์ชันกำหนดผ่าน migrations
บัญชีฐานข้อมูลสองบัญชีนี้แยกจากบทบาทผู้ใช้ในเว็บ
ดูรายละเอียดใน คู่มือ migrations (`docs/migrations.md`)

#### 3.3.3 ทดสอบระบบและผลตรวจย้อนหลัง

ติดตั้ง dependencies ตามหัวข้อ 3.3.1 แล้วรันจากโฟลเดอร์ราก:

```powershell
npm.cmd --prefix backend test
node --test backend/examples/scoped-authorization/checks/*.mjs
node backend/examples/if03-export/check-delivery.js

npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
```

มีทั้ง unit tests และ integration/HTTP tests โดยใช้ข้อมูลจำลองและฐานทดสอบ
ปัจจุบันยังไม่ได้ตั้ง CI ให้ทดสอบอัตโนมัติเมื่อ push
วิธีตรวจฐานข้อมูล เบราว์เซอร์ การติดตั้ง และสำรอง–กู้คืนอยู่ใน คู่มือตรวจรวม (`docs/phase-10-verification.md`)

##### ผลตรวจที่บันทึกไว้เมื่อ 24 พฤศจิกายน 2569

อ้างอิงซอร์สก่อนปรับ README ที่ commit `55e6804`:

| ชุดตรวจ | ผล |
| --- | --- |
| Backend | 541 ผ่าน · ไม่ผ่าน 0 · ข้าม 0 |
| HTTP/ขอบเขตสิทธิ์และกระบวนการ | 54 ผ่าน · ไม่ผ่าน 0 · ข้าม 0 |
| Frontend | 68 ผ่าน · ไม่ผ่าน 0 · ข้าม 0 |
| Lint / TypeScript / production build | คำสั่งตรวจผ่านในชุดซอร์สสำเนาที่ใช้ทดสอบ |
| Chrome | 31 จุดผ่านในเส้นทางที่ตรวจ รวมรายงานสามบทบาท และขนาด 390/1366 px |
| PostgreSQL แยกสำหรับซ้อมกู้คืน | Native workflow 38 ข้อผ่าน; กู้คืนและเทียบ 42 ตาราง 176 แถว และไบนารี 66 ค่าตรงกัน |
| IF03 mock | Timeout หลังผู้รับรับแพ็ก; ส่งซ้ำได้ replay และใบรับผลเดิม จำนวนแพ็กที่รับเป็น 1 |

Backend + HTTP + Frontend รวม **663 ข้อ**
การตรวจ native workflow ใช้เส้นทางซ้ำกับชุดข้อมูลทดสอบ จึงไม่บวกเป็นกรณีอิสระเพิ่ม
ผลเหล่านี้ไม่แทนผลเชื่อมคู่ระบบจริง การวัดประสิทธิภาพตาม NFR03 หรือการทดสอบกับผู้ใช้ตัวแทนตาม NFR04

#### 3.3.4 ปัญหาที่พบบ่อยระหว่างเปิดในเครื่อง

| อาการ | จุดที่ควรตรวจ |
| --- | --- |
| PowerShell บล็อก `npm.ps1` | ใช้ `npm.cmd` ตามคำสั่งในคู่มือ |
| `EADDRINUSE` ที่ 5173 หรือ 3001 | ตรวจว่าเปิด P32 ค้างไว้หรือมีโปรแกรมอื่นใช้พอร์ต ก่อนหยุดโปรเซส |
| แจ้งค่าฐานข้อมูลหรือกุญแจไม่ครบ | ตรวจไฟล์ค่าตั้งของ Backend และกุญแจ JWT/CSRF ที่สร้างบนเครื่อง |
| เข้าเว็บได้แต่ไม่เห็นเมนูงาน | ตรวจ migrations, seed, บทบาท/การมอบหมาย และ `P32_ENABLE_REPORT_SUBMISSION` ในโหมด development |
| เปิดหน้า import จำลองไม่ได้ | ตรวจบทบาทผู้ดูแลระบบและ `P32_ENABLE_IMPORT_MOCK` |
| ส่งออก PDF ไม่สำเร็จ | ตรวจ Chrome/Chromium และ `P32_CHROMIUM_PATH` ตามคู่มือส่งออก |

</details>

<a id="documents"></a>
## 4. เอกสารของโครงงาน

ลิงก์ที่คลิกได้ด้านล่างตรวจพบใน GitHub สาขา `project-structure` แล้ว ณ วันที่ทบทวน ส่วนไฟล์ที่ยังไม่เผยแพร่แสดงเป็นพาธและสถานะ ไม่ถือว่าสร้างไฟล์หรือส่งงานแล้วจากการระบุใน README

| เอกสาร | ไฟล์/ตำแหน่ง | ฉบับหรือสถานะ |
| --- | --- | --- |
| แบบเสนอโครงงาน | [docs/srs/proposal.pdf](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/srs/proposal.pdf) | SE02 ฉบับลงนาม มีบน GitHub |
| SRS และ RTM | `docs/srs/SRS-T11.docx` และ `.pdf` เป็นตำแหน่งส่ง; RTM พัฒนา `docs/requirements-traceability.md` | SRS 0.3 อยู่ในโฟลเดอร์เอกสารนอก repo; ยังไม่เผยแพร่ชุด D07/ฉบับฐาน 1.0 ต้องตรวจชุดปัจจุบันก่อนส่ง |
| เอกสารออกแบบ | ตำแหน่งส่งตามรายวิชา `docs/design/` | ยังไม่เผยแพร่ชุดเอกสารออกแบบฉบับตรวจรับ แผนภาพที่มีต้องทวนกับระบบล่าสุด |
| V&V Profile | [docs/vv/00-vv-profile.md](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/vv/00-vv-profile.md) | ฉบับปรับปรุงข้อมูล ณ 5 ธ.ค. 2569 แยกสถานะในเครื่องกับชุดเผยแพร่ |
| ใบงานครั้งที่ 1 | [docs/vv/01-case-analysis.pdf](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/vv/01-case-analysis.pdf) | มีบน GitHub |
| V&V Strategy | [docs/vv/02-vv-strategy.md](docs/vv/02-vv-strategy.md) | 1.0 ฉบับร่างทบทวน 2 ธ.ค. 2569; ระดับความสำคัญ/coverage เป็นข้อเสนอ ยังไม่ใช่ผลวัดหรือการอนุมัติ |
| จุดตรวจ CP1–CP5 | [พื้นที่ V&V](https://github.com/Nattasith0/p32-project-portfolio/tree/project-structure/docs/vv); ตำแหน่งชิ้นงาน `docs/vv/cp1/` ถึง `cp5/` | ทยอยจัดทำตามกำหนด ยังไม่ถือว่ามีชิ้นงานครบ |
| ขอบเขตชุดโค้ดที่เผยแพร่ | [foundation-scope.md](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-scope.md) | ชุดพื้นฐานและบัญชี/สิทธิ์ |
| ติดตั้ง/ผลตรวจชุดที่เผยแพร่ | [foundation-setup.md](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-setup.md) · [foundation-verification.md](https://github.com/Nattasith0/p32-project-portfolio/blob/project-structure/docs/foundation-verification.md) | คู่มือและหลักฐานเฉพาะชุดนั้น |
| ลำดับพัฒนา | [สถานะล่าสุดและงานถัดไป](#next-work) | แผนย่อสำหรับชุดเผยแพร่; แผนละเอียดอยู่ในเครื่อง |

ชุดเอกสารรอบวันที่ 5 ธันวาคม 2569 อัปเดตเฉพาะ README, V&V Profile และดัชนี V&V รวม 3 ไฟล์ ไม่เพิ่ม SRS/RTM โค้ดระบบเต็มหรือ migrations ข้อเสนอ SE02 และไฟล์ V&V เดิมอื่นคงอยู่ ดู [รายการไฟล์ V&V](docs/vv/README.md)

ผลตรวจซ้ำก่อน checkpoint PLAN-14 วันที่ 5 ธันวาคม 2569: Backend 542/542, HTTP/PGlite ผ่าน 102 ล้ม 0 ข้าม 4 (ต้องใช้ PostgreSQL หลาย connection), Frontend 160/160, lint exit 0 มี warning เดิม 4 รายการ และ IF03 exit 0 รอบพัฒนา PLAN-14 มีผล PostgreSQL แยก 79/79 พร้อมกู้คืน 52 ตาราง และ Edge บันทึกไว้ ผลทั้งหมดเป็นของซอร์สในเครื่องที่บันทึกใน `5913ddc` ไม่ใช่จำนวน tests ของชุดพื้นฐานบน GitHub และไม่แทน UAT หรือข้อมูลคู่ทีมจริง

### 4.1 เอกสารประกอบของชุดพัฒนาเต็มในเครื่อง

| ต้องการดู | เอกสาร |
| --- | --- |
| เริ่มพัฒนาต่อและเตรียมเชื่อมระบบ | คู่มือนักพัฒนา (`docs/developer-guide.md`) |
| เอกสาร แผน และงานคงเหลือ | หน้าเอกสาร (`docs/README.md`; ในเครื่อง ยังไม่เผยแพร่) · เช็กลิสต์หลัก (`docs/remaining-work-checklist.md`; ในเครื่อง ยังไม่เผยแพร่) · ลำดับพัฒนา (`docs/development-roadmap.md`; ในเครื่อง ยังไม่เผยแพร่) · ผลตรวจ (`docs/progress.md`; ในเครื่อง ยังไม่เผยแพร่) |
| ข้อกำหนดและหลักฐาน | RTM (`docs/requirements-traceability.md`) · ผลและวิธีตรวจระยะ 10 (`docs/phase-10-verification.md`) |
| สิทธิ์และบัญชี | ตารางสิทธิ์ (`docs/permission-matrix.md`) · บัญชีและ session (`docs/auth.md`) · แผน Login กลาง (`docs/central-login-plan.md`) |
| การเชื่อมต่อคู่ทีม | ร่างสัญญา IF01–IF03 (`docs/integration/contracts.md`) · การจับคู่รายวิชา (`docs/integration/course-offering-mapping.md`) |
| ทดลองใช้งาน | บทสาธิตรายงาน (`docs/demo-p32.md`) · ขั้นตอนรายงาน (`docs/report-workflow.md`) · Portfolio (`docs/api/portfolio.md`) |
| ข้อมูลรายวิชา | ENGSE212 ภาคเรียน 2/2569 (`docs/api/engse212-2569-2.md`) |
| ติดตั้งและดูแล | คู่มือติดตั้ง (`docs/install-p32.md`) · migrations (`docs/migrations.md`) · development seed (`docs/development-seed.md`) |

แหล่งอ้างอิงขอบเขตคือข้อเสนอ SE02 ฉบับลงนาม รายละเอียดสอบกลับอยู่ใน RTM
ส่วนแบบฟอร์มและเอกสารที่ผู้ใช้ส่งให้ดูตามคู่มือรายวิชา
ประวัติ checkpoint และผลตรวจเดิมเก็บในเอกสารแผนงานและคู่มือเฉพาะส่วน

<a id="collaboration"></a>
## 5. การทำงานร่วมกันและการแจ้งข้อบกพร่อง

- **branch หลักบน GitHub:** `project-structure` ตาม default branch ของ repository โครงสร้างรากใช้ `backend/`, `frontend/`, `docs/` ตามเดิม
- **วิธีรวมโค้ดที่เสนอใช้ต่อไป:** แยก branch ตามงาน เปิด pull request ให้เพื่อนทวนข้อกำหนด สิทธิ์ และผลทดสอบก่อน merge ส่วนความเข้มของงานเสี่ยงใช้ V&V Strategy ที่ทีมยืนยัน ไม่อ้างว่าตั้ง branch protection แล้ว
- **CI ทุก pull request:** ยังไม่มี workflow ที่ยืนยันว่ารันอัตโนมัติในชุดเผยแพร่ ใช้คำสั่งตรวจในหัวข้อ 3 ก่อน ส่วนการตั้ง CI เป็นงานตามแผน
- **แจ้งข้อบกพร่อง:** เปิด [GitHub Issues](https://github.com/Nattasith0/p32-project-portfolio/issues) ระบุข้อกำหนด/รุ่นโค้ด สภาพแวดล้อม ขั้นตอน ผลคาดหวัง ผลจริงและหลักฐานสมมติ ติด `type:defect` และ severity เพียงหนึ่งป้าย: `severity:critical`, `severity:major` หรือ `severity:minor` ตรวจว่ามีป้ายชื่อครบก่อนใช้ ไม่ถือว่าตั้งป้ายบน GitHub แล้วจากไฟล์ตั้งค่าในเครื่อง
- **รุ่นเอกสาร:** ใช้ tag เช่น `srs-v1.0` เมื่อฉบับนั้นผ่านทบทวนและผู้ใช้สั่งเผยแพร่ ไม่ใช้ tag ฉบับฐาน 1.0 แทนร่าง 0.3 และไม่เปลี่ยน tag เดิมเพื่อกลบประวัติ
- **การเผยแพร่:** อัปเป็นชุดที่ตรวจแล้วตามที่ตกลง การแก้ README นี้ยังไม่รวมการ commit/push ซอร์สหรือเอกสารอื่น

### 5.1 ข้อมูลและไฟล์ที่เก็บใน Git

เก็บซอร์ส lockfile migrations ชุดทดสอบ ข้อมูลสมมติ ทรัพยากรที่ระบบใช้
และไฟล์ `.env.example` ที่เว้นรหัสผ่าน/กุญแจไว้

ค่าตั้งจริง `.env`, `.env.migrations`, `.env.seed`, `node_modules`, `.next`,
แคช TypeScript, logs, uploads และ backups ให้เก็บนอก Git
ใช้ข้อมูลสมมติสำหรับตัวอย่างและการสาธิต ส่วนเอกสารผู้ใช้จริงหรือไฟล์ลงนามจริง
ต้องจัดการผ่านพื้นที่และสิทธิ์ของระบบ
