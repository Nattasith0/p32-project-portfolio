# ทะเบียน endpoint และผู้ที่เปิดได้

ตรวจกับ Backend จริงวันที่ 13 ธันวาคม 2569 (commit `76e946c`) กฎและเงื่อนไขสถานะอยู่ใน [ตารางสิทธิ์](../permission-matrix.md) ตารางนี้บอกว่าเส้นทางไหนมีอยู่ และในชุดตรวจใครเปิดได้ คนอื่นได้ `401`, `403`, `404` หรือรายการที่ไม่มีข้อมูลของกลุ่มนั้น

"ที่ปรึกษาที่เกี่ยวข้อง" หมายถึงที่ปรึกษาของโครงงานหรือของรายวิชานั้น ส่วนกรณีพิเศษในชุดตรวจ ที่ปรึกษาคนนี้ได้รับมอบหมายให้บันทึกแทนด้วย

## อ่านและดาวน์โหลด (109 เส้นทาง)

| วิธี | พาธ (หลัง `/api/v1`) | เปิดได้ |
| --- | --- | --- |
| GET/HEAD | `/auth/me` | ทุกบัญชีที่เข้าสู่ระบบ (ข้อมูลของตนเอง) |
| GET/HEAD | `/auth/csrf` | ทุกบัญชีที่เข้าสู่ระบบ (ข้อมูลของตนเอง) |
| GET/HEAD | `/report-menu` | ทุกบัญชีที่เข้าสู่ระบบ (ข้อมูลของตนเอง) |
| GET/HEAD | `/profile` | ทุกบัญชีที่เข้าสู่ระบบ (ข้อมูลของตนเอง) |
| GET/HEAD | `/profile/avatar` | บัญชีตนเอง (รูปของตนเอง) |
| GET/HEAD | `/admin/roles` | ผู้ดูแลระบบ |
| GET/HEAD | `/admin/users?q=` | ผู้ดูแลระบบ |
| GET/HEAD | `/admin/users/:userId/roles` | ผู้ดูแลระบบ |
| GET/HEAD | `/admin/logs?kind=` | ผู้ดูแลระบบ |
| GET/HEAD | `/courses` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/announcements` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/schedule` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/schedule/month?month=` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/report-windows` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/documents` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/:offeringId/documents/:documentId/pdf/1` | นักศึกษาในกลุ่ม, นักศึกษากลุ่มอื่นในวิชาเดียวกัน, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/courses/templates/engse212-2569-2/ENG.P.01` | นักศึกษา ที่ปรึกษา และผู้ดูแลของ ENGSE212 เทอม 2/2569 (พาธเดียวกันใช้กับ ENG.P.02 และ ENG.P.03) |
| GET/HEAD | `/student/documents/projects` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/documents/projects/:projectId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/advisor/documents/projects` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/documents/projects/:projectId` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/documents/projects` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/documents/projects/:projectId` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/examiner/documents/projects` | กรรมการสอบของนัดนั้น |
| GET/HEAD | `/examiner/documents/projects/:projectId` | กรรมการสอบของนัดนั้น |
| GET/HEAD | `/advisor/work-overview` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/work-overview` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/student/continuation/projects/:projectId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/continuation/:requestId/form` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/continuation/:requestId/evidence` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/course-manager/continuation` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/continuation/:requestId/form` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/continuation/:requestId/evidence` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/continuation/:requestId/assessments/1/assessment` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/advisor/continuation` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/continuation/:requestId/form` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/continuation/:requestId/assessments/1/assessment` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/student/exam-requests/projects/:projectId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-requests/:requestId/form` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-requests/:requestId/manuscript` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-requests/:requestId/supporting` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-requests/:requestId/certification` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-requests/:requestId/evidence` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/advisor/exam-requests?view=all` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-requests/:requestId/form` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-requests/:requestId/manuscript` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-requests/:requestId/supporting` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-requests/:requestId/certification` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/exam-requests` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/form` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/manuscript` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/supporting` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/certification` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/evidence` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-requests/:requestId/similarity-checks/1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/student/exam-schedules/:requestId/appointment` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-schedules/:requestId/appointment/1` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/course-manager/exam-schedules/:requestId/appointment/1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/examiner/exam-schedules` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/examiner/exam-schedules/:requestId/appointment/1` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/exam-schedules/:requestId/assessment/1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/examiner/exam-schedules/:requestId/assessment/1` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/student/exam-corrections/:requestId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/exam-corrections/:requestId/versions/1/pdf` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/course-manager/exam-corrections/:requestId` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/exam-corrections/:requestId/versions/1/pdf` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/examiner/exam-corrections/:requestId` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/examiner/exam-corrections/:requestId/versions/1/pdf` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-corrections/:requestId` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-corrections/:requestId/versions/1/pdf` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/exam-corrections` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/exam-corrections/:requestId/announcements/1/pdf` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/student/theses/:requestId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/theses/:requestId/versions/2/pdf` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/theses/:requestId/receipts` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/theses/:requestId/receipts/2/pdf` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/advisor/theses/:requestId` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/theses/:requestId/versions/2/pdf` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/theses` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/theses/:requestId` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/theses/:requestId/versions/2/pdf` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/theses/:requestId/receipts` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/theses/:requestId/receipts/2/pdf` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/theses` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/projects` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/projects/:projectId/report-rounds/1/versions/latest` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/projects/:projectId/report-rounds/1/versions/history` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/projects/:projectId/report-rounds/1/versions/1/pdf` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/projects/:projectId/report-rounds/1/versions/1/signed-pdf` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/advisor/reports?round=1` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/reports/:projectId/report-rounds/1/versions/1/pdf` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/advisor/reports/exceptions` | ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/course-manager/reports?round=1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/reports/:projectId/report-rounds/1/versions/1/pdf` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/reports/submission-status.xlsx?offeringId=:offeringId&round=1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/reports/progress-summary.pdf?offeringId=:offeringId&round=1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/course-manager/reports/progress-summary/print?offeringId=:offeringId&round=1` | ผู้ดูแลรายวิชานั้น |
| GET/HEAD | `/report-notifications` | นักศึกษาในกลุ่ม, ที่ปรึกษาที่เกี่ยวข้อง, ผู้ดูแลรายวิชานั้น, นักศึกษากลุ่มอื่นในวิชาเดียวกัน |
| GET/HEAD | `/special-cases/projects` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/special-cases/projects/:projectId` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/special-cases/:caseId/pdf/case` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/special-cases/:caseId/pdf/decision` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| GET/HEAD | `/student/portfolio/projects` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/portfolio/projects/:projectId` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/student/portfolio/projects/:projectId/attachment` | นักศึกษาในกลุ่ม |
| GET/HEAD | `/portfolio/shared` | ผู้ชม Portfolio |
| GET/HEAD | `/portfolio/shared/:shareId` | ผู้ชม Portfolio |
| GET/HEAD | `/portfolio/shared/:shareId/file` | ผู้ชม Portfolio |
| GET/HEAD | `/portfolio/shared/:shareId/owner-avatar` | ผู้ชม Portfolio |

