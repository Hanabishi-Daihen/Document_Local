# Manual Hub

ระบบรวบรวมเอกสารจากทุกฝ่ายเพื่อจัดทำ **Instruction Manual** (Power Transformer) ซึ่งแบ่งเป็น Section A–D
แล้วสร้างเป็นเล่ม PDF แบบใหม่ในคลิกเดียว (ปก + สารบัญอัตโนมัติ + หน้าคั่น + เลขหน้า + Bookmark)

- ไม่ต้องติดตั้งโปรแกรม และไม่ต้องใช้ cmd / PowerShell: เปิด `app/ManualHub.html` ด้วย Microsoft Edge
- ไฟล์ทั้งหมดเก็บใน Folder กลาง เช่น `\\192.168.0.26\electrical-ds\2 DESIGN DRAWINGS\INSTRUCTION MANUAL`
- หลายคนใช้พร้อมกันได้

| ไฟล์ | รายละเอียด |
|---|---|
| [`docs/CONCEPT.md`](docs/CONCEPT.md) | Draft concept: Workflow, โครงสร้างโฟลเดอร์ และรูปแบบเอกสารใหม่ |
| `app/ManualHub.html` | ตัวโปรแกรม (Prototype) กด "ลองโหมดสาธิต" เพื่อดูการทำงานได้โดยไม่ต้องเชื่อม Folder กลาง |
| `app/template.js` | Template ของรายการเอกสาร 4 Section และรายชื่อฝ่าย |
| `app/vendor/pdf-lib.min.js` | ไลบรารีสำหรับรวมไฟล์ PDF (MIT License) |
