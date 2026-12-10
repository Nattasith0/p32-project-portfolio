# หน้ารวมเอกสารย้อนหลังของโครงงาน (PLAN-19 / HIST-04 / FR-18.03–04)

พัฒนาวันที่ 3 ธันวาคม 2569 หน้าเว็บ `/documents` อ่านเฉพาะ metadata จากตารางต้นทางของแต่ละโมดูล ไม่คัดลอกเอกสาร ไม่มีตารางใหม่ และดาวน์โหลดผ่านเส้นทางไฟล์เดิมของโมดูลนั้น ผลตรวจอยู่ที่ [บันทึกผล](../progress.md#document-hub-verification)

## บัญชีเอกสารและสิทธิ์

| ประเภท | แหล่งข้อมูล | เส้นทางไฟล์เดิม | รุ่นและไฟล์ | นักศึกษาสมาชิก | ผู้ดูแลรายวิชา | ที่ปรึกษา | กรรมการสอบ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| รายงานรอบ 1–3 | `report_versions`, `report_reviews`, `report_approval_documents` | `/projects/…/report-rounds/…`, `/advisor/reports/…`, `/course-manager/reports/…` | ต้นฉบับ, ฉบับรับรอง | ทุกฉบับ รวมรอบปิด | ฉบับรับรองของรุ่นล่าสุด | ต้นฉบับรุ่นล่าสุดที่รอตรวจ | — |
| คำขอทำโครงงานต่อ | `continuation_requests`, `continuation_decisions` | `/:area/continuation/…` | แบบคำขอ, หลักฐานผล | ทุกฉบับ | ทุกฉบับในวิชาที่ดูแล | แบบคำขอทุกฉบับของโครงงานที่ปรึกษา | — |
| ผลประเมินทำต่อ (`assessment`) | `continuation_assessments`, `continuation_exceptions` | `/{advisor,course-manager}/continuation/…/assessments/…` | หลักฐานประเมิน, หลักฐานข้อยกเว้น ทุกครั้ง | — | วิชาที่ดูแล | โครงงานที่ปรึกษาปัจจุบัน | — |
| หลักฐานประกาศผลสอบ (`announcement`) | `exam_result_announcements` | `/course-manager/exam-corrections/…/announcements/:sequence/pdf` | PDF ทุกครั้งที่บันทึก | — | วิชาที่ดูแล | — | — |
| คำขอสอบ | `exam_requests`, ผลของที่ปรึกษา ผลตรวจและสิทธิ์สอบ | `/:area/exam-requests/…` | แบบขอสอบ, ร่างเล่ม, เอกสารประกอบ, เอกสารลงนาม, หลักฐานสิทธิ์สอบ | ทุกฉบับ | ฉบับที่รับรองแล้วและคำขอเดิมที่มีผลตรวจเอกสาร | ทุกฉบับของโครงงานที่ปรึกษา ยกเว้นหลักฐานสิทธิ์สอบ | — |
| ผลตรวจความซ้ำจากภายนอก (`similarity`) | `exam_similarity_checks` | `/course-manager/exam-requests/…/similarity-checks/:sequence` | รายงานผลตรวจ ทุกครั้งที่บันทึก | — | วิชาที่ดูแล | — | — |
| หลักฐานแต่งตั้งกรรมการ | `exam_schedule_revisions` | `/:area/exam-schedules/…/appointment/:revision` | หลักฐานแต่งตั้ง | ทุกฉบับ | ฉบับปัจจุบัน | ฉบับปัจจุบันเมื่ออยู่ในกรรมการ | ฉบับปัจจุบันที่ตนอยู่ |
| ฉบับแก้หลังสอบ | `exam_correction_versions`, `exam_correction_reviews` | `/:area/exam-corrections/…` | PDF | ทุกฉบับ | ทุกฉบับในวิชาที่ดูแล | ทุกฉบับของโครงงานที่ปรึกษา | ตามกำหนดที่สอบ |
| เล่ม | `thesis_versions`, `thesis_reviews`, `thesis_binding_decisions` | `/:area/theses/…` | PDF, ผลรับรอง, ผลเข้าเล่ม | ทุกฉบับ | ฉบับที่ที่ปรึกษารับรอง | ทุกฉบับของโครงงานที่ปรึกษา | — |
| หลักฐานเข้าเล่มและส่งเล่ม (`receipt`) | `thesis_receipt_submissions`, `thesis_receipt_reviews` | `/{student,course-manager}/theses/…/receipts/:sequence/pdf` | PDF หลักฐานทุกฉบับ พร้อมเลขเล่มที่อ้างและผลตรวจรับ | ทุกฉบับ | ทุกฉบับในวิชาที่ดูแล | — | — |

ตั้งแต่ PLAN-10 (migration `1794434400000`) มี 10 ประเภท (`report`, `continuation`, `assessment`, `exam`, `similarity`, `appointment`, `correction`, `announcement`, `thesis`, `receipt`) ตัวกรองของหน้าเว็บแสดงให้นักศึกษา 7, ผู้ดูแลรายวิชา 10, ที่ปรึกษา 7 และกรรมการสอบ 2 ประเภท รายการ `receipt` มี `thesisVersion` บอกเล่มรุ่นที่อ้าง ที่ปรึกษาเปิดแบบคำขอทำต่อของโครงงานที่รับผิดชอบได้ (ไม่รวมหลักฐานผลของผู้ดูแล)

ผู้ดูแลระบบเทคนิคไม่มีเมนูและเรียกเส้นทางนี้ได้ `403`

**มีในระบบแต่ไม่รวมในหน้านี้:** เอกสารประเมินผลสอบและกรณีพิเศษ (จำกัดบทบาทภายใน เปิดจากหน้าโมดูลเดิม) ข้อเสนอแนะ หมายเหตุ และผลตรวจรายข้อ (ดูที่หน้าโมดูล) ไฟล์ Portfolio และเอกสารรายวิชา (ไม่ใช่ประวัติเอกสารของกลุ่ม)

> ประวัติ: ถึง 5 ธันวาคม 2569 หลักฐานเข้าเล่มและส่งเล่ม (FR-13.02–13.04) ยังไม่มีข้อมูลให้แสดง PLAN-10 เพิ่มประเภท `receipt` แล้ว ดู [กติกา](exam-requests.md#thesis-receipts)

รายการรายงานแสดงช่วงรับที่ใช้ส่งตั้งแต่ migration `1794416400000` ผ่านฟิลด์ `receipt` (เฉพาะ `type: report`) ฉบับก่อนหน้านั้นเป็น `null` ตั้งแต่ `1794420000000` มี `sourceState`, `sourceClosesAt`, `lateSeconds` และ `exception.expiresAt` เพิ่ม ดู [ช่วงรับรายงาน](../report-workflow.md#report-windows)

## ทวนกับ SRS 1.0 (HIST-01, 11 ธันวาคม 2569)

| ข้อกำหนด | ประเภทในหน้ารวม | สถานะ |
| --- | --- | --- |
| FR-03.03 ประวัติรายงานทุกฉบับ | `report` (feedback และช่วงรับดูที่หน้ารายงาน) | มีแล้ว |
| FR-18.04 คำขอ | `continuation`, `exam` รวมใบรับรองของที่ปรึกษาและหลักฐานผลที่เปิดแก่กลุ่ม | มีแล้ว |
| FR-18.04 เอกสารแก้หลังสอบ | `correction` | มีแล้ว |
| FR-18.04 เล่มและหลักฐานที่กลุ่มยื่น | `thesis`, `receipt` | มีแล้ว |
| FR-18.04 ฉบับรับรองที่เปิดแก่กลุ่ม | รายงานฉบับรับรอง ใบรับรองคำขอสอบ หลักฐานแต่งตั้ง | มีแล้ว |
| เอกสารภายใน | `assessment`, `announcement`, `similarity` (ตามบทบาทในตารางข้างบน) | มีแล้ว ไม่เปิดแก่กลุ่ม |

ไม่อยู่ในหน้ารวมโดยตั้งใจ: เอกสารประเมินผลสอบ กรณีพิเศษ ข้อความ feedback ไฟล์ Portfolio และเอกสารรายวิชา ส่วนระยะเก็บ/ลบเอกสารยังรอนโยบาย

## API

`area` เป็น `student`, `advisor`, `course-manager` หรือ `examiner` ตรวจบทบาทตามเส้นทาง เปิดเมื่อ `P32_ENABLE_REPORT_SUBMISSION=true` ในโหมดพัฒนา

| คำขอ | ผล |
| --- | --- |
| `GET /api/v1/:area/documents/projects?after=<projectId>` | โครงงานที่บทบาทเกี่ยวข้องอยู่ หน้าละ 20 |
| `GET /api/v1/:area/documents/projects/:projectId?type=&after=` | `{ documents, nextCursor }` หน้าละ 20 เรียงเวลาใหม่ไปเก่า เวลาเท่ากันเรียงตามคีย์ |

แต่ละรายการมี `key`, `type`, `projectId`, `requestId` หรือ `round`, `version`, `status`, `occurredAt`, `files: [{ kind, bytes }]` (`bytes: null` คือยังไม่มีไฟล์) และ `review`/`binding` ตามที่มี คำขอสอบมี `certification` (ผลของที่ปรึกษา หรือ `null`) ส่วน `similarity` มี `sequence` ชื่อ `submittedByName` และ `byName` ส่งเฉพาะบทบาทที่หน้าของโมดูลเดิมเปิดเผย บันทึกการแต่งตั้งและผลคำขอแสดงเป็นบทบาท

| สถานการณ์ | ผล |
| --- | --- |
| ไม่มี session / บทบาทผิด | `401` / `403` |
| โครงงานนอกสิทธิ์หรือถูกถอนสิทธิ์ | `404 DOCUMENT_PROJECT_NOT_FOUND` |
| `type`, `after` หรือรหัสผิดรูปแบบ | `400 INVALID_DOCUMENT_QUERY` |
| รายการก่อน cursor เปลี่ยน (สิทธิ์บางส่วน ข้อมูลใหม่ หรือสถานะเปลี่ยน) หรือ cursor ไม่ตรงโครงงาน/ประเภท | `409 DOCUMENT_LIST_CHANGED` หน้าเว็บโหลดใหม่จากต้น |

`nextCursor` ของรายการเอกสารมีลายนิ้วมือ (MD5 ใช้ตรวจการเปลี่ยนแปลง ไม่ใช่กลไกสิทธิ์) ของทุกรายการจนถึงตำแหน่งนั้น สิทธิ์ตัดสินใหม่ใน SQL ทุกคำขอ การกดดูเพิ่มเติมจึงใช้คำขอเดียว ต่างจากหน้าคำขอที่โหลดทุกหน้าใหม่ด้วย `requestPages.ts` ต้นทุนฝั่งฐานข้อมูลยังคำนวณทั้งโครงงานทุกหน้า ดูค่าที่วัดใน [ผลตรวจ](../progress.md#document-hub-verification)

## ทางเดินโค้ด

`/documents` → `DocumentHistoryWorkspace.tsx` → `frontend/src/api/documentHubApi.ts` → `backend/src/modules/documents/` → migration `1794412800000_create-project-document-history.js` (`p32.list_project_documents`, `p32.list_document_projects`) ส่วนไฟล์ไปที่เส้นทางโมดูลเดิม

**เมื่อแก้กติกาสิทธิ์หรือเพิ่มประเภทเอกสาร** ให้ทวน `p32.project_document_rows` ด้วย migration ใหม่ และรัน test `PLAN-19 lists exactly the documents…` ซึ่งเทียบรายการกับไฟล์ที่เส้นทางโมดูลเปิดได้จริง

`down` ของ migration ลบเฉพาะสี่ฟังก์ชันของหน้านี้ ข้อมูลและไฟล์ไม่ถูกแตะ

## จุดที่รอแก้จากการตรวจซ้ำ

**HUB-REVIEW-01 (Codex, 3 ธันวาคม 2569):** cursor ของตัวเลือกโครงงานใช้ project UUID ต่างจาก cursor รายการเอกสารที่มีลายนิ้วมือ การโหลดโครงงานเพิ่มเติมยังต่อรายการเก่าบน client จึงค้างชื่อโครงงานและเอกสารเดิมเมื่อผู้ดูแลถูกถอนสิทธิ์บางวิชาและหน้าถัดไปยังตอบ 200 ตรวจพบทั้ง desktop และ 375 px ด้วยข้อมูลสมมติ 26 โครงงาน ขณะที่ API เอกสารของโครงงานที่ถูกถอนตอบ 404 แล้ว ต้องแก้การรีเฟรชขอบเขตและ selection บนหน้าเว็บก่อนปิดการตรวจ ดู [ผลตรวจซ้ำ](../progress.md#document-hub-verification) ไม่ขยายสิทธิ์ของตารางข้างต้น

**แก้แล้ว 3 ธันวาคม 2569:** เมื่อกดโหลดโครงงานเพิ่ม หน้าเว็บอ่านทุกหน้าที่แสดงใหม่ตั้งแต่ต้นพร้อมหน้าถัดไป (`reloadProjectsThroughNextPage`) แทนรายการทั้งชุด ล้างการเลือกและเอกสารเมื่อโครงงานนั้นหมดสิทธิ์ cursor รายการเอกสารและ `409` ทำงานเหมือนเดิม ดู [ผลแก้](../progress.md#hub-review-01-verification)