## เขียนหรือเปลี่ยนข้อมูล (52 เส้นทาง)

ทุกเส้นต้องมี `Origin` ของเว็บและ `X-CSRF-Token` ของ session นั้น

| วิธี | พาธ (หลัง `/api/v1`) | เปิดได้ |
| --- | --- | --- |
| POST | `/admin/role-changes` | ผู้ดูแลระบบ |
| POST | `/courses/:offeringId/announcements` | ผู้ดูแลรายวิชานั้น |
| PUT | `/courses/:offeringId/announcements/:announcementId` | ผู้ดูแลรายวิชานั้น |
| POST | `/courses/:offeringId/announcements/:announcementId/archive` | ผู้ดูแลรายวิชานั้น |
| POST | `/courses/:offeringId/schedule` | ผู้ดูแลรายวิชานั้น |
| PUT | `/courses/:offeringId/schedule/:eventId` | ผู้ดูแลรายวิชานั้น |
| POST | `/courses/:offeringId/schedule/:eventId/cancel` | ผู้ดูแลรายวิชานั้น |
| POST | `/courses/:offeringId/documents` | ผู้ดูแลรายวิชานั้น |
| PUT | `/courses/:offeringId/documents/:documentId` | ผู้ดูแลรายวิชานั้น |
| POST | `/courses/:offeringId/documents/:documentId/archive` | ผู้ดูแลรายวิชานั้น |
| PUT | `/courses/:offeringId/report-windows/2` | ผู้ดูแลรายวิชานั้น |
| POST | `/student/continuation/projects/:projectId` | นักศึกษาในกลุ่ม |
| POST | `/course-manager/continuation/:requestId/decision` | ผู้ดูแลรายวิชานั้น |
| POST | `/advisor/continuation/:requestId/assessments` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/advisor/continuation/:requestId/assessments/1/exception` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/student/exam-requests/projects/:projectId` | นักศึกษาในกลุ่ม |
| POST | `/student/exam-requests/projects/:projectId/revisions/:requestId` | นักศึกษาในกลุ่ม |
| POST | `/advisor/exam-requests/:requestId/certification` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/advisor/exam-requests/:requestId/return` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/course-manager/exam-requests/:requestId/document-review` | ผู้ดูแลรายวิชานั้น |
| POST | `/course-manager/exam-requests/:requestId/eligibility` | ผู้ดูแลรายวิชานั้น |
| POST | `/course-manager/exam-requests/:requestId/similarity-checks` | ผู้ดูแลรายวิชานั้น |
| POST | `/course-manager/exam-schedules/:requestId` | ผู้ดูแลรายวิชานั้น |
| PUT | `/course-manager/exam-schedules/:requestId/result-recorder` | ผู้ดูแลรายวิชานั้น |
| POST | `/course-manager/exam-schedules/:requestId/result` | ผู้ดูแลรายวิชานั้น |
| POST | `/examiner/exam-schedules/:requestId/result` | กรรมการสอบของนัดนั้น |
| POST | `/course-manager/exam-corrections/:requestId/items` | ผู้ดูแลรายวิชานั้น |
| POST | `/examiner/exam-corrections/:requestId/items` | กรรมการสอบของนัดนั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/course-manager/exam-corrections/:requestId/announcements` | ผู้ดูแลรายวิชานั้น |
| POST | `/student/exam-corrections/:requestId/versions` | นักศึกษาในกลุ่ม |
| POST | `/advisor/exam-corrections/:requestId/versions/1/review` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/student/theses/:requestId/versions` | นักศึกษาในกลุ่ม |
| POST | `/advisor/theses/:requestId/versions/2/review` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/course-manager/theses/:requestId/versions/2/binding-decision` | ผู้ดูแลรายวิชานั้น |
| POST | `/student/theses/:requestId/receipts` | นักศึกษาในกลุ่ม |
| POST | `/course-manager/theses/:requestId/receipts/2/review` | ผู้ดูแลรายวิชานั้น |
| POST | `/projects/:projectId/report-rounds/2/versions` | นักศึกษาในกลุ่ม |
| POST | `/projects/:projectId/report-rounds/1/versions/1/revisions` | นักศึกษาในกลุ่ม |
| POST | `/advisor/reports/:projectId/report-rounds/1/versions/1/request-changes` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/advisor/reports/:projectId/report-rounds/1/versions/1/signed-approval` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/course-manager/reports/:projectId/report-rounds/1/versions/1/review` | ผู้ดูแลรายวิชานั้น |
| POST | `/advisor/reports/:projectId/report-rounds/2/exceptions` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/advisor/reports/:projectId/report-rounds/1/exceptions/:exceptionId/cancel` | ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/advisor/reports/:projectId/report-rounds/1/exceptions/:exceptionId/expiry` | ที่ปรึกษาที่เกี่ยวข้อง |
| PUT | `/special-cases/projects/:projectId/recorder` | ผู้ดูแลรายวิชานั้น |
| POST | `/special-cases/projects/:projectId` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| POST | `/special-cases/:caseId/decision` | ผู้ดูแลรายวิชานั้น, ที่ปรึกษาที่เกี่ยวข้อง |
| PUT | `/student/portfolio/projects/:projectId` | นักศึกษาในกลุ่ม |
| PUT | `/student/portfolio/projects/:projectId/preview-selection` | นักศึกษาในกลุ่ม |
| PUT | `/student/portfolio/projects/:projectId/sharing` | นักศึกษาในกลุ่ม |
| PUT | `/student/portfolio/projects/:projectId/attachment` | นักศึกษาในกลุ่ม |
| DELETE | `/student/portfolio/projects/:projectId/attachment` | นักศึกษาในกลุ่ม |

## เส้นทางอื่น

| วิธี | พาธ | ผู้เรียก | หมายเหตุ |
| --- | --- | --- | --- |
| GET | `/api/health` | ไม่ต้องเข้าสู่ระบบ | สถานะบริการ |
| GET | `/auth/login-csrf` | ไม่ต้องเข้าสู่ระบบ | ออก challenge อายุ 10 นาที |
| POST | `/auth/login` | ไม่ต้องเข้าสู่ระบบ | Origin, challenge และจำกัดจำนวนครั้ง |
| POST | `/auth/logout` | เจ้าของ session | Origin และ CSRF |
| GET | `/courses/:offeringId/announcements/:announcementId/image/:revision` | ผู้เข้าถึงรายวิชา | ตรวจแล้ว |
| POST | `/report-notifications/:projectId/:round/:version/:kind/read` | ผู้รับแจ้งเตือน | คนอื่นได้ 404 |
| PUT, DELETE | `/profile`, `/profile/avatar` | บัญชีตนเอง | ไม่รับรหัสผู้ใช้จากคำขอ |
| GET, POST, PUT | `/course-manager/imports`, `/admin/reference-imports` (`/`, `/preview`, `/confirm`, `/received/:receivedId/reject`, `/people`, `/people/:personRefId`) | ผู้ดูแลรายวิชา / ผู้ดูแลระบบ | เพิ่ม 25 ธันวาคม 2569 หลังรอบตรวจนี้ ดู [ชุดทดสอบและกติกา](data-imports.md) |
| GET, POST | `/import-batches` (`/`, `/:receivedId`) | P1P2 หรือ P3.1 ด้วย X-API-Key ไม่ใช้ session | เพิ่ม 25 ธันวาคม 2569 หลังรอบตรวจนี้ ดู [ชุดทดสอบและกติกา](partner-imports.md) |
| GET, POST | `/course-manager/exports` (`/`, `/preview`, `/:exportId/pack`, `/:exportId/deliver`, `/:exportId/receipt`) | ผู้ดูแลรายวิชานั้น | เพิ่ม 25 ธันวาคม 2569 หลังรอบตรวจนี้ ดู [ชุดทดสอบและกติกา](data-exports.md) |
| POST | `/admin/imports/mock-preview`, `/mock-confirm` | ผู้ดูแลระบบ | ปิดในรอบตรวจนี้ มีชุดทดสอบเดิมใน `backend/test/` |

ชนิดไฟล์ที่เปิดดาวน์โหลด: PDF, XLSX, หน้าพิมพ์ HTML, รูป WebP (ประกาศ โปรไฟล์ เจ้าของผลงาน) และแบบฟอร์ม Word ของ ENGSE212 เทอม 2/2569

## ยังรอ

ผู้ชม Portfolio ตรวจด้วยสถานะนักศึกษาจำลองเท่านั้น แหล่งสถานะจริงรอคู่ทีม (TBD-03) Login กลางยังไม่มีเส้นทางจริง และ IF01–IF03 ยังไม่ได้ทดสอบกับคู่ทีม
