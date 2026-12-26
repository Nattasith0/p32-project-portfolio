# การจัดการ migrations ของ P32

**ฐานพัฒนาปัจจุบัน:** `p32_dev` ลงครบ 59 รายการตามบันทึก 10 ธันวาคม 2569 (รายการสุดท้าย `1794452400000`) โค้ดในโฟลเดอร์ทำงานมี 71 รายการ รอลง 12 รายการคือ `1794456000000`, `1794459600000`, `1794463200000`, `1794466800000`, `1794470400000`, `1794474000000`, `1794477600000`, `1794481200000`, `1794484800000`, `1794488400000`, `1794492000000` และ `1794495600000` ต้องตรวจสถานะจริง สำรอง และได้รับอนุญาตก่อนลง

**ประวัติ — 10 ธันวาคม 2569:** `p32_dev` ลงครบ **58/58 ไม่มีค้าง** หลังสำรอง ซ้อมกู้คืนและลง `1794448800000` (บันทึกตรวจสอบระบบ) บนสำเนาผ่าน ข้อมูลตารางเดิมและไฟล์แนบเท่าเดิม สำรองอยู่ที่ `D:\Class\Project\P32-DevDB-Logs-20261210\` (นอก Git มีข้อมูลบัญชี)

**บันทึกก่อนหน้า — 10 ธันวาคม 2569:** `p32_dev` ลงครบ **57/57 ไม่มีค้าง** หลังสำรอง ซ้อมกู้คืน และลง `1794445200000` (ฟังก์ชันอ่านสถานะงาน ไม่เปลี่ยนตารางหรือข้อมูล) ดู [คิวและหน้าทุกกลุ่ม](api/work-overview.md)

**ประวัติ — 7 ธันวาคม 2569:** `p32_dev` ลงครบ **56/56 ไม่มีค้าง** หลังสำรอง ซ้อมกู้คืน และลง `1794438000000`/`1794441600000` เพื่อแก้ login ตรวจเว็บผ่านแล้ว แหล่งสถานะ `fixture`/`central` ยังปิด ดู [หลักฐานและข้อจำกัด](progress.md#dev-db-portfolio-upgrade-20261207) ข้อความวันที่ก่อนหน้าเป็นประวัติของรอบนั้น

## จุดประสงค์

เก็บการเปลี่ยนโครงสร้างฐานข้อมูลเป็นไฟล์ใน Git
เพื่อให้สมาชิกสร้างและปรับฐานข้อมูลตามลำดับเดียวกันได้

ใช้ node-pg-migrate รุ่น 9.0.0 และเขียน migration ด้วย JavaScript

## บัญชีและค่าตั้ง

| งาน | ไฟล์ส่วนตัว | บัญชี |
|---|---|---|
| Backend ทำงานประจำวัน | backend/.env | p32_app |
| จัดการ migrations | backend/.env.migrations | p32_migrator |

เครื่องใหม่ให้คัดลอก .env.migrations.example เป็น .env.migrations
แล้วตั้งรหัสผ่าน p32_migrator เฉพาะเครื่องตนเอง

ไฟล์ตัวอย่างต้องไม่มีรหัสผ่านจริง
ไฟล์ส่วนตัวต้องไม่อยู่ใน Git

ตัวรันปัจจุบันกำหนดให้ใช้ p32_migrator บนฐาน p32_dev
และปฏิเสธบัญชี superuser

## ตำแหน่งข้อมูล

| Schema | หน้าที่ |
|---|---|
| p32 | พื้นที่สำหรับตารางธุรกิจของระบบ |
| p32_meta | ประวัติ migrations ของเครื่องมือ |
| p32_import_mock | ใบรับผลยืนยันและประวัติรุ่นของแพ็กจำลอง IF01/IF02 |

ตารางประวัติคือ p32_meta.schema_migrations

## คำสั่งใช้งาน

รันจากโฟลเดอร์ backend

ตรวจการเชื่อมต่อของบัญชี migrations:

```powershell
npm.cmd run db:check:migrations
```

ตรวจบัญชีและฐานปลายทางก่อนทำงาน โดยไม่เปลี่ยน schema:

```powershell
npm.cmd run db:migrate:check
```

สร้างไฟล์ migration ใหม่:

```powershell
npm.cmd run db:migrate:create -- ชื่อการเปลี่ยนแปลง --migration-file-language js
```

ตรวจเนื้อหาไฟล์ก่อนรัน แล้วใช้คำสั่งนี้เพื่อรัน migration ที่ยังค้าง:

```powershell
npm.cmd run db:migrate:up
```

คำสั่ง up เปลี่ยนโครงสร้างฐานข้อมูลจริง
เครื่องมือจะตรวจประวัติและข้าม migration ที่รันแล้ว

## Migration ที่มีแล้ว

1793506907556_create-p32-schema.js

สิ่งที่ทำ:
- สร้าง schema p32 โดยมี p32_migrator เป็นเจ้าของ
- ถอนสิทธิ์ทั่วไปของ PUBLIC บน schema นี้
- ให้ p32_app มี USAGE บน p32 แต่ไม่มี CREATE
- ยังไม่สร้างตารางธุรกิจ

p32_meta และตารางประวัติถูกเตรียมโดยตัวเครื่องมือ
ก่อน transaction ของชุด migration

ผลตรวจการรัน migration แรกวันที่ 1 พฤศจิกายน 2569 อยู่ใน [บันทึกพัฒนาบัญชีและ migration](history/auth-and-migration-notes-202611.md)

## Migration สร้างบัญชีผู้ใช้

ไฟล์: 1793509633028_create-users.js

สิ่งที่ทำ:

- สร้างตาราง p32.users
- เก็บบัญชี อีเมล password_hash และสถานะยืนยันอีเมล
- บัญชีใหม่มี is_active เป็น false โดยค่าเริ่มต้น
- ห้ามเปิดใช้บัญชีที่ email_verified_at ยังเป็น NULL
- กำหนด username และ email ไม่ซ้ำ
- ให้ p32_app มี SELECT, INSERT และ UPDATE แต่ไม่มี DELETE
- การตรวจรูปแบบและโดเมนอีเมลใน Backend ยังต้องพัฒนาต่อ

ผลตรวจวันที่ 1 พฤศจิกายน 2569
อ้างอิงผลที่ผู้พัฒนารายงานในบทเรียน:

| กรณีตรวจ | ผลที่พบ |
|---|---|
| ตรวจไวยากรณ์ JavaScript | node --check ไม่รายงานข้อผิดพลาด |
| รัน migration สร้างบัญชี | Applied 1 migration(s) |
| สิทธิ์ p32_app | SELECT/INSERT/UPDATE เป็น true; DELETE เป็น false |
| เปิดบัญชีโดยไม่มีเวลายืนยันอีเมล | ถูกปฏิเสธด้วย users_active_requires_verified_email |
| จำลองยืนยันอีเมลและเปิดบัญชี | UPDATE สำเร็จ |
| ยกเลิกข้อมูลทดสอบ | ROLLBACK สำเร็จ และเหลือ 0 บัญชีทดสอบ |

การ ROLLBACK ข้อมูลทดสอบเป็นการยกเลิก transaction ของข้อมูล
ไม่ใช่การทดสอบ down เพื่อย้อนโครงสร้างฐานข้อมูล

## Migration สร้างบทบาทและความสัมพันธ์บัญชี

ไฟล์: 1793512532893_create-roles-and-user-roles.js

สิ่งที่ทำ:

- สร้าง p32.roles พร้อมรายการบทบาทภายใน 6 รายการ
- สร้าง p32.user_roles รองรับบัญชีหนึ่งมีหลายบทบาท
- เก็บผู้มอบหมายและเวลามอบหมาย
- ให้ p32_app อ่านสองตารางนี้ได้ โดยไม่มี INSERT, UPDATE หรือ DELETE
- ยังไม่มีการมอบหมายบทบาทให้บัญชีใช้งานจริง

ผลตรวจวันที่ 1 พฤศจิกายน 2569
อ้างอิงผลที่ผู้พัฒนารายงานในบทเรียน:

| กรณีตรวจ | ผลที่พบ |
|---|---|
| ตรวจ JavaScript | node --check ไม่รายงานข้อผิดพลาด |
| รัน migration | Applied 1 migration(s) |
| รายการบทบาท | ครบ 6 รายการ |
| สิทธิ์ p32_app บนสองตาราง | SELECT เป็น true; INSERT/UPDATE/DELETE เป็น false |
| บัญชีเดียวมี advisor และ examiner | บันทึกและอ่านได้สองรายการ |
| เพิ่มบทบาทเดิมซ้ำ | ถูกปฏิเสธด้วย user_roles_pkey |
| เพิ่มบทบาทที่ไม่มีอยู่ | ถูกปฏิเสธด้วย user_roles_role_fk |
| ยกเลิกข้อมูลทดสอบ | ROLLBACK สำเร็จ และเหลือ 0 บัญชีทดสอบ |

## Migration สร้างตาราง session

ไฟล์: 1793591551835_create-auth-sessions.js

สิ่งที่ทำ:

- สร้าง p32.auth_sessions พร้อม UUID ของ session และเจ้าของบัญชี
- user_id อ้าง p32.users ผ่าน foreign key
- เก็บเวลาสร้าง หมดอายุ และเพิกถอน
- กำหนดเวลาเป็นค่า finite และ expires_at ต้องอยู่หลัง created_at
- revoked_at เป็น NULL ได้; หากกำหนดต้องไม่อยู่ก่อน created_at
- เตรียม csrf_token_hash เป็น hex ตัวพิมพ์เล็ก 64 ตัว
- มี index ตาม user_id เฉพาะแถวที่ revoked_at เป็น NULL

index ไม่ได้ตัด session ที่หมดอายุออกโดยอัตโนมัติ
โค้ดตรวจ session ต้องตรวจ expires_at และ revoked_at ร่วมกัน
การตรวจรูปแบบ hash ยังไม่ใช่การตรวจ CSRF token จริง

สิทธิ์ p32_app:

| สิทธิ์ | อนุญาต |
|---|---|
| SELECT | ใช่ |
| INSERT | ใช่ |
| UPDATE เฉพาะ revoked_at | ใช่ |
| UPDATE ทั้งตาราง | ไม่ |
| UPDATE expires_at, user_id หรือ csrf_token_hash | ไม่ |
| DELETE และ TRUNCATE | ไม่ |

ผลตรวจวันที่ 2 พฤศจิกายน 2569
อ้างอิงการรันจริงที่ผู้พัฒนารายงานในบทเรียน:

| กรณี | ผล |
|---|---|
| Syntax และ preflight | ผ่าน พร้อม exit 0 |
| Apply migration | Applied 1 migration(s), exit 0 |
| ตรวจสิทธิ์ด้วย p32_app | ทั้ง 9 รายการตรงตามที่กำหนด |
| สร้าง session สมมติ | INSERT 1 และสถานะเริ่มต้นตรงตามคาด |
| เพิกถอน session สมมติ | UPDATE 1 และไม่ผ่านเงื่อนไขใช้งาน |
| แอปแก้ expires_at | permission denied |
| expires_at เท่ากับ created_at | auth_sessions_expiration_valid |
| CSRF hash ผิดรูปแบบ | auth_sessions_csrf_hash_format |
| เจ้าของบัญชีไม่มีอยู่ | auth_sessions_user_fk |
| expires_at เป็น infinity | auth_sessions_expiration_valid |
| revoked_at ก่อน created_at | auth_sessions_revocation_valid |
| หลัง rollback ชุดทดสอบล่าสุด | จำนวนแถวก่อนและหลังเป็น 0 |

ใช้ digest และ session สมมติภายใน transaction ที่ rollback
ผลนี้เป็นการทดสอบ SQL โดยตรง ไม่ใช่ HTTP login/logout
และไม่ใช่การทดสอบ down เพื่อย้อนโครงสร้าง

## Dependency override ของเครื่องมือ migration

backend/package.json คง node-pg-migrate 9.0.0 และกำหนด override ดังนี้:

```json
{
  "overrides": {
    "node-pg-migrate": {
      "glob": "14.0.3"
    }
  }
}
```

ตัวอย่างนี้แสดงเฉพาะส่วน override ไม่ใช่ package.json ทั้งไฟล์
กำหนดเฉพาะ glob ใต้ node-pg-migrate เพื่อแก้ช่องโหว่ของ glob/minimatch
โดยไม่ใช้ npm audit fix --force ซึ่งเสนอ downgrade เครื่องมือข้าม major version

เหตุผลและแหล่งอ้างอิง:

- [glob: GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)
- [minimatch: GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)

ผลตรวจวันที่ 2 พฤศจิกายน 2569:

- Dependency tree: node-pg-migrate 9.0.0 -> glob 14.0.3 -> minimatch 11.0.4
- npm audit รวม dev รายงาน 0 vulnerabilities
- หลัง override unit tests เดิม 34 ผ่าน; หลังเพิ่ม JWT/session auth รวม 54 ผ่าน
- db:migrate:check ผ่าน และ db:migrate:up ได้ Applied 0 migration(s), exit 0
- โฟลเดอร์ทดลองแยกตรวจ import, ค้น/เรียงไฟล์, glob options และสร้าง migration template ผ่าน

Override นี้ข้าม major version ของ glob จึงต้องเก็บ lockfile และตรวจความเข้ากันได้
เมื่ออัปเดตเครื่องมือหรือพิจารณาถอด override ให้ตรวจ audit, การค้นไฟล์ และ migration อีกครั้ง
ผลรันซ้ำ Applied 0 ยังไม่ยืนยันการ apply migration ใหม่หรือ down หลัง override

## ข้อจำกัดปัจจุบัน

- ตัวรันรองรับ check และ up; ยังไม่มีคำสั่งเรียก down
- มีตาราง users, roles, user_roles และ auth_sessions แล้ว
- มี seed บัญชีสมมติสำหรับฐานพัฒนาแล้ว
- ยังไม่มีตารางโครงงานและข้อมูลกระบวนการรายวิชา
- มี Session Repository/Service, JWT helper และ Session Auth Service แล้ว
- ค่าตั้งกุญแจจริง/cookie และ HTTP login/logout ยังต้องพัฒนา
- ยังไม่ได้ทดสอบ down; down ของ migration ตารางใช้ DROP TABLE RESTRICT
- ยังไม่ได้ทดสอบ migration ที่ล้มเหลวระหว่าง transaction
- ยังไม่ได้ทดสอบติดตั้งใหม่ทั้งระบบหรือสำรองและกู้คืน

รายละเอียดเพิ่มเติมอยู่ใน [บัญชีและสิทธิ์](auth.md)
และ [ข้อมูลทดสอบสำหรับพัฒนา](development-seed.md)

## ตารางประวัติการเปลี่ยนบทบาท

วันที่ 4 พฤศจิกายน 2569: 1793757955992_create-user-role-audit.js สร้าง p32.user_role_audit และ index ประวัติรายบัญชีตามเวลา

| คอลัมน์ | หน้าที่ |
|---|---|
| audit_id | UUID ของเหตุการณ์ สร้างโดยฐานข้อมูล |
| target_user_id | บัญชีที่ได้รับ/ถูกถอนบทบาท อ้างอิง p32.users |
| role_code | บทบาท อ้างอิง p32.roles |
| action | assign หรือ revoke |
| actor_user_id | บัญชีผู้ดำเนินการ อ้างอิง p32.users |
| reason | เหตุผล 1–500 ตัวอักษร ไม่มี space หัวท้าย และไม่เป็น whitespace ทั้งหมดตาม CHECK |
| request_id | UUID สำหรับเชื่อมเหตุการณ์กับคำขอ; ไม่กำหนด UNIQUE เพราะคำขอเดียวอาจมีหลายเหตุการณ์ |
| occurred_at | TIMESTAMPTZ ปริยาย clock_timestamp() และต้องเป็นเวลาที่ finite |

FK อ้างอิง users/roles ด้วย ON DELETE RESTRICT ไม่มี FK ไป user_roles เพื่อให้ประวัติยังอยู่หลังถอนบทบาท
Index user_role_audit_target_time_idx ใช้ (target_user_id, occurred_at DESC, audit_id DESC) รองรับการอ่านประวัติรายบัญชีตามลำดับที่แน่นอน

### สิทธิ์และขอบเขต

- เจ้าของตาราง p32_migrator; ถอนสิทธิ์ PUBLIC และให้ p32_app มี SELECT อย่างเดียว
- p32_app ไม่มีสิทธิ์เขียน แก้ ลบ truncate หรือส่งต่อสิทธิ์อ่าน; เจ้าของตารางยังจัดการตารางได้ตามสิทธิ์ PostgreSQL จึงไม่ใช่ audit ที่แก้ไขไม่ได้โดยทุกบัญชี
- ขณะสร้างตารางยังไม่มี API มอบหมาย/ถอนบทบาทหรือ automatic audit; การสร้างตารางไม่เปลี่ยนบทบาทหรือสร้างประวัติย้อนหลัง ฟังก์ชันใน migration ถัดไปบันทึก audit สำหรับการเปลี่ยนผ่านฟังก์ชันตามหัวข้อด้านล่าง
- คำขอเปลี่ยนบทบาทในอนาคตต้องผ่าน Backend authorization/Origin/CSRF และเขียนบทบาทกับประวัติใน transaction เดียวกัน
- down ล็อกตารางและปฏิเสธการลบเมื่อมีประวัติแล้ว ตัวรัน migrations ของโครงการปัจจุบันยังรองรับเฉพาะ check/up ไม่ได้เพิ่มคำสั่ง down

### หลักฐานการตรวจ

- ผู้ช่วยตรวจ syntax และเทียบไฟล์จริงกับตัวอย่างตรงกันก่อนผู้พัฒนารัน
- ตัวอย่างผ่านการตรวจ 15 กลุ่มใน PostgreSQL 18.6 ผ่าน PGlite 0.5.15 แบบ in-memory โดยไม่อ่าน .env ไม่เชื่อม p32_dev และไม่เพิ่ม dependency ใน Backend: defaults, owner, CHECK/action/reason/Unicode/time, NOT NULL/UUID, FKs, ประวัติหลังถอนบทบาท, request_id ซ้ำ, ข้อห้ามลบบัญชีที่อ้างอิง, up/down และสิทธิ์แอป/PUBLIC
- หลักฐานตัวอย่างแยกอยู่ที่ D:/Class/Project/p32-start-audit/user-role-audit/verification/results.json ไม่ใช่การรันกับฐานจริง
- ผู้พัฒนารัน preflight p32_migrator/p32_dev/non-superuser และ up ผ่าน Applied 1/exit 0 แล้ว
- ผู้พัฒนาตรวจฐานจริงด้วย p32_app: เจ้าของ p32_migrator, SELECT=true ส่วน INSERT/UPDATE/DELETE/TRUNCATE/SELECT WITH GRANT OPTION=false และจำนวนประวัติเริ่มต้น 0
- ทดลอง INSERT ด้วย p32_app ได้ permission denied แล้ว ROLLBACK เหลือข้อมูลทดสอบ 0
- ทดลองด้วย p32_migrator เพิ่ม assign ได้หนึ่งแถว; invalid_action ถูก CHECK user_role_audit_action_valid ปฏิเสธ จากนั้น ROLLBACK TO SAVEPOINT และ ROLLBACK สำเร็จ จำนวน remaining_test_audits=0
- ผลฐานจริงข้างต้นไม่ใช่การทดสอบ API เปลี่ยนบทบาท และไม่ได้ทดสอบทุกกรณีของชุด in-memory ซ้ำบน p32_dev

## ฟังก์ชันเปลี่ยนบทบาทพร้อมประวัติ

Migration: 1793762107856_create-user-role-change-function.js (4 พฤศจิกายน 2569)

```sql
p32.change_user_role(
  actor_user_id UUID,
  target_user_id UUID,
  role_code TEXT,
  action TEXT,
  reason TEXT,
  request_id UUID
)
```

คืนหนึ่งแถว changed BOOLEAN / audit_id UUID: true และ UUID เมื่อมีการเปลี่ยนจริง; false และ NULL เมื่อสถานะตามคำขอมีอยู่แล้ว
request_id เป็น correlation ID ไม่ใช่กลไกป้องกัน replay หรือ idempotency key: คำขอต่างกันอาจใช้ request_id เดียวกันได้ และ no-op ไม่เพิ่ม audit ของ change

### สิทธิ์และขอบเขตฟังก์ชัน

- SECURITY DEFINER เจ้าของ p32_migrator, search_path=pg_catalog,pg_temp, ตารางใช้ schema p32 ชัดเจน และไม่มี dynamic SQL
- ถอน EXECUTE ของ PUBLIC และให้ p32_app เรียกได้โดยไม่มี grant option ใน transaction migration เดียวกัน ไม่เพิ่มสิทธิ์ INSERT/UPDATE/DELETE/TRUNCATE ของตารางให้ p32_app
- actor ต้องเป็นผู้ดูแล active/verified ปัจจุบัน โดย Backend เป็นผู้ตรวจตัวตนและส่ง actor จาก session; ฟังก์ชันไม่รับผิดชอบการตรวจ JWT/session หรือ Origin/CSRF
- ตรวจ target, role catalog, action และเหตุผลตรงกับข้อกำหนด audit ก่อนเขียน; assign เฉพาะ target active/verified และ revoke บัญชี inactive ได้
- ไม่เปลี่ยนสถานะเดิมหรือเพิ่ม audit เมื่อเป็น no-op; การแก้ role และ audit สำเร็จด้วยกัน ถ้า audit ล้มเหลว error ต้องส่งต่อและ role write ของคำสั่งถูกย้อนกลับ
- ป้องกันถอนผู้ดูแล active/verified คนสุดท้ายผ่านฟังก์ชันนี้ งานปิด/ลบบัญชีและ owner SQL เป็นขอบเขตที่ต้องพิจารณาแยก ไม่ใช่การรับประกันว่าทุกเส้นทางในอนาคตถูกบังคับแล้ว
- ต้องใช้ READ COMMITTED; VOLATILE ทำให้คำสั่งภายในอ่าน committed state ล่าสุดตาม isolation นี้
- pg_try_advisory_xact_lock(32,1) ใช้ key ร่วม development seed ปฏิเสธเมื่ออีก transaction ถืออยู่ ส่วน user-row locks ใช้ FOR SHARE และยังอาจรอได้ จึงต้องมี timeout ใน repository
- down ลบเฉพาะฟังก์ชัน ไม่ลบ user_roles หรือ audit history; ตัวรันของโครงการยังรองรับเฉพาะ check/up

| SQLSTATE | ความหมาย |
|---|---|
| P3201 | ข้อมูลไม่ถูกต้อง หรือ isolation ไม่ใช่ READ COMMITTED |
| P3202 | ผู้ดำเนินการไม่ใช่ผู้ดูแล active/verified |
| P3203 | ไม่พบบัญชีเป้าหมาย |
| P3204 | ไม่พบบทบาทใน catalog |
| P3205 | บัญชีเป้าหมายยังไม่พร้อมรับบทบาท |
| P3206 | ไม่มีผู้ดูแล active/verified คนอื่นหลังถอน |
| P3207 | อีก transaction ถือ role-change advisory lock |

รหัสนี้เป็น contract ของฐานข้อมูลเท่านั้น ยังไม่ได้ map เป็น HTTP error response

### ผลตรวจตัวอย่างแยกจากฐานจริง

ผู้ช่วยตรวจตัวอย่างผ่าน 21 กลุ่มใน PGlite PostgreSQL 18.6 (in-memory ไม่มี .env/p32_dev และไม่เพิ่ม dependency ใน Backend): owner/search_path/ACL, role/audit writes, no-op, หลายบทบาท, NULL/length/Unicode, actor/target/catalog guards, last-admin/self-demotion, live role recheck, audit failure rollback ทั้ง INSERT/DELETE, temp/search_path shadowing, isolation, outer rollback และ down/up ที่เก็บประวัติไว้
หลักฐาน: D:/Class/Project/p32-start-audit/user-role-change/results.json และ check-function.mjs

### ผล PostgreSQL จริงจากผู้พัฒนา

- Preflight p32_migrator/p32_dev/non-superuser ผ่าน; migration Applied 1/exit 0
- owner=p32_migrator, security_definer=true, search_path=pg_catalog,pg_temp; ACL มีเฉพาะ owner และ p32_app, EXECUTE=true/grant option=false
- user_roles และ user_role_audit ยังให้ p32_app อ่านอย่างเดียว
- ด้วย p32_app: เพิ่ม advisor ให้ student_demo คืน true, เพิ่มซ้ำ false, ถอน true, ถอนซ้ำ false; audit มีเฉพาะ assign/revoke ของ request IDs ลงท้าย 301/303 และหลัง rollback ทั้งช่วง 301–304 เหลือ 0
- active_admins=1; นักศึกษาพยายามเพิ่มสิทธิ์ตนเองได้ ROLE_CHANGE_FORBIDDEN และถอนผู้ดูแลคนสุดท้ายได้ LAST_SYSTEM_ADMIN; rollback เหลือ audit ทดสอบ 0 และบทบาทเดิม admin_demo=system_admin, student_demo=student
- ตรวจสอง connections (24536/22468): ทดสอบสำเร็จด้วย A ถือ advisory key (32,1) โดยตรงและ B เรียกฟังก์ชันได้ ROLE_CHANGE_BUSY แล้ว rollback; หลัง A ปล่อย lock, B เรียก pg_try_advisory_xact_lock(32,1) ได้ true และ rollback ปล่อย lock ของ B แล้ว
- ผลก่อนหน้ายืนยัน cleanup request IDs 501–503 เหลือ audit=0 และ advisor ของ student_demo=0; การทดสอบถือ key โดยตรงรอบท้ายไม่สร้าง role/audit เพิ่ม

ยังไม่ทดสอบบนฐานจริง: fault injection ให้ audit ล้มเหลว, ถอนผู้ดูแลพร้อมกันสองคน และ HTTP role-change flow (ยังไม่พัฒนา) จึงไม่ถือว่าระบบมอบหมายบทบาทครบทั้งระบบแล้ว

## ประวัติการยืนยันแพ็กจำลอง

Migration `1794205565395_create-mock-import-history.js` สร้างสองตารางใน schema `p32_import_mock`

- `batches` เก็บรหัสแพ็ก ใบรับผล ผู้ยืนยัน เวลา ช่วงการศึกษา รุ่นอ้างอิง และค่า digest ของแพ็ก
- `record_versions` เก็บรหัสต้นทาง รุ่น รหัสรายการ ค่า digest และความเชื่อมโยงกับใบรับผล
- คีย์ unique ป้องกันใบรับผลซ้ำต่อแพ็กและประวัติซ้ำต่อรหัสต้นทางและรุ่น foreign key ผูกประวัติกับใบรับผลของช่องทางเดียวกัน
- `p32_app` ได้สิทธิ์อ่านและเพิ่มข้อมูลประวัติ โครงสร้างแยกจากตารางธุรกิจของ P32 และ down ปฏิเสธการลบเมื่อมีประวัติ

PGlite ผ่านการตรวจสิทธิ์ ข้อจำกัดของข้อมูล การย้อนกลับทั้ง transaction เมื่อบันทึกแถวถัดไปไม่สำเร็จ และ down ทั้งกรณีมีประวัติและกรณีตารางว่าง `db:migrate:check` ผ่านบน p32_dev แบบอ่านอย่างเดียว ผู้พัฒนารัน `db:migrate:up` บน p32_dev แล้ว Applied 1 และ exit 0 จากนั้นตรวจ PostgreSQL ด้วย p32_app พบว่าเจ้าของ schema คือ p32_migrator ทั้งสองตารางอนุญาต SELECT และ INSERT และปฏิเสธ UPDATE, DELETE และ TRUNCATE ทดสอบเพิ่มใบรับผลและประวัติ แล้วจงใจเพิ่มรหัสต้นทางและรุ่นซ้ำเพื่อให้ transaction ล้มเหลว หลัง ROLLBACK เหลือใบรับผลและรายการทดสอบ 0/0

ขั้นถัดไปคือประกอบ service ยืนยันให้ตรวจสิทธิ์ผู้ดำเนินการ ตรวจซ้ำด้วยข้อมูลอ้างอิงและประวัติล่าสุด แล้วเขียนใบรับผลกับประวัติใน transaction เดียว การส่งซ้ำที่ digest ตรงต้องคืนใบรับผลเดิม ส่วน digest ที่ขัดแย้งต้องระงับแพ็ก พฤติกรรมนี้รอทดสอบที่ระดับ service และ HTTP

## ข้อมูลความก้าวหน้าตามรุ่นรายงาน

Migration `1794290400000_add-report-progress-details.js` เพิ่ม `progress_summary` และ `next_steps` ใน `p32.report_versions` รายงานที่มีอยู่ใช้ค่า NULL ทั้งคู่ ฟังก์ชันส่งรุ่นใหม่เขียนข้อความและ PDF ใน transaction เดียวกัน ฟังก์ชันอ่านใช้ขอบเขตสิทธิ์จากเส้นทางนักศึกษา ที่ปรึกษา และผู้ดูแลรายวิชาเดิม `p32_app` เข้าถึงข้อมูลผ่านฟังก์ชันตามสิทธิ์ ส่วน down จะหยุดเมื่อพบข้อมูลความก้าวหน้าที่บันทึกแล้วเพื่อรักษาข้อมูล

## แบบข้อมูลและการส่งรายงานรอบแรก

Migration `1794268800000_create-report-workflow.js` เพิ่มรายวิชาที่เปิดสอน โครงงาน การมอบหมาย และตารางรอบส่ง รุ่น และผลตรวจใน schema `p32` ฟังก์ชัน `p32.submit_first_report` ตรวจสมาชิกที่มีบทบาทนักศึกษาและที่ปรึกษาที่ตรวจได้ก่อนสร้างรุ่นแรก `p32_app` ได้สิทธิ์เรียกฟังก์ชันเท่านั้นสำหรับตารางชุดนี้ ส่วน down จะหยุดเมื่อมีข้อมูลรายวิชาอยู่

ตรวจ up/down สิทธิ์ และการกันส่งซ้ำบน PostgreSQL `p32_dev` โดย rollback ทุกครั้ง ผลการตรวจยังไม่บันทึก migration ลงประวัติฐานพัฒนา สำหรับเงื่อนไขเปิด API ดู [แบบข้อมูลรายงาน](report-workflow.md)

## คิวและการส่งกลับแก้ไขของที่ปรึกษา

Migration `1794272400000_add-advisor-report-review.js` เพิ่มฟังก์ชันอ่านคิว ดาวน์โหลด และส่งกลับแก้ไข `p32_app` เรียกได้เฉพาะฟังก์ชันสำหรับ API ฟังก์ชันตรวจบทบาทและการมอบหมายจากฐานข้อมูล การบันทึกผลตรวจล็อกแถวรอบรายงานเพื่อให้ขั้นส่งฉบับแก้ไขและการลงลายเซ็นในอนาคตใช้ล็อกเดียวกัน

ตรวจ up/down การอ่านไฟล์ตามสิทธิ์ และผลส่งกลับแก้ไขบน PostgreSQL `p32_dev` ภายใน transaction ที่ rollback ผลการตรวจยังไม่บันทึก migration ลงประวัติฐานพัฒนา

## การส่งฉบับแก้ไข

Migration `1794276000000_add-student-report-revisions.js` เพิ่มฟังก์ชันอ่านข้อเสนอแนะของรุ่นล่าสุดและส่งฉบับแก้ไข ผู้ส่งต้องเป็นนักศึกษาที่อยู่ในโครงงานและระบุเลขรุ่นล่าสุดที่ที่ปรึกษาส่งกลับ ฟังก์ชันล็อกแถวรอบรายงานร่วมกับขั้นตรวจและเพิ่มฉบับแก้ไขเป็นแถวใหม่ ส่วน down ถอดฟังก์ชันโดยเก็บรายงานและผลตรวจไว้

ตรวจการอ่านข้อเสนอแนะ การป้องกันส่งซ้ำ การเข้าคิวใหม่ และการเก็บไฟล์เดิมบน PostgreSQL `p32_dev` ภายใน transaction ที่ rollback

## PDF ที่ที่ปรึกษาลงลายเซ็นรับรอง

Migration `1794279600000_add-signed-report-approvals.js` เพิ่มตาราง `p32.report_approval_documents` เก็บ PDF ที่รับรองแยกจากต้นฉบับ ผูกกับผลตรวจของรายงานรุ่นเดียวกัน และเก็บค่า SHA-256 ของทั้งสองไฟล์ ฟังก์ชันบันทึกผลผ่านและไฟล์ใน transaction เดียว ส่วนรายการและดาวน์โหลดของผู้ดูแลต้องมีทั้งผลผ่านและไฟล์ที่ผูกตรงกัน ฐานข้อมูลให้ `p32_app` เรียกฟังก์ชันตามสิทธิ์และปิดการเข้าถึงตารางโดยตรง

ตรวจบน PostgreSQL `p32_dev` ทั้ง up/down ขณะตารางว่าง การปฏิเสธ down เมื่อมีไฟล์ และสิทธิ์การอ่านก่อนและหลังรับรอง โดย rollback หลังทดสอบ

## การบันทึกว่าผู้ดูแลรายวิชาตรวจแล้ว

Migration `1794283200000_add-course-manager-report-reviews.js` เพิ่มสถานะ `reviewed` สำหรับขั้นผู้ดูแลรายวิชา และเพิ่มฟังก์ชันอ่านและบันทึกผลตรวจ ฟังก์ชันล็อกแถวรอบรายงานและตรวจว่าเป็นรุ่นล่าสุดที่มี PDF รับรองก่อนเพิ่มผลตรวจครั้งเดียว PostgreSQL `p32_dev` ผ่านการทดสอบแบบ rollback และยืนยันว่า down ปฏิเสธการย้อนเมื่อมีประวัติ `reviewed` อยู่

## คำขอทำโครงงานต่อ

Migration `1794319200000_create-continuation-requests.js` เพิ่มตาราง `p32.continuation_requests` และ `p32.continuation_decisions` แยกไฟล์คำขอจากหลักฐานผลพิจารณาตามฉบับ ฟังก์ชันส่งคำขอล็อกโครงงานก่อนตรวจฉบับล่าสุด ผลพิจารณาบันทึกได้ครั้งเดียวต่อฉบับ และสิทธิ์อยู่ในฟังก์ชันตามสมาชิกโครงงานหรือการมอบหมายผู้ดูแลรายวิชา ส่วน down ปฏิเสธการย้อนถ้ามีคำขออยู่ ลง migration บน `p32_dev` และตรวจส่งคำขอ บันทึกผล และอ่านหลักฐานภายใน transaction ที่ rollback แล้ว [คู่มือ FR06](api/continuation-requests.md)

## คำขอสอบโครงงาน

Migration `1794322800000_create-exam-requests.js` เพิ่ม `p32.exam_requests` เก็บข้อมูลผู้ส่งและ PDF ทั้งสามประเภทพร้อมกันตามฉบับ ฐานข้อมูลให้ `p32_app` เรียกฟังก์ชันตามขอบเขตสมาชิกโครงงานหรือการมอบหมายผู้ดูแลรายวิชา การส่งฉบับเดิมพร้อมกันสร้างได้ครั้งเดียว ส่วน down ปฏิเสธการย้อนถ้ามีคำขออยู่ ลง migration บน `p32_dev` และตรวจส่ง ดูรายการ และดาวน์โหลดไฟล์ทั้งสามประเภทแบบ rollback แล้ว [คู่มือ FR07](api/exam-requests.md)

## ผลตรวจเอกสารและสิทธิ์สอบ

Migration `1794326400000_create-exam-request-reviews.js` เพิ่มผลตรวจและผลสิทธิ์สอบแยกตามรหัสคำขอ ผลสิทธิ์สอบต้องอ้างถึงผลตรวจว่าเอกสารครบและมี PDF หลักฐาน การส่งฉบับแก้ไขใช้รหัสฉบับล่าสุดที่ถูกส่งกลับ ส่วน down ปฏิเสธการย้อนถ้ามีผลตรวจอยู่ ลงบน `p32_dev` และตรวจการบันทึกกับสิทธิ์อ่านไฟล์แบบ rollback แล้ว

## กำหนดสอบและกรรมการ

Migration `1794330000000_create-exam-schedules.js` เพิ่มกำหนดสอบและกรรมการแยกตามฉบับของกำหนดการ ฟังก์ชันเขียนล็อกคำขอ ตรวจสิทธิ์สอบและเลขฉบับก่อนเพิ่มกำหนดใหม่ ฟังก์ชันอ่านไฟล์ใช้ฉบับปัจจุบันและขอบเขตที่ได้รับมอบหมาย ส่วน down ปฏิเสธการย้อนเมื่อมีกำหนดสอบอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## ผลสอบและเอกสารประเมิน

Migration `1794333600000_create-exam-results.js` เพิ่มผลสอบและการมอบหมายตามฉบับกำหนดสอบ ให้ `p32_app` เรียกฟังก์ชันตามสิทธิ์และจำกัดการดาวน์โหลดเอกสารประเมิน ผลสอบกับการแก้กำหนดใช้ล็อกแถวคำขอเดียวกัน ส่วน down ปฏิเสธการย้อนเมื่อมีผลสอบหรือการมอบหมายอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## การตรวจแก้ไขหลังสอบ

Migration `1794337200000_create-exam-corrections.js` เพิ่มรายการแก้ไข ฉบับ PDF และผลตรวจรายข้อเฉพาะผลสอบผ่านแบบต้องแก้ไข ฟังก์ชันเขียนล็อกแถวผลสอบและตรวจสิทธิ์กับฉบับล่าสุดก่อนบันทึก ส่วน down ปฏิเสธการย้อนเมื่อมีรายการหรือฉบับแก้ไขอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## การส่งเล่มและตรวจตามเช็กลิสต์

Migration `1794340800000_create-thesis-reviews.js` เพิ่มตารางฉบับเล่มและผลตรวจตามฉบับ พร้อมเก็บรายการตรวจและรุ่นเช็กลิสต์ ฟังก์ชันเขียนล็อกแถวผลสอบและตรวจสถานะตามฉบับก่อนบันทึก ส่วน down ปฏิเสธการย้อนถ้ามีเล่มอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## การพิจารณาอนุมัติเข้าเล่ม

Migration `1794344400000_create-thesis-binding-decisions.js` เพิ่มผลพิจารณาของผู้ดูแลรายวิชาโดยอ้างอิงฉบับที่ที่ปรึกษารับรอง ใช้ล็อกแถวผลสอบร่วมกับการส่งและตรวจเล่ม ส่วน down ปฏิเสธการย้อนเมื่อมีผลพิจารณาอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## การบันทึกกรณีพิเศษ

Migration `1794348000000_create-special-cases.js` เพิ่มตารางกรณี ผลพิจารณา และประวัติมอบหมายผู้บันทึก ใช้ขอบเขตโครงงานและล็อกแถวโครงงานตอนบันทึกหรือเปลี่ยนผู้ได้รับมอบหมาย ส่วน down ปฏิเสธการย้อนเมื่อมีกรณีหรือประวัติการมอบหมาย ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

## ฉบับร่าง Digital Portfolio

Migration `1794351600000_create-portfolio-drafts.js` เพิ่มฉบับร่างส่วนตัวต่อสมาชิกและโครงงาน ผูกการอ่านเขียนกับสมาชิกปัจจุบัน และใช้เลขฉบับป้องกันการบันทึกทับ ส่วน down ปฏิเสธการย้อนเมื่อมีฉบับร่างอยู่ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว [คู่มือ FR15](api/portfolio.md)

Migration `1794355200000_add-portfolio-preview-selection.js` เพิ่มตัวเลือกแสดงในหน้าตัวอย่างส่วนตัวสำหรับแต่ละฉบับร่าง ค่าเริ่มต้นเป็นซ่อน ตรวจความเป็นสมาชิกและเลขฉบับก่อนเปลี่ยนค่า ส่วน down ปฏิเสธการย้อนเมื่อมีผลงานที่เลือกแสดง ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

Migration `1794358800000_add-portfolio-attachments.js` เพิ่มตาราง PDF ส่วนตัว ผูกกับฉบับร่างและเก็บเวลายืนยันสิทธิ์ จำกัดขนาด 5 MiB และตรวจเจ้าของปัจจุบันกับเลขฉบับก่อนเปลี่ยนหรือลบไฟล์ ส่วน down ปฏิเสธการย้อนเมื่อมีไฟล์แนบ ลงบน `p32_dev` และตรวจแบบ rollback แล้ว

Migration `1794362400000_add-portfolio-sharing.js` เพิ่มค่าเปิดชมผลงานและดาวน์โหลด PDF ซึ่งเริ่มจากปิด ตรวจเจ้าของและเลขฉบับก่อนบันทึก และปิดสิทธิ์ดาวน์โหลดเมื่อแทนที่ไฟล์ ส่วน down ปฏิเสธการย้อนเมื่อมีตัวเลือกเปิดชมอยู่ ลงบน `p32_dev` แล้ว


## หน้ารวมเอกสารย้อนหลัง — migration 1794412800000

เพิ่มฟังก์ชันอ่านอย่างเดียว 4 ฟังก์ชัน ไม่เปลี่ยนตารางหรือข้อมูล `p32_app` เรียกได้เฉพาะ `list_document_projects` และ `list_project_documents` `down` ลบฟังก์ชันเหล่านี้โดยหลักฐานไม่หาย ยังไม่ได้ลงฐานพัฒนาของเจ้าของ ดู [API](api/document-history.md)

## ผู้ส่ง/ผู้ตรวจในประวัติรายงาน — migration 1794409200000

ปรับเฉพาะ `p32.list_student_report_round_history` ให้คืนผู้ส่งและผลตรวจขั้นที่ปรึกษารายฉบับ ไม่เปลี่ยนตารางหรือข้อมูล `down` คืนฟังก์ชันของ `1794384000000` ยังไม่ได้ลงฐานพัฒนาของเจ้าของ ดู [ผลตรวจ](progress.md#report-actors-verification)

## กรรมการในหลักสูตร — migration 1794405600000

เพิ่ม `exam_schedule_members.affiliation` ที่เป็น `internal_program` หรือ NULL และปรับฟังก์ชันบันทึกให้ต้องมีกรรมการในหลักสูตรอย่างน้อย 2 คนแยกจากประธานและที่ปรึกษา ข้อมูลเก่ายังคง NULL โดยไม่แก้ย้อนหลัง

ต้องใช้ Backend/Frontend ชุดที่ส่งสังกัดพร้อม migration นี้ client เก่าที่ไม่มีสังกัดจะบันทึกฉบับใหม่ไม่ได้ `down` คืนฟังก์ชันเดิมโดยเก็บคอลัมน์และหลักฐานสังกัดไว้ `up` ลงซ้ำหลัง rollback ได้ ต้องตรวจฐานปลายทางและสำรองตามขั้นตอนเดิม งานวันที่ 2 ธันวาคม 2569 ทดสอบเฉพาะฐานแยก ยังไม่ได้ลงฐานพัฒนาของเจ้าของ ดู [ผลตรวจ](progress.md#internal-committee-verification) และ [ตรวจซ้ำรวม rollback วันที่ 3 ธันวาคม](progress.md#committee-review-verification)

## ช่วงรับรายงานและข้อยกเว้น — migration 1794416400000

`1794416400000_add-report-submission-windows.js` เพิ่มตาราง `report_windows`, `report_window_revisions`, `report_version_receipts`, `report_late_exceptions` (ไม่ให้ `p32_app` อ่านเขียนตรง) ฟังก์ชันจัดการและอ่านช่วงรับ/ข้อยกเว้น และแทนเนื้อหา `p32.submit_report_for_round` ให้บังคับช่วงรับ

- ถอนสิทธิ์ `p32_app` จาก `submit_first_report`, `submit_report_revision`, `submit_report_with_progress` ซึ่งข้ามกฎช่วงรับได้ ต้องใช้ Backend ชุดนี้คู่กับ migration
- ไม่เติมหลักฐานช่วงรับให้ข้อมูลเดิม
- **หลัง up ต้องตั้งช่วงรับที่ `/courses/manage` ก่อน จึงส่งรายงานได้**
- `down` ปฏิเสธเมื่อมีช่วงรับ หลักฐานช่วงรับ หรือข้อยกเว้นแล้ว เมื่อยังว่างจะคืนฟังก์ชันส่งของ `1794312000000` และสิทธิ์เดิม

วันที่ 3 ธันวาคม 2569 ทดสอบเฉพาะฐานแยก (PGlite และ PostgreSQL คลัสเตอร์ชั่วคราว) ยังไม่ได้ลง `p32_dev` ดู [ผลตรวจ](progress.md#plan12-verification)

## การรับรองคำขอสอบ — migration 1794423600000

`1794423600000_add-exam-advisor-certification.js` ต้องใช้คู่กับ Backend/Frontend ชุดเดียวกัน

- เพิ่มตาราง `exam_advisor_reviews` และ `exam_similarity_checks` (`p32_app` อ่านเขียนตรงไม่ได้) ฟังก์ชันคิว/บันทึกของที่ปรึกษา ผลตรวจความซ้ำ และการเปิดไฟล์
- เปลี่ยนชื่อฟังก์ชันเดิมเป็น `*_before_certification` และถอนสิทธิ์ `p32_app` เพื่อให้ `down` คืนได้ตรงเดิม
- ไม่แก้หรือเติมข้อมูลเดิม คำขอที่รอตรวจกลับไปรอที่ปรึกษา คำขอเอกสารครบที่ยังไม่ลงสิทธิ์ต้องรับรองก่อน ([ตารางข้อมูลเดิม](api/exam-requests.md))
- **หลัง up ให้ตรวจว่าทุกโครงงานที่มีคำขอค้างมีบัญชีที่ปรึกษา** มิฉะนั้นคำขอจะไม่มีผู้รับรอง
- `down` ปฏิเสธเมื่อมีการรับรองหรือผลตรวจความซ้ำแล้ว

วันที่ 3 ธันวาคม 2569 ทดสอบเฉพาะฐานแยก ยังไม่ได้ลง `p32_dev`

## กติกาช่วงรับที่เจ้าของยืนยัน — migration 1794420000000

`1794420000000_confirm-report-window-rules.js` ต้องลงต่อจาก `1794416400000` และใช้คู่กับ Backend/Frontend ชุดเดียวกัน

- เพิ่มวันหมดอายุและการยกเลิกใน `report_late_exceptions` และช่วงของรอบต้นทาง ณ เวลารับใน `report_version_receipts` (trigger เติมให้ฉบับใหม่)
- แทนฟังก์ชันกฎรับงาน กำหนดช่วงรับ สถานะนักศึกษา หลักฐาน และรายการข้อยกเว้น เปลี่ยน `record_report_exception` ให้รับวันหมดอายุ เพิ่ม `cancel_report_exception`, `set_report_exception_expiry`
- ข้อมูลรอบแรก: ข้อยกเว้นเดิมไม่มีวันหมดอายุ (ใช้ไม่ได้จนผู้พิจารณากำหนด) การใช้สิทธิ์และรุ่นเดิมคงอยู่ ช่วงต้นทางเติมเฉพาะฉบับที่รับผ่านช่วงของรอบตัวเอง ฉบับอื่นเป็น “ไม่มีข้อมูล” ช่วงรับที่ซ้อนกันอยู่เดิมไม่ถูกแก้
- `down` ปฏิเสธเมื่อมีวันหมดอายุ การยกเลิก หรือหลักฐานช่วงต้นทางที่สร้างคืนไม่ได้ เมื่อยังไม่มีจะคืนฟังก์ชันของ `1794416400000` โดยอ่านนิยามจากไฟล์นั้น

ซ้อมยกระดับจากข้อมูลรอบแรกใน transaction ที่ rollback และทดสอบ down/up ในฐานแยก ยังไม่ได้ลง `p32_dev` ดู [ผลตรวจรอบแก้](progress.md#plan12-fix-verification)


## ผลและหลักฐานตรวจภายนอกก่อนมีสิทธิ์สอบ — migration 1794427200000

`1794427200000_require-exam-similarity-evidence.js` ลงต่อจาก `1794423600000` และใช้คู่กับ Backend/Frontend ของรอบนี้

- เจ้าของยืนยัน 3 ธันวาคม 2569: `eligible` ต้องมีผลและ PDF รายงานตรง request ID และ SHA-256 ของร่างเล่มฉบับนั้น ส่วน `documents_complete` และ `ineligible` คงเงื่อนไขเดิม ไม่อนุมัติจากค่าร้อยละโดยอัตโนมัติ
- ไม่แก้ตารางหรือผลสิทธิ์สอบเดิม ไม่สร้างหลักฐานย้อนหลัง ใช้ lock โครงงานเดียวกับการบันทึกผลตรวจภายนอกและการส่งฉบับใหม่
- ถอนสิทธิ์ runtime ของฟังก์ชันเดิมที่เปลี่ยนชื่อไว้ เพื่อไม่ให้เรียกข้ามกฎใหม่
- `down` คืนฟังก์ชัน/สิทธิ์ก่อนกฎนี้โดยไม่ลบข้อมูล จึงทำให้กลับไปบันทึกมีสิทธิ์ได้โดยไม่มีผลตรวจ ต้องใช้เฉพาะเมื่อเจ้าของอนุมัติการย้อนกติกา
- ฉบับที่ลงผลสิทธิ์แล้วคืน `conflict` ไม่ใช่ `similarity_required` (แก้ตอนตรวจปิดงาน 4 ธันวาคม 2569 ก่อน commit ฐานทดลองที่เคยลงไฟล์รุ่นก่อนต้องสร้างใหม่)
- ทดสอบ down/up บน PostgreSQL ชั่วคราวแล้ว และมี migration นี้ในประวัติ `p32_dev` ก่อนลง PLAN-14/10 วันที่ 6 ธันวาคม 2569 ([สถานะฐานปัจจุบัน](progress.md#dev-db-migrated-20261206))

## ประเมินทำต่อ วันประกาศผล และช่วงคำร้อง I — migration 1794430800000

`1794430800000_add-plan14-evaluation-and-periods.js` ลงต่อจาก `1794427200000` และใช้คู่กับ Backend/Frontend ของ PLAN-14 เพิ่มตาราง `continuation_assessments`, `continuation_exceptions`, `exam_result_announcements`, `special_case_incomplete_periods` ต่อเติมฟังก์ชันอ่านเดิมและฟังก์ชันบันทึกผลกรณีพิเศษ โดยเก็บของเดิมชื่อ `*_before_plan14` ไม่แก้หรือเติมข้อมูลเก่า `down` คืนฟังก์ชันเดิมได้เมื่อยังไม่มีข้อมูลใหม่ และปฏิเสธเมื่อมีผลประเมิน วันประกาศ หรือช่วง I แล้ว

ตรวจด้วย `checks/plan14-migration.mjs` และ PostgreSQL ในคลัสเตอร์ชั่วคราว 5 ธันวาคม 2569 ([ผล lab](progress.md#plan14-verification)) **ลงใน `p32_dev` แล้ว 6 ธันวาคม 2569** ตามคำสั่งเจ้าของ หลังสำรองและซ้อมกู้คืน พร้อมตรวจข้อมูลเดิมและสิทธิ์แอป ([ผลติดตั้ง](progress.md#dev-db-migrated-20261206))

## หลักฐานเข้าเล่มและส่งเล่ม — migration 1794434400000

`1794434400000_add-thesis-delivery-evidence.js` ลงต่อจาก `1794430800000` และใช้คู่กับ Backend/Frontend ของ PLAN-10 เพิ่มตาราง `thesis_receipt_submissions`, `thesis_receipt_reviews` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) ฟังก์ชันส่ง ตรวจ อ่าน และดาวน์โหลด และต่อเติม `list_course_manager_theses` กับ `project_document_rows` โดยเก็บของเดิมชื่อ `*_before_plan10` ไม่แก้หรือเติมข้อมูลเก่า เล่มที่อนุมัติไว้ก่อนแสดงเป็น "รอหลักฐานส่งเล่ม" `down` คืนฟังก์ชันและสิทธิ์เดิมได้เมื่อยังไม่มีหลักฐาน และปฏิเสธเมื่อมีหลักฐานแล้ว

ตรวจด้วย `checks/plan10-migration.mjs` และ PostgreSQL ในคลัสเตอร์ชั่วคราว 5 ธันวาคม 2569 ([ผล lab](progress.md#plan10-verification)) **ลงใน `p32_dev` แล้ว 6 ธันวาคม 2569** ต่อจาก `1794430800000` ใน transaction เดียว หลังสำรองและซ้อมกู้คืน ตรวจข้อมูลเดิมและสิทธิ์แอปผ่าน ([ผลติดตั้ง](progress.md#dev-db-migrated-20261206)) ยังไม่ได้ตรวจ flow ผ่านหน้าเว็บกับฐานนี้

## โปรไฟล์บัญชีและสิทธิ์ผู้ชม Portfolio — migration 1794438000000 และ 1794441600000

`1794438000000_add-account-profiles.js` เพิ่ม `p32.user_profiles` (รุ่น รูป WebP ไม่เกิน 512 KiB เลขเวอร์ชันรูป) และฟังก์ชัน `get_my_profile`, `update_my_display_name`, `set_my_avatar`, `get_my_avatar`, `get_my_avatar_version` แก้ชื่อผ่านฟังก์ชันเท่านั้น `down` ปฏิเสธเมื่อมีรูปหรือรุ่น > 0

`1794441600000_add-portfolio-viewer-access.js` ลงต่อจากตัวแรก เพิ่ม `portfolio_drafts.share_id` (รหัสทึบต่อผลงาน), `internal_student_status_sources` (`fixture`, `central` ปิดเป็นค่าตั้งต้น), `internal_student_statuses` (ปิดสิทธิ์จาก `PUBLIC` และ `p32_app`) และฟังก์ชันของผู้ชม `get_portfolio_viewer_status`, `list_shared_portfolios`, `get_shared_portfolio`, `get_shared_portfolio_attachment`, `get_shared_portfolio_owner_avatar`, `list_portfolio_sharing_states` ไม่แก้ไฟล์ migration เดิม `down` ปฏิเสธเมื่อมีแถวสถานะหรือแหล่งที่เปิดอยู่

ตรวจใน lab 7 ธันวาคม 2569: ชุด PGlite/HTTP, restore drill บน PostgreSQL ชั่วคราว (57 ตาราง รูปโปรไฟล์ตรง SHA-256 หลังกู้คืน) และ Edge ([ผล](progress.md#portfolio-profile-verification)) **ลงใน `p32_dev` แล้ว 7 ธันวาคม 2569** ตามคำสั่งเจ้าของ หลังสำรองและซ้อมกู้คืนผ่าน ตอนนี้ครบ 56/56 และ login/โปรไฟล์ใช้ได้ แหล่ง `fixture` กับ `central` ยังปิด ไม่มีข้อมูลยืนยันสถานะจริง ([ผลติดตั้งและตรวจเว็บ](progress.md#dev-db-portfolio-upgrade-20261207)) สำหรับฐานอื่นต้องสำรองและตรวจ schema ตามลำดับก่อนติดตั้งเช่นเดิม

## รูปลายเซ็นของที่ปรึกษา — migration 1794459600000

`1794459600000_add-signature-images.js` ลงต่อจาก `1794456000000` เพิ่มตาราง `signature_images` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) ฟังก์ชัน `get_my_signature`, `set_my_signature` เรื่องยินยอม `signature` และประกาศฉบับร่าง 0.2 `down` ปฏิเสธเมื่อมีรูป ความยินยอม หรือการรับทราบที่อ้างประกาศ 0.2

ต้องลงคู่กับ Backend/Frontend ชุดเดียวกัน เพราะหน้าเว็บใหม่อ่านสถานะยินยอมสามเรื่อง ตรวจใน lab 24 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`** (รวมทั้ง `1794456000000`)

