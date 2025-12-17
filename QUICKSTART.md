# ⚡ Quick Start Guide

## เริ่มใช้งานภายใน 5 นาที

---

## 🎯 สิ่งที่ต้องเตรียม

1. ✅ Windows 10/11
2. ✅ NVIDIA RTX 4060 (หรือการ์ดจออื่นที่รองรับ NVENC)
3. ✅ RAM 64 GB (แนะนำ)
4. ✅ Node.js ติดตั้งแล้ว

---

## 🚀 3 ขั้นตอนเริ่มต้น

### 1️⃣ ติดตั้ง Dependencies

```bash
npm install
```

### 2️⃣ ติดตั้ง RAMDisk (Optional แต่แนะนำ)

**ดาวน์โหลด:** https://sourceforge.net/projects/imdisk-toolkit/

**สร้าง RAMDisk:**
- Size: **16 GB**
- Drive: **R:**
- File System: **NTFS**

หรือใช้คำสั่ง (PowerShell as Admin):

```powershell
imdisk -a -s 16G -m R: -p "/fs:ntfs /q /y"
```

### 3️⃣ ทดสอบระบบ

```bash
node test-system.js
```

**ต้องได้:**
```
✅ System is ready!
🚀 Full acceleration enabled (GPU + RAMDisk)
   Expected speed: 10-15x faster than CPU-only
```

---

## 🎬 เริ่มใช้งาน

### รันแอป

```bash
npm start
```

### สร้างวิดีโอ

1. **เลือกไฟล์เสียง** (Audio)
2. **เลือกรูปภาพ** (Image)
3. คลิก **"Add to Queue"**
4. เพิ่มคลิปอื่นๆ ได้ต่อเนื่อง
5. คลิก **"Process Queue"** เมื่อพร้อม

✅ ไฟล์วิดีโอจะอยู่ในโฟลเดอร์ **`video done/`**

---

## ⚙️ การตั้งค่า (Optional)

แก้ไขไฟล์ `config.json`:

```json
{
  "useRAMDisk": true,    // ปิดถ้าไม่มี RAMDisk → false
  "useGPU": true,        // ปิดถ้าไม่มีการ์ดจอ NVIDIA → false
  "ramDiskDrive": "R:",  // เปลี่ยนถ้าใช้ไดรฟ์อื่น
  "ramDiskSize": "16GB"
}
```

---

## 🔧 แก้ปัญหาเบื้องต้น

### ❌ RAMDisk ไม่พบ

**วิธีแก้:**

Option 1: สร้าง RAMDisk (ดูขั้นตอนด้านบน)

Option 2: ปิดการใช้งาน RAMDisk ใน `config.json`:
```json
{
  "useRAMDisk": false
}
```

### ❌ NVENC ไม่พบ

**วิธีแก้:**

Option 1: อัพเดต NVIDIA Driver → https://nvidia.com/download

Option 2: ใช้ CPU encoding แทน:
```json
{
  "useGPU": false
}
```

---

## 📊 ความเร็วที่คาดหวัง

| โหมด | ความเร็ว | วิดีโอ 3 นาที |
|------|---------|--------------|
| CPU Only | 1x | ~90 วินาที |
| GPU Only | 8-10x | ~10 วินาที |
| **GPU + RAMDisk** | **10-15x** | **~6 วินาที** ⚡ |

---

## 📚 เอกสารเพิ่มเติม

- [SETUP-GUIDE.md](SETUP-GUIDE.md) - คู่มือติดตั้งแบบละเอียด
- [README-GPU-RAMDISK.md](README-GPU-RAMDISK.md) - เอกสารทางเทคนิค
- [config.json](config.json) - ไฟล์ตั้งค่า

---

## 🆘 ต้องการความช่วยเหลือ?

1. รัน: `node test-system.js`
2. ดู error messages ใน Console
3. ตรวจสอบ [SETUP-GUIDE.md](SETUP-GUIDE.md)

---

**เริ่มสร้างวิดีโอได้เลย! 🎉**

```bash
npm start
```
