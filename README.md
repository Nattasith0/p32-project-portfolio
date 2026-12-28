# P32 — Project & Portfolio

ระบบบริหารและติดตามโครงงานนักศึกษา พร้อมแฟ้มสะสมผลงานดิจิทัล สำหรับนักศึกษาและผู้รับผิดชอบรายวิชาโครงงานวิศวกรรมซอฟต์แวร์

> **ระบบพัฒนาและตรวจในห้องทดลองแล้ว ยังรอเชื่อมคู่ทีมและทดสอบกับผู้ใช้จริง** · ทบทวน README วันที่ **25 ธันวาคม 2569**
>
> สาขา `project-structure` มีซอร์สของระบบทั้งชุด (Frontend, Backend, migrations, ชุดทดสอบ และเอกสาร) ใช้ข้อมูลสมมติ ยังไม่พร้อมส่งมอบหรือใช้งานจริง

[Repository](https://github.com/Nattasith0/p32-project-portfolio) · [Issues](https://github.com/Nattasith0/p32-project-portfolio/issues) · [Trello](https://trello.com/b/2hlmppU9/p32-project-portfolio) · [เอกสาร](#documents)

## ภาพหน้าจอ

หน้าจอจากระบบทดลอง ใช้ข้อมูลสมมติ

![หน้างานของฉันของนักศึกษา](docs/design/ux-02/after/student_c-home-d.png)

![หน้าส่งรายงานโครงงาน](docs/design/ux-02/after/student_c-student-reports-d.png)

![หน้าตรวจรายงานของที่ปรึกษา](docs/design/ux-02/after/advisor-review-d.png)

<a id="overview"></a>
## 1. ภาพรวมโครงงาน

- **รหัสทีม ENGSE601:** T11 · กลุ่มโครงงาน P3.2 · รหัสทางเทคนิค P32
- **ระบบทำอะไร:** รวมข้อมูลรายวิชา การส่งและตรวจรายงานความก้าวหน้า คำขอและขั้นตอนสอบ การตรวจเล่ม และ Digital Portfolio ไว้ในระบบเดียว เก็บรุ่นเอกสาร ผลตรวจ และประวัติตามสิทธิ์ของแต่ละคน เพื่อช่วยให้นักศึกษาและอาจารย์ติดตามงานได้ต่อเนื่อง
- **ผู้ใช้หลัก:** นักศึกษาในโครงงาน อาจารย์ที่ปรึกษา และผู้ดูแลรายวิชา มีกรรมการสอบ ผู้ดูแลระบบ และนักศึกษาภายในผู้ชม Portfolio ตามสิทธิ์ของงาน
- **หน่วยงาน/ผู้ใช้เป้าหมาย:** สาขาวิศวกรรมซอฟต์แวร์และรายวิชาโครงงาน ENGSE212 ภาคเรียน 2/2569 กลุ่มนักศึกษา ที่ปรึกษา และผู้ดูแลรายวิชาเป็นกลุ่มเป้าหมายสำหรับ UAT ยังไม่ยืนยันการนัดหมายหรือผลตรวจรับ
- **สถานะตอนนี้:** ใช้ [SRS ฉบับ 1.2](docs/srs/SRS-T11.pdf) (28/12/2569) เป็นฐานข้อกำหนด ฟังก์ชันหลักพัฒนาและตรวจใน lab แล้ว งานที่เหลือเป็นการเก็บคุณภาพ การติดตั้ง และการเชื่อม/ทดสอบกับคู่ทีมและผู้ใช้
- **ระบบที่ deploy แล้ว:** ยังไม่มี URL production ปัจจุบันทดลองบนเครื่องพัฒนา มีเครื่องมือสำหรับ LAN แต่ยังไม่ยืนยันการทดสอบข้ามเครื่องในรอบล่าสุด; `http://localhost:5173` เป็นที่อยู่บนเครื่องที่รันระบบ

### 1.1 ความสามารถที่มีในระบบ

| ส่วนงาน | ความสามารถปัจจุบัน |
| --- | --- |
| บัญชีและสิทธิ์ | Login/Logout, session, Argon2id, Origin/CSRF, หลายบทบาท จัดการบทบาท โปรไฟล์บัญชี และจำกัดการเข้าสู่ระบบแยกตามผู้ใช้ |
| ความเป็นส่วนตัว | ประกาศที่ต้องรับทราบหลังเข้าสู่ระบบ (ฉบับร่าง) และความยินยอมที่ถอนได้สำหรับรูปโปรไฟล์ การแชร์ Portfolio และรูปลายเซ็น |
| รับข้อมูล IF01/IF02 | รับแพ็ก JSON ตามซองกลางรุ่น 1.0 ตรวจและบอกจุดผิดก่อนยืนยัน แล้วสร้างหรือปรับรายวิชา โครงงาน สมาชิก และที่ปรึกษาจริง ส่งซ้ำแล้วไม่เกิดรายการซ้ำ คนที่ยังไม่มีบัญชีรอจับคู่ ([กติกา](docs/api/data-imports.md)) ระบบต้นทางส่งทาง API ด้วย X-API-Key ได้ โดยรอคนตรวจก่อนเสมอ ([กติกา](docs/api/partner-imports.md)) |
| ลายเซ็นที่ปรึกษา | ลงลายเซ็นใน ENG.P.01 และ ENG.P.03 พร้อมยืนยันรหัสผ่าน ได้สำเนา PDF ที่มีรหัสอ้างอิงโดยไม่แก้ต้นฉบับ หรือแนบ PDF ที่เซ็นเองได้ ([กติกา](docs/api/signature.md)) |
| รายงานความก้าวหน้า | 3 รอบ ส่งแก้เป็นรุ่นใหม่ ที่ปรึกษารับรองพร้อม PDF ผู้ดูแลตรวจ ช่วงรับตามเวลาไทย งานค้างใช้ช่วงรับภายหลังโดยคงรอบต้นทาง และข้อยกเว้นหลังปิดรอบ 3 |
| ข้อมูลรายวิชา | ประกาศพร้อมรูป ปฏิทิน กำหนดส่ง และเอกสาร/แบบฟอร์มตามรายวิชาและภาคเรียน |
| คำขอและสอบ | คำขอทำต่อพร้อมผลประเมินของที่ปรึกษา คำขอสอบที่ที่ปรึกษารับรอง ผลตรวจความซ้ำภายนอก กำหนดสอบ กรรมการ ผลสอบ และการแก้หลังสอบ |
| เล่มและกรณีพิเศษ | เช็กลิสต์ 5 หมวดพร้อมรุ่น อนุมัติเข้าเล่ม ตรวจรับหลักฐานส่งเล่ม และกรณีพิเศษรวมช่วง I ตามเอกสารอนุมัติ ผู้รับมอบบันทึกหมดสิทธิ์เมื่อถูกถอนจากโครงงาน |
| Portfolio | เจ้าของจัดผลงาน ทักษะ ไฟล์แนบ และการแชร์ ฝั่งผู้ชมเปิดได้ตามที่เจ้าของอนุญาต โดยใช้สถานะนักศึกษาจำลอง |
| ภาพรวมและติดตาม | การ์ดสถานะงานของนักศึกษา คิว “รอคุณ” หน้าทุกกลุ่มของที่ปรึกษา/ผู้ดูแล แจ้งเตือนรายงานในเว็บ และอีเมลเมื่อรายงาน คำขอ การสอบ หรือเล่มมีความคืบหน้า (ผู้ใช้เปิดรับเอง ลองส่งผ่าน Gmail จริงเข้ากล่องทดลองแล้ว) |
| ประวัติและส่งออก | หน้ารวมเอกสารย้อนหลัง `/documents` ตามสิทธิ์ ส่งออก XLSX/PDF และหน้าพิมพ์ |
| ผู้ดูแลระบบ | บันทึกข้อผิดพลาด การเข้าสู่ระบบ และการเปลี่ยนบทบาท |
| ส่งผลให้ P1P2 (IF03) | ผู้ดูแลรายวิชาเตรียมแพ็กจากหลักฐานที่รับรองแล้ว ส่งผ่าน API หรือดาวน์โหลดไฟล์ ส่งซ้ำแล้วไม่ถูกรับซ้ำ และแสดงว่ารับแล้วเมื่อใบรับผลตรงกับแพ็ก ทดสอบกับ P1P2 จำลอง ([กติกา](docs/api/data-exports.md)) |

ข้อจำกัดสำคัญ: โมดูลงานของโครงงานเปิดเฉพาะโหมด development เมื่อตั้ง `P32_ENABLE_REPORT_SUBMISSION=true` ยังไม่เคยรับไฟล์จริงจากคู่ทีม และสถานะนักศึกษายังเป็นข้อมูลจำลอง

<a id="next-work"></a>
### 1.2 สถานะล่าสุดและงานถัดไป — 25 ธันวาคม 2569

| ช่วง | งาน | เงื่อนไข |
| --- | --- | --- |
| 2 เชื่อมคู่ทีม | ปรับรหัสบุคคลและช่องทางส่ง ทดสอบ IF01–IF03 ร่วมกัน · Login กลาง | รอข้อตกลงและไฟล์ตัวอย่างจริงจากคู่ทีม |
| 3 ก่อนใช้งานจริง | โหมดติดตั้งจริง HTTPS สำรอง–กู้คืน (PLAN-23–25) · ตรวจความลับและข้อมูลส่วนบุคคล (PLAN-08–09) · ความเร็ว บริการล่ม และทดสอบโจมตี/โหลดใน lab (PLAN-26–32) | แม่ข่ายและนโยบายเก็บข้อมูลรอมหาวิทยาลัย |
| 4 ตรวจรับ | แก้จากผลทดสอบ 202 กรณี · ผู้ใช้จริงอย่างน้อย 3 คน · คู่มือแยกบทบาทและเอกสารส่งมอบ (PLAN-21–22, 33–47) | ผู้ร่วม UAT |

กำหนดส่งเอกสารรายวิชา: CP2 Master Test Plan (27 ธ.ค.) · D08-B SDD ฉบับเต็มและ SRS 1.2 (29 ธ.ค.) · D10 ชุด test case (5 ม.ค.)

เสร็จล่าสุดใน lab: ประกาศความเป็นส่วนตัวและความยินยอม ลายเซ็นที่ปรึกษา แจ้งเตือนทางอีเมลและ LINE (ตัวจำลอง) ครบทุกเหตุการณ์ จำกัดการเข้าสู่ระบบแยกตามผู้ใช้ หน้าเว็บใหม่ทั้งระบบ ทดสอบทั้งระบบรอบที่ 1 รับข้อมูล IF01/IF02 เข้าเป็นรายวิชาและโครงงานจริงทั้งจากไฟล์และ API และส่ง IF03 ไปผู้รับจำลอง

รอผู้อื่น: Login กลาง ข้อตกลง IF01–IF03 และสถานะนักศึกษาจริงจากคู่ทีม · วันเวลาจริง การรับรองเกณฑ์ 80% การยอมรับรูปลายเซ็น แม่ข่าย และนโยบายเก็บข้อมูลจากรายวิชา/มหาวิทยาลัย

สถานะรายข้อดู [เช็กลิสต์หลัก](docs/remaining-work-checklist.md) และ [ลำดับพัฒนา](docs/development-roadmap.md)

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
เบราว์เซอร์ → Next.js (localhost:5173) → /api/* → Express (127.0.0.1:3003) → PostgreSQL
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
├── scripts/          เครื่องมือเปิดทดลองผ่าน LAN
└── docs/             แผนงาน ข้อกำหนด API และคู่มือพัฒนา
```

- **บริการภายนอก:** รอ Login กลางและ IF01–IF03 จาก P1P2/P3.1/ผู้รับ P1; การรับ IF01/IF02 ใช้ไฟล์ตัวอย่างสมมติ และ IF03 ส่งไปผู้รับจำลอง อีเมลส่งผ่าน Gmail เมื่อตั้งค่าในเครื่อง ส่วน LINE ใช้ตัวจำลองในเครื่อง ยังไม่ส่งจริง
- **สิ่งที่ต้องติดตั้ง:** Git, Node.js ตามขั้นต่ำข้างต้น, npm, PostgreSQL พร้อม `psql`; Chrome/Chromium เมื่อใช้การสร้าง PDF ในชุดพัฒนาเต็ม ไม่ได้กำหนด Docker เป็นข้อบังคับ

### 3.2 เริ่มใช้งานในเครื่อง

คำสั่งตัวอย่างใช้ **PowerShell บน Windows** โดยเริ่มจากโฟลเดอร์รากที่มี `backend` และ `frontend`
สำหรับเครื่องใหม่ ให้เตรียม PostgreSQL ตาม [การเตรียมฐานข้อมูล](#full-database) ก่อน
คู่มือทีละขั้นและจุดตรวจอยู่ใน [คู่มือติดตั้ง](docs/install-p32.md)

#### 3.2.1 รับโค้ดและติดตั้ง dependencies

```powershell
git clone --branch project-structure git@github.com:Nattasith0/p32-project-portfolio.git
Set-Location -LiteralPath '.\p32-project-portfolio'
npm.cmd ci --prefix backend --ignore-scripts
npm.cmd ci --prefix frontend
npm.cmd ci --prefix backend/examples/scoped-authorization
```

#### 3.2.2 เตรียมค่าตั้งเฉพาะเครื่อง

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
| `P32_ENABLE_REPORT_SUBMISSION=true` | ทดลองรายงาน คำขอ สอบ ตรวจเล่ม Portfolio การนำเข้า IF01/IF02 และส่วนที่ผูกกับชุดงานนี้ในโหมด development |
| `P32_ENABLE_IMPORT_MOCK=true` | หน้าทดลองเดิม `/admin/imports` ซึ่งเก็บเฉพาะประวัติจำลอง ไม่สร้างโครงงาน |
| `P32_CHROMIUM_PATH` | ระบุ executable ของ Chromium หากต้องใช้ตำแหน่งอื่นสำหรับสร้าง PDF |

อีเมลแจ้งเตือนตั้งค่าแยกใน `backend/.env.mail` ไม่มีไฟล์นี้ระบบทำงานปกติโดยไม่ส่งอีเมล
ดู [วิธีตั้งค่า](docs/api/email-notifications.md)

ตัวสร้าง PDF บน Windows ใช้ Chrome ที่ติดตั้งไว้ได้
รายละเอียดอยู่ใน [การส่งออกและพิมพ์รายงาน](docs/api/report-submission-export.md)
Frontend ใช้ Backend ที่ `http://127.0.0.1:3003` เป็นค่าเริ่มต้น;
หากเปลี่ยน `P32_API_ORIGIN` สำหรับชุด build ต้อง build Frontend ใหม่

#### 3.2.3 ตรวจฐาน ลง migrations และสร้างข้อมูลสมมติ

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
ใช้รหัสผ่านที่ตั้งใน `.env.seed` ดู [ข้อมูลทดสอบสำหรับพัฒนา](docs/development-seed.md)

ถ้าต้องการฐานแยกสำหรับสาธิต ใช้ `npm.cmd --prefix backend run demo:reset` แล้ว `demo:start`
ได้บัญชีสมมติ 7 กลุ่มคนละสถานะ บัญชีผู้ชม Portfolio 2 บัญชี และผลงานตัวอย่างที่เปิดแชร์
ฐานนี้แยกจาก `p32_dev` และรหัสผ่านสุ่มใหม่ทุกครั้งที่ reset เมื่อรับโค้ดที่มี migration ใหม่ให้ `demo:reset` ก่อน ดู [วิธีใช้](backend/examples/demo-scenarios/README.md)

#### 3.2.4 เปิดเว็บ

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
การลงปฏิทินและเอกสาร ENGSE212 เพิ่มเติมใช้ไฟล์ต้นทางตาม [คู่มือรายวิชา](docs/api/engse212-2569-2.md)

<a id="full-database"></a>
### 3.3 เตรียมฐานข้อมูลบนเครื่องใหม่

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
ดูรายละเอียดใน [คู่มือ migrations](docs/migrations.md)

### 3.4 ทดสอบระบบและผลตรวจ

ติดตั้ง dependencies ตามหัวข้อ 3.2.1 แล้วรันจากโฟลเดอร์ราก (รัน typecheck และ build ตามลำดับ ไม่รันพร้อมกัน):

```powershell
npm.cmd --prefix backend test
node --test backend/examples/scoped-authorization/checks/*.mjs
node backend/examples/if03-export/check-delivery.js

npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
```

ผลตรวจล่าสุด (ระบุวันที่ในแต่ละแถว):

| ชุดตรวจ | ผล | วันที่ |
| --- | --- | --- |
| Backend | 586/586 | 25 ธ.ค. |
| HTTP/ขอบเขตสิทธิ์และกระบวนการ (PGlite) | ผ่าน 279 ล้ม 0 ข้าม 13 จาก 292 (ที่ข้ามต้องใช้ PostgreSQL จริง) | 25 ธ.ค. |
| PostgreSQL แยกพร้อมซ้อมสำรอง–กู้คืน | 109/109 เทียบ 80 ตาราง | 25 ธ.ค. |
| Frontend | 245/245 · lint, typecheck, build ผ่าน (lint มี warning) | 25 ธ.ค. |
| ชุดทดสอบ API ใน Postman ([tests/api/postman](tests/api/postman/README.md)) | 61/61 บนฐานสาธิต รันด้วยตัวรันสคริปต์ขนาดเล็กใน Node ยังไม่ได้รันใน Postman Desktop หรือ newman | 25 ธ.ค. |
| Edge ส่ง IF03 ให้ P1P2 จำลอง | เตรียม ส่ง ขัดข้องแล้วส่งซ้ำ รับผล และใบรับผลผิด ที่ 1366px หน้าไม่ล้นจอที่ 390px | 25 ธ.ค. |
| IF03 mock (ชุดเดิม) | ส่งซ้ำหลัง timeout ได้ใบรับผลเดิม รับแพ็ก 1 ครั้ง | 25 ธ.ค. |
| Edge การ์ดแจ้งเตือนอีเมลและลิงก์ในอีเมลของ 4 บทบาท | การ์ดใช้งานได้ที่ 1366px และหน้าไม่ล้นจอที่ 390px ลิงก์เปิดได้ทุกหน้า | 25 ธ.ค. |
| Edge รับแพ็กที่ระบบต้นทางส่งด้วย X-API-Key | เปิดตรวจ ยืนยัน และไม่รับ ที่ 1366px หน้าไม่ล้นจอที่ 390px | 25 ธ.ค. |
| Edge นำเข้า IF01/IF02 และจับคู่บัญชี | ใช้งานได้ที่ 1366px และหน้าไม่ล้นจอที่ 390px | 25 ธ.ค. |
| Edge ทั้งระบบทุกบทบาท ([QA-01 รอบที่ 1](docs/vv/qa-01/README.md)) | พบข้อบกพร่องหน้าเว็บ 7 รายการ แก้และทดสอบซ้ำผ่าน | 24 ธ.ค. |

ผลเหล่านี้ใช้ฐานแยกและข้อมูลสมมติ ไม่แทนผลเชื่อมคู่ระบบจริง การวัดประสิทธิภาพตาม NFR หรือ UAT CI (lint, backend-test, frontend) ผ่านบน GitHub Actions และรันกับทุก pull request ตั้งแต่ merge [PR 29](https://github.com/Nattasith0/p32-project-portfolio/pull/29) รายละเอียดแต่ละรอบอยู่ใน [บันทึกผลตรวจ](docs/progress.md)

### 3.5 ปัญหาที่พบบ่อยระหว่างเปิดในเครื่อง

| อาการ | จุดที่ควรตรวจ |
| --- | --- |
| PowerShell บล็อก `npm.ps1` | ใช้ `npm.cmd` ตามคำสั่งในคู่มือ |
| `EADDRINUSE` ที่ 5173 หรือ 3003 | ตรวจว่าเปิด P32 ค้างไว้หรือมีโปรแกรมอื่นใช้พอร์ต ก่อนหยุดโปรเซส |
| แจ้งค่าฐานข้อมูลหรือกุญแจไม่ครบ | ตรวจไฟล์ค่าตั้งของ Backend และกุญแจ JWT/CSRF ที่สร้างบนเครื่อง |
| เข้าเว็บได้แต่ไม่เห็นเมนูงาน | ตรวจ migrations, seed, บทบาท/การมอบหมาย และ `P32_ENABLE_REPORT_SUBMISSION` ในโหมด development |
| เปิดหน้านำเข้าข้อมูลไม่ได้ | หน้านำเข้าจริงตรวจบทบาทและ `P32_ENABLE_REPORT_SUBMISSION`; หน้าทดลองเดิม `/admin/imports` ตรวจ `P32_ENABLE_IMPORT_MOCK` |
| หน้าเว็บไม่ยอมเริ่ม | ใช้ `npm.cmd --prefix frontend run dev` หรือ `start` ไม่เรียก `next dev` ตรงๆ |
| ส่งออก PDF ไม่สำเร็จ | ตรวจ Chrome/Chromium และ `P32_CHROMIUM_PATH` ตามคู่มือส่งออก |


<a id="documents"></a>
## 4. เอกสารของโครงงาน

| เอกสาร | ไฟล์/ตำแหน่ง | ฉบับหรือสถานะ |
| --- | --- | --- |
| แบบเสนอโครงงาน | [docs/srs/proposal.pdf](docs/srs/proposal.pdf) | SE02 ฉบับลงนาม |
| SRS และ RTM | [SRS-T11.pdf](docs/srs/SRS-T11.pdf) · [SRS-T11.docx](docs/srs/SRS-T11.docx) | ฉบับ 1.2 (28/12/2569) มี RTM ในเล่ม สถานะอ้างผลทดสอบวันที่ 25 ธ.ค. และคอลัมน์การออกแบบอ้าง SDD ฉบับ 1.0 ฉบับที่ส่ง CP1 ดูที่ tag `srs-v1.1` |
| RTM ฝั่งพัฒนา | [requirements-traceability.md](docs/requirements-traceability.md) | บันทึกระหว่างพัฒนา ใช้ RTM ใน SRS เป็นหลัก |
| เอกสารออกแบบ | [SDD-T11.pdf](docs/design/SDD-T11.pdf) · [SDD-T11.docx](docs/design/SDD-T11.docx) · [แผนภาพ](docs/design/diagrams/) | SDD ฉบับ 1.0 (29/12/2569) สำหรับ D08-B พร้อมแผนภาพ 15 ภาพ (PNG และ draw.io) |
| สเปก API | [openapi.yaml](docs/design/openapi.yaml) | OpenAPI 3.1 รวม 198 เส้นทาง |
| แบบหน้าจอ | [ux-02](docs/design/ux-02/README.md) | ภาพก่อนและหลังปรับหน้าเว็บ 24 ธ.ค. |
| V&V Profile | [docs/vv/00-vv-profile.md](docs/vv/00-vv-profile.md) | ข้อมูลตามวันที่ระบุในไฟล์ |
| ใบงานครั้งที่ 1 | [docs/vv/01-case-analysis.pdf](docs/vv/01-case-analysis.pdf) | ส่งแล้ว |
| V&V Strategy | [docs/vv/02-vv-strategy.md](docs/vv/02-vv-strategy.md) | ฉบับร่างทบทวน ยังไม่ใช่ผลวัดหรือการอนุมัติ |
| จุดตรวจ CP1 | [docs/vv/cp1/](docs/vv/cp1/README.md) | ส่งแล้ว (SRS 1.1) |
| จุดตรวจ CP2 | [docs/vv/cp2/](docs/vv/cp2/README.md) | Master Test Plan ฉบับ 1.0 CP3–CP5 ทยอยจัดทำตามกำหนด |
| กรณีทดสอบและแบบบันทึกผล | [ชุดร่าง 87 กรณี](docs/vv/test-cases/README.md) · [แบบบันทึก 202 กรณี](docs/vv/test-execution/README.md) | สำหรับ D10 (5 ม.ค.) ทีมยังไม่ได้กรอกผล 202 กรณี |
| ผลทดสอบทั้งระบบ | [QA-01](docs/vv/qa-01/README.md) | รอบที่ 1 วันที่ 24 ธ.ค. |
| ชุดทดสอบ API | [tests/api/postman/](tests/api/postman/README.md) | collection 37 คำขอ 61 assertion ใช้กับฐานสาธิต ไม่ใช่ test case ตามแบบฟอร์มรายวิชา (D10) |
| เอกสารชุดพื้นฐานเดิม | [ขอบเขต](docs/foundation-scope.md) · [ติดตั้ง](docs/foundation-setup.md) · [ผลตรวจ](docs/foundation-verification.md) · [แผนย่อ](docs/roadmap.md) | เก็บเป็นประวัติของชุดที่เผยแพร่ 24 พ.ย. 2569 |

### 4.1 เอกสารสำหรับพัฒนาต่อ

| ต้องการดู | เอกสาร |
| --- | --- |
| หน้ารวมเอกสาร | [docs/README.md](docs/README.md) |
| เริ่มพัฒนาต่อ | [คู่มือนักพัฒนา](docs/developer-guide.md) |
| สิทธิ์และบัญชี | [ตารางสิทธิ์](docs/permission-matrix.md) · [บัญชีและ session](docs/auth.md) · [แผน Login กลาง](docs/central-login-plan.md) |
| การเชื่อมต่อคู่ทีม | [รับข้อมูล IF01/IF02](docs/api/data-imports.md) · [รับด้วย X-API-Key](docs/api/partner-imports.md) · [ส่ง IF03](docs/api/data-exports.md) · [ร่างสัญญา IF01–IF03](docs/integration/contracts.md) · [การจับคู่รายวิชา](docs/integration/course-offering-mapping.md) |
| กระบวนการและ API | [ขั้นตอนรายงาน](docs/report-workflow.md) · [คำขอสอบ](docs/api/exam-requests.md) · [Portfolio](docs/api/portfolio.md) · [บทสาธิต](docs/demo-p32.md) |
| ติดตั้งและดูแล | [คู่มือติดตั้ง](docs/install-p32.md) · [migrations](docs/migrations.md) · [development seed](docs/development-seed.md) · [คู่มือ LAN](docs/lan-testing.md) |

รหัส commit ในบันทึกผลตรวจอ้างประวัติในเครื่องของทีม สาขาที่เผยแพร่นี้รวมเป็นชุดเดียวจึงค้นรหัสเหล่านั้นบน GitHub ไม่พบ

<a id="collaboration"></a>
## 5. การทำงานร่วมกันและการแจ้งข้อบกพร่อง

- **branch หลักบน GitHub:** `project-structure` ตาม default branch ของ repository โครงสร้างรากใช้ `backend/`, `frontend/`, `docs/` ตามเดิม
- **กติกาทีมในการรวมโค้ด:** งานเข้า `project-structure` ผ่าน pull request เท่านั้น job `lint`, `backend-test` และ `frontend` ต้องผ่าน และเพื่อนในทีมอย่างน้อย 1 คนรีวิวเทียบกับ SRS แล้วกด Approve ก่อน merge ผู้เขียนไม่ Approve งานตัวเอง และไม่ใช้ AI กด Approve แทนคน (เป็นกติกาที่ทีมถือปฏิบัติเอง ยังไม่ได้ตั้ง branch protection)
- **CI ทุก pull request:** [ci.yml](.github/workflows/ci.yml) รัน lint, test, typecheck และ build รายละเอียดและข้อจำกัดดู [docs/ci.md](docs/ci.md)
- **แจ้งข้อบกพร่อง:** เปิด [GitHub Issues](https://github.com/Nattasith0/p32-project-portfolio/issues) ระบุข้อกำหนด/รุ่นโค้ด สภาพแวดล้อม ขั้นตอน ผลคาดหวัง ผลจริงและหลักฐานสมมติ ติด `type:defect` และ severity เพียงหนึ่งป้าย: `severity:critical`, `severity:major` หรือ `severity:minor` ตรวจว่ามีป้ายชื่อครบก่อนใช้ ไม่ถือว่าตั้งป้ายบน GitHub แล้วจากไฟล์ตั้งค่าในเครื่อง
- **รุ่นเอกสาร:** ใช้ tag เช่น `srs-v1.0` เมื่อฉบับนั้นผ่านทบทวนและผู้ใช้สั่งเผยแพร่ ไม่เปลี่ยน tag เดิมเพื่อกลบประวัติ
- **การเผยแพร่:** อัปเป็นชุดที่ตรวจแล้วตามที่ตกลง ค่าตั้งจริงและข้อมูลสำรองไม่อยู่ใน Git

### 5.1 ข้อมูลและไฟล์ที่เก็บใน Git

เก็บซอร์ส lockfile migrations ชุดทดสอบ ข้อมูลสมมติ ทรัพยากรที่ระบบใช้
และไฟล์ `.env.example` ที่เว้นรหัสผ่าน/กุญแจไว้

ค่าตั้งจริง `.env`, `.env.migrations`, `.env.seed`, `.env.mail`, `node_modules`, `.next`,
แคช TypeScript, logs, uploads และ backups ให้เก็บนอก Git
ใช้ข้อมูลสมมติสำหรับตัวอย่างและการสาธิต ส่วนเอกสารผู้ใช้จริงหรือไฟล์ลงนามจริง
ต้องจัดการผ่านพื้นที่และสิทธิ์ของระบบ