## ลงลายเซ็นในรายงาน — migration 1794463200000

`1794463200000_add-report-signatures.js` ลงต่อจาก `1794459600000` เพิ่มตาราง `report_signatures` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) ฟังก์ชัน `get_report_signing_material` และ `approve_report_with_signature` ไม่แก้ฟังก์ชันหรือข้อมูลเดิม `down` ปฏิเสธเมื่อมีการลงลายเซ็นแล้ว ตรวจใน lab 24 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`**

## ลงลายเซ็นในคำขอสอบ — migration 1794466800000

`1794466800000_add-exam-signatures.js` ลงต่อจาก `1794463200000` เพิ่มตาราง `exam_signatures` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) ฟังก์ชัน `count_advised_students`, `get_exam_signing_material` และ `certify_exam_request_with_signature` ไม่แก้ฟังก์ชันหรือข้อมูลเดิม `down` ปฏิเสธเมื่อมีการลงลายเซ็นแล้ว ตรวจใน lab 24 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`**

## แจ้งเตือนรายงานทางอีเมล — migration 1794470400000

`1794470400000_add-email-notifications.js` ลงต่อจาก `1794466800000` เพิ่มตาราง `notification_settings`, `email_deliveries`, `email_delivery_attempts` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) trigger หลังเพิ่มแถวใน `report_versions` และ `report_reviews` ฟังก์ชันตั้งค่า/จอง/บันทึกผล และประกาศฉบับร่าง 0.3 `down` ปฏิเสธเมื่อมีการตั้งค่า รายการส่ง หรือการรับทราบที่อ้างประกาศ 0.3 ตรวจใน lab 24 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`**

## สิ้นสุดการมอบหมายกรณีพิเศษ — migration 1794474000000

`1794474000000_end-special-case-delegations.js` ลงต่อจาก `1794470400000` ให้ `special_case_delegations.assigned_by` เป็น `NULL` ได้เฉพาะแถวที่ระบบสิ้นสุดให้ เพิ่ม trigger ตอน commit ที่ `project_participants`, `user_roles` และ `exam_schedule_revisions` และเปลี่ยนกฎใน `can_record_special_case` กับ `set_special_case_recorder` **ตอนลงจะสิ้นสุดการมอบหมายเดิมที่ผู้รับไม่ได้อยู่ในโครงงาน** โดยเพิ่มแถวประวัติ ไม่ลบข้อมูล `down` ปฏิเสธเมื่อมีแถวที่ระบบสิ้นสุดให้ ตรวจใน lab 24 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`**

