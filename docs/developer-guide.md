# คู่มือเริ่มพัฒนา P32 ต่อ

ทบทวนจากโค้ดในเครื่องวันที่ 26 พฤศจิกายน 2569 เอกสารนี้อธิบายโครงสร้างที่มีอยู่และงานเชื่อมที่ยังต้องทำ ไม่ใช่หลักฐานว่าผ่านการทดสอบหรือเชื่อมระบบคู่ทีมแล้ว ผลตรวจรอบล่าสุดให้ดูรายงานตรวจระบบประกอบ

## 1. เริ่มอ่านจากตรงไหน

```text
Browser
  → Next.js page / component
  → frontend/src/api/*Api.ts
  → /api/* ที่ origin ของเว็บ
  → Next.js rewrite (frontend/next.config.ts)
  → Express (backend/src/app.js)
  → middleware / routes / service หรือ repository
  → PostgreSQL และฟังก์ชัน SQL ที่สร้างผ่าน migrations
```

Frontend ใช้ Next.js และ TypeScript ส่วน Backend ใช้ Node.js/Express และ JavaScript แบบ ES modules การซ่อนเมนูใน Frontend ไม่ได้แทนการตรวจสิทธิ์ที่ Backend

| ตำแหน่ง | ใช้เมื่อ |
| --- | --- |
| `frontend/src/app/` | เพิ่มหรือแก้เส้นทางหน้าเว็บและ metadata |
| `frontend/src/components/` | แก้แบบฟอร์ม หน้าพื้นที่ทำงาน และสถานะ UI |
| `frontend/src/api/` | แก้การเรียก API, ตรวจรูปแบบผลตอบกลับ และแปลง error ให้หน้าเว็บใช้ |
| `frontend/server.mjs` | ตัวเริ่มหน้าเว็บของทุกคำสั่ง แนบที่อยู่ผู้ใช้ให้ Backend แยกโควตาเข้าสู่ระบบ |
| `frontend/next.config.ts` | ดูการส่ง `/api/*` ไป Express และ origin ของ Backend |
| `backend/src/server.js` | ดูการประกอบ dependency, repository, service และตัวเลือกเปิดโมดูล |
| `backend/src/app.js` | ดูว่า API ใดเปิดใช้และส่ง dependency ใดเข้า router |
| `backend/src/modules/` | ดู route, กฎของโมดูล, repository และการแปลงข้อมูล |
| `backend/src/middleware/`, `backend/src/security/` | ดู request context, error, Origin, CSRF และเครื่องมือความปลอดภัย |
| `backend/migrations/` | ดูตาราง สิทธิ์ฐานข้อมูล และกฎการทำงานที่อยู่ในฟังก์ชัน SQL |
| `backend/scripts/` | ตรวจฐานข้อมูล, migrations และ seed สำหรับสภาพแวดล้อมพัฒนา |
| `backend/test/`, `frontend/test/` | อ่านพฤติกรรมที่คาดและเพิ่มกรณีป้องกันบั๊กกลับมา |
| `backend/examples/` | ดูแพ็กจำลอง การตรวจ HTTP/PGlite และตัวอย่างทดลอง ไม่ใช้แทนตัวเชื่อมจริง |
| `docs/api/`, `docs/integration/` | อ่านพฤติกรรม API และข้อตกลงการเชื่อมที่ยังเป็นร่าง |

