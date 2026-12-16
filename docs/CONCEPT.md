# Manual Hub — Draft Concept
### ระบบรวบรวมเอกสารเพื่อจัดทำ Instruction Manual (Power Transformer)

> สถานะ: **Draft concept + Prototype ใช้งานได้จริง** (`app/ManualHub.html`)
> อ้างอิงโครงสร้างจาก Google Drive: Cover + Section A–D ของ Job **PP0990D**

---

## 1. ปัญหาปัจจุบัน

| ปัญหา | ผลกระทบ |
|---|---|
| ทุกฝ่ายคัดลอกไฟล์ลงโฟลเดอร์เอง ตั้งชื่อไม่เหมือนกัน (`01-…`, `1.`, `1-`, ไม่มีเลข) | หาไฟล์ยาก ลำดับในเล่มผิด |
| ไม่รู้ว่ายังขาดเอกสารอะไร ใครต้องส่ง | ต้องไล่ถามทีละฝ่ายก่อนส่งลูกค้า |
| หน้าสารบัญ (Content) ทำด้วยมือแยกต่อ Section | เลขหน้า / Revision ไม่ตรงกับเอกสารจริง |
| รูปแบบปก / สารบัญใช้มานานกว่า 20 ปี | ดูไม่ทันสมัย ไม่มี Bookmark ไม่มีเลขหน้ารวม |
| มีไฟล์ขยะ (`Thumbs.db`) และไม่มีประวัติว่าใครแก้อะไร | ตรวจสอบย้อนหลังไม่ได้ |

## 2. แนวคิดหลัก

```
  ฝ่ายต่าง ๆ (MECH / ELEC / PROC / QA / SERV)
          │  แนบไฟล์ตาม Checklist ของฝ่ายตัวเอง
          ▼
  ┌──────────────────────────────┐      ┌───────────────────────────────┐
  │  Manual Hub (เปิดใน Edge)     │◀────▶│  Folder กลาง (File Server)     │
  │  - Checklist 4 Section        │      │  \\192.168.0.26\electrical-ds\ │
  │  - สถานะ / ผู้รับผิดชอบ        │      │  2 DESIGN DRAWINGS\            │
  │  - Dashboard                  │      │  INSTRUCTION MANUAL\           │
  │  - ปุ่มสร้างเล่ม Manual        │      └───────────────────────────────┘
  └──────────────────────────────┘
          │  Document Control ตรวจ → อนุมัติ / ส่งกลับแก้ไข
          ▼
  📘 PP0990D_IM_Rev1.pdf  (ปกใหม่ + สารบัญอัตโนมัติ + หน้าคั่น + เลขหน้า + Bookmark)
```

**หลักการออกแบบ**
1. **ไม่ต้องติดตั้งโปรแกรม ไม่ใช้ cmd / PowerShell** — เป็นไฟล์ HTML ไฟล์เดียว ดับเบิลคลิกเปิดด้วย Microsoft Edge (มีในทุกเครื่อง Windows อยู่แล้ว)
2. **ไม่ต้องมี Server / Database** — ข้อมูลทั้งหมดเป็นไฟล์อยู่ใน Folder กลาง สำรองข้อมูลพร้อมกับ File Server ได้เลย
3. **หลายคนใช้พร้อมกันได้** — สถานะของเอกสารแต่ละรายการเก็บแยกไฟล์ (`_data/items/<id>.json`) จึงไม่เขียนทับกัน หน้าจอโหลดข้อมูลใหม่ทุก 45 วินาที หรือกดปุ่ม ⟳
4. **ยังเปิดไฟล์ผ่าน Windows Explorer ได้ตามปกติ** — โปรแกรมจัดเก็บไฟล์เป็นโฟลเดอร์ที่อ่านรู้เรื่อง ตั้งชื่อเป็นมาตรฐานอัตโนมัติ

## 3. โครงสร้าง Manual (Template มาตรฐาน)