## รับข้อมูล IF01/IF02 — migration 1794477600000

`1794477600000_add-data-imports.js` ลงต่อจาก `1794474000000` เพิ่ม 7 ตาราง `import_batches`, `import_records`, `course_offering_refs`, `person_refs`, `person_ref_events`, `project_sources`, `project_person_refs` (ปิดสิทธิ์ตรงจาก `PUBLIC` และ `p32_app`) และฟังก์ชันตรวจ/ยืนยัน/จับคู่ ไม่แก้ตารางหรือข้อมูลเดิม `down` ปฏิเสธเมื่อมีแพ็กที่ยืนยันแล้ว ดู [กติกา](api/data-imports.md)

## อีเมลแจ้งเตือนของคำขอ การสอบ และเล่ม — migration 1794481200000

`1794481200000_extend-email-notifications.js` ลงต่อจาก `1794477600000` ไม่เพิ่มตารางและไม่แก้ข้อมูลเดิม เพิ่ม trigger หลังเพิ่มแถวใน 16 ตารางของคำขอ การสอบ แก้หลังสอบ เล่ม และข้อยกเว้นรายงาน เพิ่มผู้รับ `examiner` ใน `email_deliveries` และสร้าง `email_recipients`, `queue_email`, `claim_email_deliveries` ใหม่ (ตัวหลังคืนคอลัมน์ `topic` เพิ่ม จึงต้องลงคู่กับ Backend ชุดเดียวกัน) มี trigger ล็อกโครงงานก่อนบันทึกผลคำขอทำต่อ ป้องกันการรอกันเองกับการประเมินของที่ปรึกษา `down` ปฏิเสธเมื่อมีรายการอีเมลที่ไม่ใช่รายงาน ตรวจใน lab 25 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`** ดู [กติกา](api/email-notifications.md)

## ประกาศความเป็นส่วนตัวฉบับร่าง 0.4 — migration 1794484800000

`1794484800000_describe-email-content-in-notice.js` ลงต่อจาก `1794481200000` เพิ่มประกาศหนึ่งแถว ไม่แก้ตารางหรือข้อมูลเดิม `down` ปฏิเสธเมื่อมีการรับทราบหรือความยินยอมที่อ้าง 0.4 ตรวจใน lab 25 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`**

