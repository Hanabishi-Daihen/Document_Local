# Approval Drawing (AC / AD) — Design

> โมดูลใหม่ใน Manual Hub (โหมด **📐 Approval Drawing** ที่แถบด้านบน)
> อ้างอิงตัวอย่างจริง: `PP1038D_AC_Rev.0.pdf` (42 หน้า) และ `PP1038D_AD_Rev.0.pdf` (9 หน้า)

## 1. แบ่งเป็น 2 Package

| Package | เอกสาร | เนื้อหา | ตัวอย่างเลขที่แบบ |
|---|---|---|---|
| **AC** | APPROVAL DRAWING FOR **CONTROL CIRCUIT** | Specification / Outline / Name plate ของ Control cabinet, Graphical symbols, BOM, Schematic, Terminal arrangement, แบบ Vendor (Motor-drive unit ฯลฯ) | `CD-PP1038D-4T-01`, `CD-PP1038D-4S-04`, `101334990E` |
| **AD** | APPROVAL DRAWING FOR **POWER TRANSFORMER** | 1) Approval for transformer drawing: Rating plate, Outline, Foundation, Transportation, Grounding, Painting process | `WD-PP1038D-01-02-1`, `CS-100917`, `FD-PP1038D-18-01` |

เลขที่เอกสาร: `<Job No.>-AC` / `<Job No.>-AD` เช่น `PP1038D-AC Rev.1`

## 2. Contents อ่านจาก Title block อัตโนมัติ

```
 PDF (Plot จาก AutoCAD / ไฟล์สแกน)
      │  แยกทีละหน้า
      ▼
 ① ข้อความใน PDF      → หา "TITLE DWG." และ "DRAWING NO." แล้วอ่านช่องข้างใต้
 ② OCR (Tesseract)     → ถ้าไม่มีข้อความ (AutoCAD SHX font = เส้น, ไฟล์สแกน) อ่านจากภาพมุมล่างขวา
 ③ สารบัญเดิมในไฟล์    → ใช้เทียบ/แก้ตัวอักษรที่ OCR สับสน (S↔5, O↔0) และเติมแผ่นที่อ่านไม่ออก "ตามลำดับ"
 ④ รูปแบบเลขที่แบบ     → เช่น ^CD-{JOB}-4[ST]-\d{2}$ ช่วยแก้ OCR (ตั้งค่าได้ต่อ Package)
      ▼
 หน้าตรวจสอบ: ภาพ title block (คลิกขยาย) + Title / Drawing No. / Rev. ที่แก้ได้ · ช่องสีเหลือง = ควรตรวจ
```

ผลทดสอบกับไฟล์จริง:

| ไฟล์ | หน้า | แบบที่ได้ | อ่านถูกโดยไม่ต้องแก้ | หมายเหตุ |
|---|---|---|---|---|
| PP1038D_AC_Rev.0 | 42 | 25 | 25/25 | 5 แผ่นเติมจากลำดับสารบัญ (ติดป้าย "โปรดตรวจ"), แบบ Vendor 16 หน้ารวมเป็น 1 รายการ, ข้ามปก+สารบัญเดิมอัตโนมัติ · ใช้เวลาอ่าน ~28 วินาที |
| PP1038D_AD_Rev.0 (สแกน) | 9 | 7 | 7/7 | 3 แผ่นเติมจากลำดับสารบัญ |

> ถ้าไฟล์ไม่มีหน้าสารบัญเดิม ระบบยังอ่าน Title ได้ดีจาก OCR แต่ Drawing No. บางแผ่นอาจต้องพิมพ์เอง
> **แนะนำ:** ตั้ง AutoCAD `PDFSHX = 1` ตอน Plot (เก็บตัวอักษร SHX เป็นข้อความ) จะอ่านได้ทันทีและแม่นยำ 100% โดยไม่ต้องใช้ OCR

## 3. ระบบ Revision

```
 Draft ──ออกเอกสาร──▶ Rev.0 ──(ลูกค้า Comment)──▶ แก้แบบใน AutoCAD ──นำเข้า PDF ใหม่ทั้งชุด──▶ Rev.1 ...
```

- **นำเข้าใหม่ทั้งชุดได้เลย** — ระบบจับคู่ตาม Drawing No. และเทียบ "ลายเซ็นเนื้อหา" ของแต่ละแผ่น (ไม่นับวันที่ Plot)
  - แผ่นที่เหมือนเดิม → ติ๊กออกอัตโนมัติ (ไม่เปลี่ยน)
  - แผ่นที่เนื้อหาเปลี่ยน → **ขึ้น Rev. ของแบบอัตโนมัติ** (0→1 หรือ A→B) และนับเป็น "แก้ไข"
  - Drawing No. ใหม่ → "เพิ่มใหม่" · แบบที่ถูกลบ → "ลบออก"