| Section | ชื่อ | หัวข้อย่อย | ฝ่ายรับผิดชอบ (ค่าเริ่มต้น) |
|---|---|---|---|
| **Cover** | ปก + List of Contents | สร้างอัตโนมัติ | — |
| **A** | AS-BUILT DRAWING | A1 Rating Plate · A2 Outline · A3 Drawings for Transformer · A4 Drawings for Control Circuit | ออกแบบเครื่องกล / ออกแบบไฟฟ้า (A4) |
| **B** | OPERATION MANUAL | B1 Transformer's Accessories (OLTC, Bushing, Buchholz, Thermometer, Valve, Oil, Fan …) · B2 Control Device Catalog | จัดซื้อ / ออกแบบไฟฟ้า (B2) |
| **C** | TRANSPORTATION & INSTALLATION | C1 Transportation · C2 Before Installation · C3 Installation · C4 After Installation | บริการ/ติดตั้ง · QA (C4) |
| **D** | MAINTENANCE MANUAL | D1 Maintenance & Inspection · D2 Maintenance of Control Devices | บริการ/ติดตั้ง · ออกแบบไฟฟ้า (D2) |

- Template มีทั้งหมด **125 รายการเอกสาร** (นำมาจากรายการ Content เดิมของ PP0990D)
- แต่ละ Project แก้ได้: เพิ่ม/ลบ/เรียงลำดับเอกสาร, เปลี่ยนฝ่ายรับผิดชอบ, ตั้งเป็น **N/A** ถ้าไม่ใช้ (เช่น Transformer ไม่มี OLTC)
- ฝ่ายและรายการ Template แก้ไขได้ในไฟล์ `app/template.js`

## 4. การจัดเก็บไฟล์ใน Folder กลาง

```
INSTRUCTION MANUAL\
├─ _ManualHub\                     ← ตัวโปรแกรม (ManualHub.html, template.js, vendor\)
├─ PP0990D\                        ← 1 Project = 1 โฟลเดอร์ (ตั้งชื่อตาม Job No.)
│  ├─ A-AS-BUILT DRAWING\
│  │  ├─ A1-Rating Plate Drawing\
│  │  │  ├─ A1.1 Rating plate.pdf
│  │  │  └─ A1.2 Valves arrangement plate.pdf
│  │  └─ A3-Drawings for Transformer\ …
│  ├─ B-OPERATION MANUAL\
│  │  └─ B1-Transformer's Accessories Operating Instructions\
│  │     └─ B1.1 Technical data - On-load tap changer.pdf
│  ├─ C-TRANSPORTATION & INSTALLATION MANUAL\ …
│  ├─ D-MAINTENANCE MANUAL\ …
│  ├─ _output\PP0990D_IM_Rev1_2026-12-15.pdf     ← เล่มที่สร้างแล้ว
│  ├─ _archive\                                  ← ไฟล์เวอร์ชันเก่า (เมื่อมีการแทนที่)
│  └─ _data\
│     ├─ project.json                            ← ข้อมูล Project + โครงสร้างรายการ
│     ├─ items\<id>.json                         ← สถานะ/ผู้ส่ง/ประวัติ ของแต่ละเอกสาร
│     └─ log\<เวลา>.json                         ← บันทึกความเคลื่อนไหว
└─ PP1001A\ …
```

**การตั้งชื่อไฟล์อัตโนมัติ:** `<เลขข้อ> <ชื่อเอกสาร>[ - <กลุ่ม>].pdf` เช่น `C3.9 Fitting of conservator.pdf`
ผู้ใช้ไม่ต้องเปลี่ยนชื่อไฟล์เอง — ลากไฟล์ชื่ออะไรก็ได้มาวาง ระบบเปลี่ยนชื่อให้

## 5. ขั้นตอนการทำงาน (Workflow)

```
 ยังไม่ส่ง ──(ฝ่ายแนบไฟล์)──▶ รอตรวจ ──(Document Control)──▶ อนุมัติแล้ว
     ▲                          │
     └──── ส่งกลับแก้ไข ◀────────┘  (ระบุเหตุผล → ฝ่ายเห็นใน Checklist)
 N/A = ไม่ใช้ใน Project นี้
```