## แจ้งเตือนทาง LINE — migration 1794488400000

`1794488400000_add-line-notifications.js` ลงต่อจาก `1794484800000` เพิ่มตาราง `line_links` และ `line_link_codes` คอลัมน์ `notification_settings.line_enabled`, `email_deliveries.channel` และ `retry_key` (แถวเดิมเป็นช่องทางอีเมล) เปลี่ยนฟังก์ชันคิวให้รองรับสองช่องทาง และเพิ่มประกาศฉบับร่าง 0.5 `down` ปฏิเสธเมื่อมีบัญชี LINE ที่เชื่อมอยู่ รายการส่งทาง LINE หรือการรับทราบ 0.5 ตรวจแล้วว่าย้อนกลับได้โครงสร้างและฟังก์ชันเท่าเดิม ตรวจใน lab 25 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`** Backend ชุดนี้ต้องใช้คู่กับ migration นี้

## ส่ง IF03 ให้ P1P2 — migration 1794492000000

`1794492000000_add-data-exports.js` ลงต่อจาก `1794488400000` เพิ่ม 3 ตาราง `export_batches`, `export_records`, `export_attempts` และ 6 ฟังก์ชัน ไม่แก้ตารางหรือฟังก์ชันเดิม บทบาท `p32_app` เข้าถึงผ่านฟังก์ชันเท่านั้น `down` ปฏิเสธเมื่อมีแพ็กที่เตรียมแล้ว ตรวจใน lab 25 ธันวาคม 2569 **ยังไม่ลงใน `p32_dev`** Backend ชุดนี้ต้องใช้คู่กับ migration นี้

## รับแพ็กจากระบบต้นทางด้วย X-API-Key — migration 1794495600000

`1794495600000_add-partner-api.js` ลงต่อจาก `1794492000000` เพิ่ม 2 ตาราง `partner_api_keys`, `received_batches` ฟังก์ชัน 9 ตัว และ trigger `import_batches_close_received` บน `import_batches` ไม่แก้ข้อมูลหรือฟังก์ชันเดิม บทบาท `p32_app` เข้าถึงผ่านฟังก์ชันเท่านั้น และออกกุญแจไม่ได้ `down` ปฏิเสธเมื่อเคยออกกุญแจแล้ว ตรวจใน lab 25 ธันวาคม 2569 ยังไม่ลง `p32_dev` ([กติกา](api/partner-imports.md))
