# เอกสารโครงงาน P32

อัปเดตวันที่ 25 ธันวาคม 2569

## เริ่มทำงานต่อ

| ต้องการอ่าน | เอกสาร |
| --- | --- |
| สถานะล่าสุดและงานถัดไป | [ผลตรวจล่าสุด](progress.md), [ลำดับงานที่เหลือ](development-roadmap.md#order-20261225) |
| ติ๊กงานที่เสร็จและตรวจงานค้าง | [เช็กลิสต์หลัก](remaining-work-checklist.md) |
| ลำดับพัฒนาและสิ่งที่รอคู่ทีม | [แผนพัฒนาละเอียด](development-roadmap.md) |
| ผลทดสอบและหลักฐานแต่ละรอบ | [บันทึกผลตรวจ](progress.md) |

**ล่าสุด 25 ธันวาคม 2569:** ระบบต้นทางส่ง IF01/IF02 ทาง API ด้วย X-API-Key ได้แล้วใน lab ([กติกา](api/partner-imports.md)) ส่ง IF03 ให้ P1P2 จำลองได้แล้ว และยังไม่ลง `p32_dev` ([กติกา](api/data-exports.md)) รับข้อมูล IF01/IF02 เข้าเป็นรายวิชาและโครงงานจริงได้แล้ว และยังไม่ลง `p32_dev` ([กติกา](api/data-imports.md)) อีเมลแจ้งเตือนครบทุกเหตุการณ์แล้วใน lab และลองส่งผ่าน Gmail จริงได้ แจ้งเตือน LINE กับตัวจำลองเสร็จแล้ว งานถัดไปดู [ลำดับงาน](development-roadmap.md)

## เอกสารตามงาน

| กลุ่ม | ทางเข้าหลัก |
| --- | --- |
| ภาพรวมโครงงานและแผนย่อ | [README โครงงาน](../README.md) |
| โครงสร้างโค้ดและการพัฒนาต่อ | [คู่มือนักพัฒนา](developer-guide.md) |
| ติดตั้ง ฐานข้อมูล และ migration | [ติดตั้งระบบ](install-p32.md), [migration](migrations.md), [ข้อมูลพัฒนา](development-seed.md) |
| UX/UI | [หน้าเว็บปัจจุบัน 24 ธันวาคม 2569](design/ux-02/README.md); รุ่นก่อนหน้า: [Focus ทั้งเว็บ](ux-focus-all-pages.md), [แนวทางออกแบบ](ux-design.md), [ต้นแบบ](ux-prototype/index.html) |
| ความเป็นส่วนตัว ลายเซ็น และอีเมล | [ประกาศและความยินยอม](api/privacy.md), [ลายเซ็น](api/signature.md), [อีเมลแจ้งเตือน](api/email-notifications.md) |
| สิทธิ์และกระบวนการรายงาน | [บัญชีและ session](auth.md), [ตารางสิทธิ์](permission-matrix.md), [ขั้นตอนรายงาน](report-workflow.md) |
| API และการเชื่อมคู่ทีม | [สเปก OpenAPI](design/openapi.yaml), [รับข้อมูล IF01/IF02](api/data-imports.md), [รับด้วย X-API-Key](api/partner-imports.md), [ส่ง IF03](api/data-exports.md), [ร่างสัญญา](integration/contracts.md), [คำถามถึงคู่ทีม](integration/P32-คำถามเพื่อเชื่อมต่อระบบ.docx), โฟลเดอร์ `api/` |
| ข้อกำหนดและ V&V | [RTM ฝั่งพัฒนา](requirements-traceability.md), [งาน V&V](vv/README.md), [CI](ci.md) |
| บันทึกและผลตรวจรุ่นเก่า | [ทะเบียนประวัติ](history/README.md) |

เช็กลิสต์หลักเป็นจุดบันทึกสถานะงานปัจจุบัน ลำดับพัฒนาอยู่ในแผนหลัก ส่วนผลตรวจย้อนหลังระบุวันที่และรุ่นตามหลักฐาน เมื่อจบงานให้ปรับเช็กลิสต์ จุดพัก และเพิ่มผลตรวจใน progress ตามหลักฐานของรอบนั้น
