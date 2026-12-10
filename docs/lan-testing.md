# ทดสอบ P32 ในเครือข่ายเดียวกัน

ใช้บัญชีและข้อมูลสาธิตบนเครือข่ายที่ทีมไว้ใจ โหมดนี้ใช้ HTTP สำหรับ development
Frontend รับที่ private IPv4 ของเครื่อง ส่วน Backend และ PostgreSQL อยู่ในเครื่อง

จาก Coding ให้หยุด Backend/Frontend ชุดเดิมก่อน แล้วรัน:

    npm.cmd --prefix frontend run dev:lan

เลือก IP เองได้ เช่น:

    npm.cmd --prefix frontend run dev:lan -- 10.21.39.53

ให้ทุกเครื่องรวมถึงเจ้าของเว็บเปิด URL ที่สคริปต์แสดง เช่น http://10.21.39.53:5173
เพื่อให้ตรงกับ Origin ที่ Backend ตรวจ IP อาจเปลี่ยนเมื่อเปลี่ยนเครือข่าย
สคริปต์เปิด Backend และ Frontend ให้ทั้งคู่ กด Ctrl+C เพื่อหยุด

เปิด Firewall ครั้งแรกผ่าน PowerShell แบบ Run as Administrator:

    & '.\scripts\enable-lan-firewall.ps1' -LanAddress 10.21.39.53

กฎ P32-LAN-Web-5173 อนุญาตเฉพาะ TCP 5173, IP เครื่องนี้, โปรแกรม Node และ LocalSubnet
ไม่ต้องเปิด 3001 หรือ 5432 ถ้า IP เปลี่ยนให้รันสคริปต์ Firewall ด้วย IP ใหม่

เมื่อเลิกใช้ ปิดกฎได้จาก PowerShell แบบ Administrator:

    Disable-NetFirewallRule -Name P32-LAN-Web-5173

ไฟล์ .env เดิมไม่ถูกแก้ ตัวเปิด LAN ส่ง P32_WEB_ORIGIN และ P32_ALLOW_LAN_HTTP=true เฉพาะ process
อนุญาต private IPv4 HTTP เฉพาะ development ที่เปิดใช้โดยชัดแจ้ง; production ยังต้อง HTTPS
Origin/CSRF/session และสิทธิ์ของ API ยังคงตรวจตามปกติ

ทดสอบจากเครื่องเพื่อน: เปิด URL, Login, reload, เปิดหน้าตามบทบาท และ Logout
บางเครือข่ายโรงเรียนหรือ Guest Wi-Fi แยกเครื่องลูกข่าย จึงต้องตรวจจากเครื่องเพื่อนจริง

ถ้าเป็นเซสชันเบื้องหลังที่เริ่มให้ในรอบนี้ ให้หยุดด้วย:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop-lan.ps1


## กล่องบัญชีทดลองบนหน้า Login

โหมด dev:lan จะแสดงบัญชีสาธิต student_demo, advisor_report_demo และ course_manager_report_demo
โดยอ่านเฉพาะรหัสผ่านสามช่องที่ตรงกันจาก backend/.env.seed ผ่าน process ที่รันในเครื่อง
ไม่เปลี่ยนรหัสผ่านเดิม ไม่ฝังค่าจริงใน source code และไม่ส่งรหัสผ่านผู้ดูแลระบบหรือกุญแจอื่น
บัญชีทั้งสามต้องมีรหัสผ่านตรงกับข้อมูล seed ในฐานพัฒนา ก่อนเผยแพร่ให้ผู้ทดลอง

กล่องอยู่มุมขวาล่างของเนื้อหาหน้า Login พับได้ และไหลต่อจากฟอร์มบนมือถือ
คัดลอกชื่อบัญชีหรือรหัสผ่านแยกกัน แล้ววางในฟอร์มเอง ไม่มีการ Login หรือกรอกอัตโนมัติ
HTTP LAN ใช้กลไกคัดลอกสำรองเมื่อ Clipboard API ไม่พร้อม ถ้าคัดลอกไม่ได้ให้เลือกข้อความเอง
กล่องหายเมื่อเข้าสู่ระบบ เส้นทาง /demo-accounts ตอบ no-store และปิดเป็น 404 ใน production หรือเมื่อไม่เปิด demo
การรัน npm run dev ปกติไม่เปิดเผยบัญชีทดลอง