| ขั้น | ใคร | ทำอะไร |
|---|---|---|
| 1 | Document Control | สร้าง Project (Job No., Rating, Customer) → ระบบสร้าง Checklist ให้ / ปรับรายการที่ไม่ใช้เป็น N/A |
| 2 | ทุกฝ่าย | เปิด Manual Hub → ติ๊ก "เฉพาะงานของฝ่ายฉัน" → ลากไฟล์ PDF มาวางที่แถว หรือกด "แนบไฟล์" |
| 3 | Document Control | ตรวจไฟล์ (👁) → อนุมัติ / ส่งกลับพร้อมเหตุผล |
| 4 | ทุกคน | ดู Dashboard: % ความคืบหน้าแยก Section / แยกฝ่าย / งานค้างของฝ่ายฉัน |
| 5 | Document Control | กด "สร้างเล่ม Manual" → ได้ PDF เล่มเดียว บันทึกใน `_output\` อัตโนมัติ |

> ระหว่างทาง สามารถสร้าง **เล่ม Draft** (รวมเอกสารที่รอตรวจ + ใส่หน้า "Document to be provided" แทนเอกสารที่ขาด) เพื่อส่งลูกค้าดูโครงก่อนได้

## 6. รูปแบบเอกสารใหม่ (Modern Layout)

เล่ม PDF ที่สร้างอัตโนมัติประกอบด้วย:

| ส่วน | รูปแบบเดิม | รูปแบบใหม่ |
|---|---|---|
| **ปก** | ตัวอักษรกลางหน้า + ลายเซ็น | แถบสี Navy/Blue, ชื่อ INSTRUCTION MANUAL ตัวใหญ่, Rating/Product, ตารางข้อมูลลูกค้า–Project–Ref–Serial–Rev–Date, การ์ด Section A–D, ช่อง Prepared / Checked / Approved |
| **สารบัญ** | ทำมือแยกต่อ Section ไม่มีเลขหน้า | **List of Contents เดียวทั้งเล่ม** มีเลขข้อ (A1.1…), Doc No., จุดนำสายตา และ **เลขหน้าจริง** — รายการที่ยังขาดแสดงเป็นสีเทา |
| **หน้าคั่น Section** | ไม่มี / ใช้กระดาษคั่น | หน้าคั่นตัวอักษร Section ขนาดใหญ่ + รายการหัวข้อย่อยพร้อมเลขหน้า |
| **Footer** | ไม่มี | ทุกหน้า: `PP0990D IM Rev.1 | B1.12 | Page 45 / 186` (ไม่ทับเนื้อหาเดิมของ Vendor) |
| **Bookmark** | ไม่มี | Bookmark 3 ระดับ (Section → หัวข้อ → เอกสาร) คลิกกระโดดได้ใน PDF Reader |
| **Metadata** | — | Title / Author / Revision ฝังในไฟล์ PDF |

### 6.1 แบรนด์ (Corporate Identity)

- ปก หน้าสารบัญ หน้าคั่น และหน้าจอโปรแกรม ใช้ **โลโก้ + ชุดสีเดียวกัน** ตั้งค่าครั้งเดียวที่ **ตั้งค่า Project → แบรนด์และปก** แล้วใช้กับทุก Project (เก็บที่ `INSTRUCTION MANUAL\_brand\brand.json`)
- ค่าเริ่มต้นใช้ **โลโก้ทางการ DAIHEN** (`app/brand/logo-daihen.png`):

| บทบาท | สี | ใช้ที่ |
|---|---|---|
| Primary | `#0A2540` Navy เข้ม | แถบหลักของปก, หัวตาราง, หน้าคั่น, แถบเมนูโปรแกรม |
| Accent | `#0092D8` น้ำเงิน DAIHEN (จากโลโก้) | คำว่า MANUAL / FOR …, วงกลมตกแต่งบนปก, เส้นเน้น, ▲ Revision |
| Light | `#E1F3FC` ฟ้าอ่อน | พื้นการ์ด Section, แถบไฮไลต์ |

- เปลี่ยนโลโก้ได้: อัปโหลด PNG/JPG → กด **"ดึงสีจากโลโก้"** (ระบบหาสีหลัก/สีเน้นให้อัตโนมัติ) หรือเลือกสีเอง → **บันทึกแบรนด์**
- **ปกใหม่:** โลโก้ + ชื่อบริษัท + Document No./Rev ด้านบน → แถบ Navy พร้อม "INSTRUCTION MANUAL" และ Rating → ข้อมูลลูกค้า/Project/Serial/Date → การ์ด Section A–D → ช่องลงนาม Prepared / Checked / Approved