งาน PLAN-14 (5 ธันวาคม 2569): ประเมินทำต่อเริ่มที่ `/advisor/continuation` → `ContinuationAssessments.tsx` → `continuationApi.ts` → `continuation-assessment.routes.js`; กรอบแก้ 14 วันอยู่ที่ `ExamCorrectionDeadline.tsx`; กฎทั้งหมดอยู่ใน migration `1794430800000` ดู [ผลตรวจ](progress.md#plan14-verification)

งาน PLAN-10 (5 ธันวาคม 2569): หลักฐานส่งเล่มเริ่มที่ `ThesisReviewPanel.tsx` → `ThesisReceiptPanel.tsx` → `thesisReceiptApi.ts` → `thesis-receipt.routes.js` → `thesis-review.repository.js`; กฎสิทธิ์และสถานะอยู่ใน migration `1794434400000` ดู [API](api/exam-requests.md#thesis-receipts) และ [ผลตรวจ](progress.md#plan10-verification)

## 2. ตัวอย่างไล่อ่านหนึ่งงาน: นักศึกษาส่งรายงาน

1. `frontend/src/app/student/reports/page.tsx` เปิด `StudentReportWorkspace`
2. `frontend/src/components/reports/StudentReportWorkspace.tsx` จัดการการเลือกรอบ แบบฟอร์ม สถานะ และประวัติ
3. `frontend/src/api/studentReportApi.ts` เรียก API พร้อม cookie/CSRF ตามประเภทการกระทำ และตรวจข้อมูลตอบกลับ
4. `backend/src/app.js` ผูก `/api/v1/projects` กับ report submission router เมื่อเปิด repository นี้
5. `backend/src/modules/reports/report-submission.routes.js` ตรวจ Origin/session/บทบาท/CSRF/เป้าหมายและข้อมูลส่งเข้า ตามแต่ละ endpoint
6. `backend/src/modules/reports/report-submission.repository.js` เรียกฟังก์ชัน SQL เช่น `p32.submit_report_for_round`
7. ค้นชื่อฟังก์ชัน SQL ใน `backend/migrations/` เพื่ออ่านกฎสิทธิ์ สถานะ และการบันทึกจริง อย่าแก้เฉพาะ UI แล้วถือว่าเปลี่ยนกฎธุรกิจแล้ว

ใช้ `rg "submit_report_for_round" backend/migrations backend/src` จากโฟลเดอร์หลักเพื่อหาเส้นทางนี้ ไม่ต้องจำเลขชื่อ migration

ตัวอย่างการแยก UI จากการทำงานเบื้องหลัง: `frontend/src/components/system/ApiStatus.tsx` แสดงสถานะ ส่วน `apiHealthMonitor.ts` ในโฟลเดอร์เดียวกันจัดการรอบตรวจ 15 วินาทีหลังคำขอจบและ timeout 5 วินาที โดยเรียก `frontend/src/api/healthApi.ts` และคืน cleanup ให้ effect ยกเลิก timer/คำขอเมื่อออกจากหน้า การตรวจนี้ยืนยันเพียง API ตอบกลับ ไม่ยืนยันฐานข้อมูลหรือคู่ระบบภายนอก

## 3. เปิดระบบและตรวจงาน

ตั้งค่าจากไฟล์ `.env.example` ตาม README และคู่มือติดตั้ง เก็บไฟล์ `.env`, `.env.seed` และกุญแจไว้ในเครื่อง ห้ามใส่ค่าจริงลงคู่มือหรือ commit

เปิด localhost ด้วย PowerShell สองหน้าต่าง:

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding\backend'
npm.cmd run dev
```

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding\frontend'
npm.cmd run dev
```

สำหรับทดสอบในเครือข่ายเดียวกัน ใช้ `npm.cmd run dev:lan` จาก `frontend` ตาม `docs/lan-testing.md` และหยุด server เดิมที่ใช้พอร์ตเดียวกันก่อน โหมดนี้เป็นการทดสอบพัฒนา ไม่ใช่การติดตั้ง production

คำสั่งตรวจที่มีอยู่ ให้รันจากโฟลเดอร์ที่ระบุและบันทึกผลจริง:

| โฟลเดอร์ | คำสั่ง | ตรวจอะไร |
| --- | --- | --- |
| `backend` | `npm.cmd test` | ชุดทดสอบ Backend |
| `backend` | `node --test examples/scoped-authorization/checks/*.mjs` | HTTP และ SQL ในฐานข้อมูล PGlite จำลอง ต้องมี dependencies ของตัวอย่าง |
| `backend` | `node examples/if03-export/check-delivery.js` | IF03 ผู้รับจำลอง timeout แล้วส่งซ้ำ |
| `frontend` | `npm.cmd test` | ชุดทดสอบ client API และส่วนที่มี test |
| `frontend` | `npm.cmd run lint` | ตรวจโค้ดด้วย Oxlint |
| `frontend` | `npm.cmd run typecheck` | สร้าง route types และตรวจ TypeScript |
| `frontend` | `npm.cmd run build` | ตรวจสร้าง Next.js production build |

รัน typecheck และ build ตามลำดับ เพราะเขียนไฟล์สร้างอัตโนมัติของ Next.js ร่วมกัน การ build ผ่านไม่ยืนยันว่าโมดูลธุรกิจใน production เปิดใช้แล้ว: ปัจจุบัน `backend/src/server.js` เปิดหลาย repository เฉพาะ development และ flag ที่กำหนดไว้

คำสั่ง migration/seed แก้ฐานข้อมูลได้ ต้องอ่าน script, ตรวจชื่อฐานและสภาพแวดล้อมก่อนรัน ไม่ใช้ข้อมูลจริงสำหรับการตรวจทั่วไป อ่าน Next.js guide ใน `frontend/node_modules/next/dist/docs/` ตาม `frontend/AGENTS.md` ก่อนแก้โค้ดที่อาศัย framework API

## 4. หลักแก้โค้ดเพื่อให้คนถัดไปตามได้

- ทำหนึ่งพฤติกรรมต่อการเปลี่ยนแปลง เริ่มจากกรณีที่ทำซ้ำได้และเพิ่ม test เมื่อแก้บั๊กที่มีผลต่อพฤติกรรม
- ตั้งชื่อจากงาน เช่น `submitRevision` หรือ `findReceipt` แทนชื่อที่บอกเพียงชนิดข้อมูล
- คงการแยก route, การแปลงข้อมูล, กฎธุรกิจ และการเข้าถึงฐานตามรูปแบบของโมดูลนั้น ไม่ย้ายกฎสิทธิ์ไปไว้เฉพาะหน้าเว็บ
- คอมเมนต์เหตุผลและข้อจำกัด เช่น ทำไมต้องล็อก transaction หรือทำไมต้องตรวจรุ่นก่อนเขียน หลีกเลี่ยงคอมเมนต์ที่อ่านซ้ำกับชื่อฟังก์ชัน
- เปลี่ยนกฎที่อยู่ใน SQL ด้วย migration ใหม่ตามแนวทางโครงการ ไม่แก้เฉพาะ migration เก่าแล้วคาดว่าฐานที่ติดตั้งแล้วจะเปลี่ยน
- เมื่อเปลี่ยน API ให้แก้ทั้ง Backend, client ใน `frontend/src/api/`, tests และ `docs/api/` ของโมดูลเดียวกัน
- ใช้ข้อมูลสมมติและจับผลตรวจไว้กับ revision หรือ digest อย่าอ้างผลทดสอบเดิมว่าเป็นผลหลังแก้

## 5. เมื่อได้ข้อตกลงกับทีมอื่น จะเชื่อมอย่างไร

การเชื่อมมีสองส่วนที่ต้องทำแยกกัน: การยืนยันตัวตนผู้ใช้ และการรับส่งข้อมูลระหว่างระบบ ข้อตกลงข้อมูลธุรกิจไม่ได้ทำให้รับ token กลางได้โดยอัตโนมัติ

| ช่องทาง | ทิศทางข้อมูลตามร่างปัจจุบัน | สิ่งที่มีในเครื่อง | งานจริงที่ต้องเพิ่มหลังตกลง |
| --- | --- | --- | --- |
| Login กลาง | ผู้ให้บริการตัวตน → P32 | บัญชีภายใน Session/Cookie/CSRF และแนวทางตัวเชื่อม | ตรวจหลักฐานตาม protocol ที่ตกลง จับคู่ตัวตนคงที่กับบัญชี P32 ทดสอบระงับ/เพิกถอน/Logout และปิด local login ตามโหมดติดตั้ง |
| IF01 | P1P2 → P32 | รับแพ็กไฟล์แล้วสร้างรายวิชาจริง ([กติกา](api/data-imports.md)) | ยืนยันชื่อช่องรายวิชา ช่องทาง API และทดสอบกับไฟล์จริง |
| IF02 | P31 → P32 | รับแพ็กไฟล์แล้วสร้าง/ปรับโครงงาน สมาชิก และที่ปรึกษาจริง | ยืนยันรหัสบุคคล ไฟล์แนบ ช่องทาง API และทดสอบกับไฟล์จริง |
| IF03 | P32 → P1 ภายใน P1P2 | เตรียมจากข้อมูลจริง ส่ง เก็บสถานะและใบรับผล ทดสอบกับ P1P2 จำลอง ([กติกา](api/data-exports.md)) | ยืนยันฟิลด์ กุญแจ ที่อยู่ HTTPS และ `checksum` ในใบรับผล แล้วทดสอบร่วม |

**ตัวรับจริงกับตัวจำลองเดิม:** ตัวรับจริงอยู่ที่ `import-pack.js`, `data-import.repository.js`, `data-import.routes.js` และ migration `1794477600000` ส่วนตัวจำลองเดิม (`/admin/imports`) ยังคงไว้: `import-preview.mock.js` อ่าน reference snapshot จากไฟล์ JSON ส่วน `import-confirmation.repository.js` บันทึกใบรับผลและประวัติลง `p32_import_mock.batches` กับ `p32_import_mock.record_versions` การ confirm นี้ยังไม่ได้สร้างข้อมูลโครงงาน สมาชิก หรือรายวิชาสำหรับงานจริงใน schema `p32` โดยอัตโนมัติ ดังนั้นงานเชื่อมจริงต้องเพิ่มการแปลงและบันทึกข้อมูลธุรกิจด้วย ไม่ใช่เปลี่ยน URL อย่างเดียว

ตัวส่ง IF03 อยู่ที่ `backend/src/modules/exports/` (`data-export.*`, `if03-pack.js`, `if03-receipt.js`, `p1p2-client.js`) กับ migration `1794492000000` และ P1P2 จำลองที่ `backend/examples/p1p2-simulator/` ส่วน `if03-mock-pack.js` และ `examples/if03-export/` เป็นตัวจำลองชุดเดิมที่ยังใช้ใน CI

ลำดับเริ่มงานเมื่อคู่ทีมพร้อม:

1. ตกลงเจ้าของข้อมูล ทิศทาง ผู้เริ่มเรียก API/ผู้ส่งไฟล์ schema/version รหัสอ้างอิง ฟิลด์จำเป็น สิทธิ์ ขนาดไฟล์ และรูปแบบ error/receipt แล้วเก็บใน `docs/integration/contracts.md`
2. ขอข้อมูลสมมติชุดเดียวกันสำหรับกรณีปกติ ข้อมูลผิด รหัสไม่พบ ข้ามเทอม รุ่นใหม่ ซ้ำ และขัดแย้ง รวมวิธีเข้าถึงไฟล์แนบที่ตกลง
3. เพิ่ม adapter ฝั่ง Backend ให้แปลงข้อมูลภายนอกเป็นข้อมูลภายในที่ตรวจแล้ว แยกจาก UI และกำหนด mapping ระหว่างรหัสภายนอกกับรหัส P32 ไม่ถือว่า UUID หรือเลขรุ่นของทุกระบบเป็นค่าเดียวกัน
4. เพิ่ม persistence สำหรับข้อมูลธุรกิจจริงพร้อม transaction การตรวจสิทธิ์และประวัติ รวมใบรับผลและการป้องกันส่งซ้ำตามสัญญา โดยแยกจาก schema/fixture จำลอง
5. ทดสอบกับ sandbox ของคู่ทีมผ่านช่องทางและการยืนยันระบบที่ตกลง ตรวจ timeout/ส่งซ้ำ ข้อมูลขัดแย้ง สิทธิ์ และ API เทียบแพ็กไฟล์เมื่อเลือกใช้ทั้งคู่
6. ทดสอบงานครบสายตั้งแต่ข้อมูลอ้างอิง → โครงงาน → ส่งและตรวจงาน → ส่งสรุปกลับ แล้วจึงเตรียมค่าตั้ง HTTPS/production และเก็บหลักฐานร่วมก่อนเปิดใช้จริง

ทางรับ IF01/IF02 แบบระบบต้นทางส่งเข้ามาอยู่ที่ `backend/src/modules/partners/` ออกกุญแจด้วย `backend/scripts/partner-key.js` ([กติกา](api/partner-imports.md)) ช่องทางที่ใช้จริงและ protocol Login กลางยังต้องใช้ข้อสรุปของคู่ทีม อ่านรายละเอียดใน `docs/central-login-plan.md` และ `docs/integration/contracts.md`

## 6. ข้อจำกัดที่ต้องรักษาไว้ระหว่างพัฒนา

การเปิดชม Portfolio ใช้สถานะนักศึกษาสมมติจนกว่าจะเชื่อมแหล่งจริง และวันเวลารับเล่มจริงรอผู้รับผิดชอบรายวิชา อีเมลแจ้งเตือนครบทุกเหตุการณ์ตาม SRS ส่วน LINE ทำตาม[ลำดับงาน](development-roadmap.md#order-20261225)

รายงานผลทดสอบในเครื่องให้ระบุว่าใช้ fixture/ฐานทดสอบหรือ runtime จริง การผ่านชุด PGlite ไม่ใช่ผลทดสอบ production หรือผลตรวจรับของอาจารย์

## 7. เรียนรู้ทีละขั้น — จากปุ่ม/ข้อความบนหน้าเว็บถึง Backend

> **ภาคเสริมสำหรับอ่านเอง:** ผู้ใช้เปลี่ยนเป็นให้ผู้ช่วยลงมือและอธิบายเฉพาะสิ่งที่เพิ่ม/แก้แล้ว เนื้อหานี้เก็บไว้สำหรับผู้พัฒนาที่อยากไล่อ่านโค้ด ไม่ต้องทำตามหรือรอคำตอบบทเรียนก่อนเดินงาน

ก่อนแก้งานหนึ่งชิ้น ตอบให้ได้3ข้อ: ผู้ใช้ต้องการผลอะไร ใครมีสิทธิ์ และข้อมูลต้องเปลี่ยนที่ใด ผู้ช่วยจะเปิดไฟล์จริงและอธิบายก่อนเปลี่ยน แล้วให้ผู้ใช้ลองคำสั่ง/หน้าจอช่วงสั้น ๆ พร้อมผลที่ควรเห็น

ตัวอย่างอ่านโค้ดที่มีอยู่แล้วโดยไม่แก้ข้อมูล: สถานะAPIหน้าแรก

```text
ApiStatus.tsx แสดงข้อความ
  → apiHealthMonitor.ts จัดรอบตรวจ/timeout/cleanup
  → healthApi.ts เรียก GET /api/health
  → Next.js rewrite ส่งไป Express
  → health.routes.js → health.controller.js → health.service.js
```

จากPowerShellลองเปิดดูcomponentก่อน:

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding'
git status --short --branch
Get-Content -LiteralPath '.\frontend\src\components\system\ApiStatus.tsx'
```

`git status` ใช้ดูไฟล์ที่ค้างก่อนแก้ `useState` เก็บสถานะที่จะแสดง และ `useEffect` เริ่มตัวตรวจเมื่อcomponentเปิดพร้อมคืนฟังก์ชันcleanupเมื่อเลิกใช้ ขั้นนี้เป็นการอ่าน ไม่เปลี่ยนข้อมูลหรือยกเลิกงานค้างของผู้ใช้

ลองชุดทดสอบเล็กที่มีอยู่แล้วจากโฟลเดอร์Frontend:

```powershell
Set-Location -LiteralPath 'D:\Class\วิชาโปรเจค\Coding\frontend'
node --import tsx --test test/healthApi.test.js test/apiHealthMonitor.test.js
```

ตามชุดโค้ดที่ตรวจ26พฤศจิกายน มี5กรณีสำหรับผลตอบกลับ การไม่cache การล้ม/ฟื้น timeoutและcleanup คาดว่าจะไม่มีfailหากโค้ดไม่เปลี่ยน ให้ดูผลที่รันจริง หากมีerrorให้หยุดอ่านบรรทัดที่failและตรวจสาเหตุก่อนแก้ อย่าปิดtestเพื่อให้ผ่าน การผ่านชุดนี้ไม่ได้หมายความว่าฐานข้อมูลหรือระบบคู่ทีมพร้อม

เมื่อเริ่มพัฒนาฟังก์ชันจริง ใช้รูปแบบเดียวกันทีละงาน: อธิบายพฤติกรรมเดิม/ใหม่ → ระบุไฟล์ → พัฒนา → ตรวจ → ให้ผู้ใช้ลอง → ทบทวนผล หากงานรอกติกาให้เก็บคำถามแล้วสอน/ทำส่วนอื่นที่ข้อมูลพร้อม ห้ามคัดลอก.env รหัสผ่านหรือtokenเพื่อส่งผลทดสอบ

## Focus UX/UI ปัจจุบัน

หน้าที่มีอยู่ใช้ shell และสีร่วม เริ่มอ่าน [บัญชีหน้าและแผนที่โค้ด](ux-focus-all-pages.md) แก้เมนูที่ `layout/focusNavigation.ts` บริบทพื้นที่บนหน้าจออยู่ `workspaceRoleContext.ts` สิทธิ์จริงยังอยู่ที่ Backend/SQL หน้าที่แสดงข้อความ session หมดให้ใช้ `auth/SessionExpiredLink.tsx`
