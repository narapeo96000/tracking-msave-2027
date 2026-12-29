# MSAVE Tracking 2027

ระบบติดตามการติดตั้งคอมพิวเตอร์ พรินเตอร์ และสแกนเนอร์ 6 จังหวัดภาคใต้

หน้าเว็บอยู่บน GitHub Pages ข้อมูลอยู่ใน Google Sheets ผ่าน Apps Script

repo นี้ไม่มีข้อมูลสำนักงานหรือเลขครุภัณฑ์ ข้อมูลตั้งต้นอยู่ใน `Data.gs` ซึ่งวางใน Apps Script เท่านั้นและถูกกันไว้ใน `.gitignore`

## 1. หลังบ้าน (Apps Script)

1. สร้าง Google Sheets ใหม่ แล้วเปิด ส่วนขยาย > Apps Script
2. สร้างไฟล์ Script `Code` (จาก `apps-script/Code.gs`) และ `Data` (จากไฟล์ `Data.gs` ที่ได้รับแยก)
3. ตั้งเขตเวลาของโปรเจกต์เป็น Bangkok
4. รัน `setup` หนึ่งครั้งและอนุญาตสิทธิ์ รหัสเข้าใช้งานของทีมอยู่ในหน้าต่างแจ้งเตือนหรือ Execution log
5. Deploy > New deployment > Web app, Execute as: **Me**, Who has access: **Anyone** แล้วคัดลอก URL ที่ลงท้ายด้วย `/exec`

## 2. หน้าเว็บ (GitHub Pages)

1. วาง URL ใน `config.js` แล้ว commit
2. Settings > Pages > Deploy from a branch > `main` / `(root)`

## โครงสร้าง

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | โครงหน้า |
| `config.js` | URL ของ API |
| `assets/styles.css` | design token และ component |
| `assets/app.js` | หน้าจอและการเรียก API |
| `assets/places.js` | พิกัดพื้นที่บนแผนที่ (ระดับเมือง) |
| `assets/vendor/` | Chart.js 4.4.9 (MIT), Leaflet 1.9.4 (BSD-2) |
| `apps-script/Code.gs` | API, การตรวจสอบข้อมูล และการเขียนชีต |

## ความปลอดภัย

- หน้าแรกเปิดได้โดยไม่ต้องเข้าระบบ แสดงเฉพาะความคืบหน้า ชื่อสำนักงาน ที่อยู่ และเบอร์โทรสำนักงาน (ฟังก์ชัน `public_` ใน `Code.gs`)
- ชื่อผู้ติดต่อ ผู้รับมอบ เลขครุภัณฑ์ S/N หมายเหตุ ผู้รับผิดชอบ ทีม และวันที่ตามแผน ไม่ถูกส่งออกจากหลังบ้านจนกว่าจะใส่รหัสถูกต้อง
- URL ของ API เป็นสาธารณะ ห้าม commit รหัส
- ผู้ที่มีรหัสแก้ข้อมูลได้ทั้งหมด เปลี่ยนรหัสได้จากเมนู "ระบบติดตั้ง" ในชีต
- แก้ `Code.gs` แล้วต้อง Deploy > Manage deployments > New version ใน deployment เดิม เพื่อให้ URL ไม่เปลี่ยน

## อัปเดตหน้าเว็บ

ทุกครั้งที่อัปเดต ให้รัน `./bump.sh` ก่อน commit สคริปต์จะเพิ่มเลขเวอร์ชันท้ายหน้าเว็บ ใส่วันที่ปรับปรุง และเปลี่ยน `?v=` ใน `index.html` เพื่อให้เครื่องของผู้ใช้โหลดไฟล์ใหม่ทันที

## ผู้พัฒนา

IT.MAN.NCC · itman.ncc@gmail.com · 093-1619323