ฟอนต์ที่พิมพ์ในเล่มเป็นภาษาอังกฤษ (ตามเอกสารต้นฉบับที่ส่งลูกค้าต่างประเทศ) ส่วนหน้าจอโปรแกรมเป็นภาษาไทย

## 7. วิธีติดตั้ง (ครั้งเดียว — ไม่ต้องใช้ cmd)

แต่ละโหมดเก็บงานคนละโฟลเดอร์ (ตามโครงสร้างจริงบน Server):

```
\\192.168.0.26\electrical-ds\2 DESIGN DRAWINGS\
├─ APPROVAL DRAWINGS\     ← 📐 โหมด Approval Drawing
├─ FINAL DRAWINGS\
└─ INSTRUCTION MANUAL\    ← 📘 โหมด Instruction Manual
```

1. คัดลอกโฟลเดอร์ `app\` ไปไว้บน Server (เช่น `2 DESIGN DRAWINGS\_ManualHub\`) แล้วเปิด `ManualHub.html` ด้วย **Microsoft Edge**
2. ครั้งแรก: กด **"เลือกโฟลเดอร์หลัก (2 DESIGN DRAWINGS)"** → วาง path → Select Folder → Allow
   - ระบบจับคู่ `APPROVAL DRAWINGS` และ `INSTRUCTION MANUAL` ให้อัตโนมัติ
   - หรือกด **"เลือก Folder…"** แยกทีละโหมด ถ้าเก็บไว้ที่อื่น
3. กรอกชื่อ + ฝ่าย (ครั้งเดียว)
4. ครั้งต่อไป: กด **🔗 เชื่อมต่อ** ปุ่มเดียว · เปลี่ยน Folder ภายหลังได้ที่ชื่อ Folder มุมขวาบน

สิทธิ์การเข้าถึงไฟล์ใช้สิทธิ์ Windows ของผู้ใช้เอง

## 8. ข้อจำกัดของ Prototype และแนวทางต่อยอด

| เรื่อง | Prototype (ตอนนี้) | Phase ถัดไป (ถ้าต้องการ) |
|---|---|---|
| เบราว์เซอร์ | ต้องใช้ Edge / Chrome (ใช้ File System Access API) | — |
| สิทธิ์อนุมัติ | ผู้ใช้เลือกเองว่าเป็นผู้ตรวจ (ไม่มีรหัสผ่าน) | ผูกกับรายชื่อใน `project.json` หรือ Windows login |
| แจ้งเตือน | ดูใน Dashboard | ส่ง Email / Teams เมื่อมีการส่งกลับแก้ไข |
| ไฟล์ Word / Excel | แนบได้ แต่ไม่ถูกรวมในเล่ม (ต้อง Save as PDF) | — |
| หน้าที่หมุน (Rotate) | ไม่ใส่ Footer ในหน้านั้น | รองรับ Footer หน้าแนวนอน |
| แก้ไขรายการเดียวกันพร้อมกัน | คนที่บันทึกหลังสุดชนะ (ไฟล์เดิมเก็บใน `_archive`) | Lock รายการขณะแก้ไข |
| ขยายระบบ | ไฟล์ HTML บน File Server | ย้ายไปเป็น Web App บน Server ภายใน (เช่น 192.168.0.26) ใช้ข้อมูลรูปแบบเดิมได้เลย |

## 9. แผนทดลองใช้ (Pilot) ที่แนะนำ

1. **สัปดาห์ที่ 1** — ทดสอบเปิด `ManualHub.html` จาก Folder กลางบนเครื่อง 2–3 เครื่อง (ตรวจว่า Edge เขียนไฟล์ลง `\\192.168.0.26` ได้ตามนโยบาย IT)
2. **สัปดาห์ที่ 2** — สร้าง Project PP0990D ใหม่ ให้แต่ละฝ่ายแนบไฟล์จากโฟลเดอร์เดิม (Drive) เข้า Checklist
3. **สัปดาห์ที่ 3** — สร้างเล่ม เปรียบเทียบกับเล่มเดิม รับ Feedback เรื่องรูปแบบปก/สารบัญ ปรับ Template
4. ใช้จริงกับ Job ถัดไป
