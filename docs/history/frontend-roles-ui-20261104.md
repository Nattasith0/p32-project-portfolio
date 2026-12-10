> เก็บเป็นประวัติวันที่ 3 ธันวาคม 2569 อ่านงานปัจจุบันที่ [เช็กลิสต์หลัก](../remaining-work-checklist.md) และ จุดพักล่าสุด

# หน้าแสดงรายการบทบาท P32

สถานะ ณ 4 พฤศจิกายน 2569: Frontend API client และหน้า /admin/roles อยู่ในโครงการจริงแล้ว ผู้ช่วยเทียบแปดไฟล์ตรงตัวอย่าง ผู้พัฒนาส่ง tests 34/0, lint 0 warnings/errors, typecheck และ default Turbopack production build ผ่านแล้ว ผู้พัฒนาส่งผล browser กับ Backend จริงครบแล้ว: ภาพรายการ 6 บทบาท/หน้าปฏิเสธสิทธิ์ และข้อความยืนยัน anonymous เห็นลิงก์ Login กับ refresh อยู่เส้นทางเดิมตามสิทธิ์

## โครงสร้าง

- src/app/admin/roles/page.tsx: Server Component ประกอบ AppHeader/breadcrumb/page metadata และ RoleCatalog
- src/components/admin/RoleCatalog.tsx: Client Component เรียก getRoleCatalog จัด states และ reload/AbortController
- src/components/admin/RoleCatalog.css: ใช้สี/ตัวอักษร/รูปแบบเดิมและ class เฉพาะ feature รองรับมือถือ
- src/app/layout.tsx: import feature CSS
- .oxlintrc.json: ข้อยกเว้น only-export-components เฉพาะ Next page ที่ export metadata ตาม convention เช่นเดียวกับ RootLayout เดิม

App.tsx และ Login/Logout components ไม่เปลี่ยนจากงานนี้ การเข้า UI ระยะแรกเปิด URL /admin/roles โดยตรง ส่วนการค้นหาบัญชีและฟอร์มเพิ่ม–ถอนยังต้องทำต่อ หน้า catalog ไม่ใช่รายการสิทธิ์ของผู้ใช้ปัจจุบัน

## สถานะหน้าจอ

| ผล API | พฤติกรรม |
|---|---|
| กำลังโหลด | ข้อความ role=status และปุ่ม reload disabled |
| 200 มีรายการ | ตารางชื่อบทบาท พร้อม caption/column headers และจำนวน |
| 200 ว่าง | สถานะยังไม่มีรายการ |
| 401 | ข้อความให้เข้าสู่ระบบและลิงก์ / |
| 403 | ข้อความไม่มีสิทธิ์และลิงก์หน้าหลัก |
| Server/network/invalid response | ข้อความกลาง, role=alert และรหัสอ้างอิงเมื่อ helper ตรวจ UUID แล้ว |

Reload ล้างข้อมูลเดิมและขอใหม่ ไม่ retry อัตโนมัติ ออกจากหน้าจะ abort คำขอ ไม่อ่าน error body ไปแสดง ไม่ใช้ HTML จากชื่อบทบาท ไม่เก็บ token/สิทธิ์ใน localStorage และไม่ส่ง mutation

## หลักฐานและข้อจำกัด

สำเนาตัวอย่างผ่าน Frontend unit 34/0, lint/typecheck exit 0 และ next build --webpack ที่สร้าง /admin/roles ได้ Default Turbopack ในสำเนาพบ Next package อยู่นอก filesystem root เพราะ node_modules เป็น junction จึงใช้ Webpack เฉพาะการตรวจสำเนา ไม่เปลี่ยน build script/next.config ของโครงการจริง ผู้พัฒนารัน default Turbopack build ในโครงการจริงผ่านแล้ว: compiled 3.9s, TypeScript 2.3s และ prerender /, /admin/roles, /_not-found สำเร็จ ข้อจำกัด junction จึงเป็นของสำเนาตรวจ ไม่ต้องแก้ build script ของโครงการจริง

Chrome headless กับ production staging server และ API fixtures ผ่าน 12 groups: loading, success/semantics/metadata, 768/390/320 no horizontal overflow, empty, forbidden, unauthenticated→Login, safe errors/reference, Tab/Enter retry/visible focus, malformed JSON, network error, escaped HTML role name, unmount/re-entry ภาพ desktop/mobile/error ตรวจด้วยตาแล้ว ไม่ใช่ผล Backend จริงหรือ screen reader/WCAG เต็มระบบ

## ผลตรวจและการยืนยันใน browser จริง

รันจาก frontend:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

จากนั้นเปิด http://localhost:5173/admin/roles บน frontend dev server และ backend เดิม ตรวจ Admin เห็นรายการ/Student ไม่มีสิทธิ์/session ที่ไม่ login มีลิงก์ Login, กด refresh อยู่เส้นทางเดิม, mobile/retry และไม่มีข้อมูลเก่าหลังเปลี่ยนสถานะ

ผลจริงใน browser ของหน้า UI ผ่านตามภาพและคำยืนยันผู้พัฒนาแล้ว รวม Admin/Student/anonymous/refresh เช่นเดียวกับ tests/lint/typecheck/default build ที่ผ่านแล้ว; ผล browser จริงนี้ไม่ขยายเป็นการทดสอบ network error/session expiry/mobile กับ Backend จริงทุกกรณี ซึ่งแยกจาก fixtures ที่ตรวจไว้ ส่วน Backend API/native checks บันทึกใน [รายการบทบาท](../api/roles.md), [เพิ่ม–ถอนบทบาท](../api/role-changes.md) และ [ความคืบหน้า](../progress.md)

## หลักฐาน browser จริงและ checkpoint

วันที่ 4 พฤศจิกายน 2569 ผู้พัฒนาส่งภาพ codex-clipboard-6ddcc2cf-2017-4a3f-a6fe-1afde117fa38.png แสดงตารางครบหกบทบาท และ codex-clipboard-2f2ca3ab-edd2-4ade-8089-3aca49f5f165.png แสดงไม่มีสิทธิ์ ตามลำดับการตรวจ Admin/Student ที่ขอไว้ ภาพไม่แสดงชื่อบัญชีหรือ address bar จึงไม่ใช้ภาพอย่างเดียวอ้างชื่อบัญชี/URL ส่วน anonymous และ refresh ผู้พัฒนายืนยันข้อความว่าผ่านทั้งสองกรณีแล้ว

บันทึก checkpoint source/config แปดไฟล์และเอกสารสามไฟล์ (รวม11) แล้ว: 22da0a2 ผู้พัฒนายืนยัน working tree clean/log ขั้นถัดไปคือ [API ค้นหาบัญชี](../api/users.md)/บทบาทปัจจุบันและฟอร์มเพิ่ม–ถอนตามแผนระยะ 2