- หรือกด **⟳** ที่แถวเพื่อแทนที่ไฟล์ทีละแผ่น
- ตอน **ออก Rev.N** ต้องกรอก "แก้ไขอะไร" ของแต่ละแผ่นที่แก้ → ไปแสดงใน Revision Record
- ไฟล์เก่าไม่ถูกเขียนทับ (`<Dwg No> Rev0.pdf`, `<Dwg No> Rev1.pdf`) · เล่มที่ออกแล้วเก็บใน `_issued\` ดาวน์โหลดย้อนหลังได้ทุก Rev.
- **ลบ Rev. ล่าสุดได้** (เช่น กดออกผิด): ปุ่ม 🗑 ในประวัติ Revision → พิมพ์ Rev.n ยืนยัน → Package กลับไปสถานะก่อนออก แบบที่แก้ในรอบนั้นกลับมาเป็น "รอออก" พร้อมรายละเอียดเดิม ไฟล์เล่มย้ายไป `_issued\_deleted` (ไม่ลบทิ้ง)
- ถ้าออก Rev. ใหม่โดยไม่มีแบบเปลี่ยน ระบบจะถามยืนยันก่อน
- แก้ไขข้อมูล Project (Job No., ลูกค้า, Rating, Serial ฯลฯ) ภายหลังได้ที่ปุ่ม ✎ ข้างชื่อ Project ด้านบน
- บันทึกผลตอบกลับจากลูกค้าต่อ Rev.: รอตอบกลับ / Approved / Approved with comments / Not approved + Comment

## 4. รูปแบบเล่มใหม่ (PDF)

| หน้า | รายละเอียด |
|---|---|
| **ปก** | โลโก้ + Document No. / Rev. / Serial / Date · แถบ Navy "APPROVAL DRAWING FOR …" พร้อมรหัส AC/AD · ข้อมูลลูกค้า/Project · จำนวนแบบ/แผ่น · สรุป "This revision: 2 revised, 1 new" · **กล่องกำหนดส่งคืน** (Please return by …) · ช่องลงนามฝั่งบริษัท + **กล่อง Customer Approval** (☐ Approved ☐ Approved with comments ☐ Not approved, ชื่อ/วันที่) |
| **Contents** | NO. / TITLE / DRAWING NO. / REV. / PAGE · แถวที่แก้ในรอบนี้ไฮไลต์ + **▲n** · แก้ในรอบก่อน ▲n แบบโปร่ง · **คลิกแถวเพื่อไปยังแบบ** · AD แสดงหมวด "1) Approval for transformer drawing" |
| **Revision Record** | ทุก Rev.: วันที่ คำอธิบาย ผู้ออก และรายการแบบที่แก้ (Dwg No. Rev.0 > 1 — แก้อะไร) |
| **แบบทุกแผ่น** | ป้ายเล็กมุมขวาบน: `PP1038D-AC Rev.1 | No.7 CD-PP1038D-4S-04 Rev.1 | Page 10/43` · แผ่นที่แก้มีป้ายสีส้ม **▲1 REVISED** · รองรับหน้าที่ถูกหมุน (แบบ AutoCAD) |
| **Bookmark** | Cover / Contents / Revision record / ทุกแบบ |

## 5. การจัดเก็บ

Folder ของโหมดนี้ (เลือกได้เอง เช่น `\\192.168.0.26\electrical-ds\2 DESIGN DRAWINGS\APPROVAL DRAWINGS`):

```
APPROVAL DRAWINGS\PP1038D\AC\CD-PP1038D-4S-04 Rev0.pdf
APPROVAL DRAWINGS\PP1038D\AC\CD-PP1038D-4S-04 Rev1.pdf
APPROVAL DRAWINGS\PP1038D\AC\_issued\PP1038D_AC_Rev.0.pdf
APPROVAL DRAWINGS\PP1038D\AC\_issued\PP1038D_AC_Rev.1.pdf
APPROVAL DRAWINGS\PP1038D\AD\…
APPROVAL DRAWINGS\PP1038D\_data\approval\AC.json   ← รายการแบบ + ประวัติ Revision + snapshot ของแต่ละ Rev.
```

- ใช้โฟลเดอร์งานที่มีอยู่แล้วได้ (ตอนสร้าง Project เลือกจากรายการ "ชื่อโฟลเดอร์งาน") — ไฟล์เดิมในโฟลเดอร์ไม่ถูกแตะ
- หลายคนเปิดพร้อมกันได้: ถ้ามีคนบันทึก Package เดียวกันก่อน ระบบจะแจ้งและโหลดข้อมูลล่าสุดแทนการเขียนทับ

## 6. ไลบรารีที่ใช้ (อยู่ใน `app/vendor/`, ทำงานในเครื่อง ไม่ต้องใช้อินเทอร์เน็ต)

| ไฟล์ | ใช้ทำ | License |
|---|---|---|
| `pdf.min.js`, `pdf.worker.min.js` (pdf.js 3.11) | อ่านข้อความ/แสดงภาพหน้า PDF | Apache-2.0 |
| `ocr-core.js` (tesseract.js-core 5.1) + `ocr-eng.js` (eng best_int) | OCR — โหลดเฉพาะตอนนำเข้า (~8 MB) | Apache-2.0 |
| `pdf-lib.min.js` | รวม/สร้าง PDF | MIT |
