# 🚀 Setup Guide - GPU + RAMDisk Acceleration

## ขั้นตอนการติดตั้งและใช้งาน

---

## 📋 ขั้นตอนที่ 1: ติดตั้ง ImDisk (RAMDisk)

### วิธีที่ 1: ติดตั้งผ่าน GUI (แนะนำสำหรับมือใหม่)

1. **ดาวน์โหลด ImDisk Toolkit**
   - ไปที่: https://sourceforge.net/projects/imdisk-toolkit/
   - คลิก **Download**
   - ไฟล์จะชื่อ `ImDiskTk-x64.exe` หรือคล้ายๆ กัน

2. **ติดตั้ง**
   - คลิกขวาที่ไฟล์ → **Run as Administrator**
   - คลิก **Next** ตลอด (ใช้ค่า default)
   - คลิก **Install**
   - รอจนเสร็จ → **Finish**

3. **สร้าง RAMDisk**
   - เปิด **Start Menu** → พิมพ์ `RamDisk Configuration`
   - กด Enter เพื่อเปิดโปรแกรม

   **ตั้งค่าดังนี้:**
   ```
   Size:           16384 MB  (หรือ 16 GB)
   Drive letter:   R:
   File system:    NTFS
   Volume label:   RAMDISK
   ☑ Mount as a removable media
   ☑ Create TEMP folder
   ```

   - คลิก **OK**
   - จะเห็นไดรฟ์ **R:** ใน File Explorer

4. **ตั้งให้เปิดอัตโนมัติเมื่อ boot**
   - เปิด ImDisk RamDisk Configuration อีกครั้ง
   - ไปที่แท็บ **Advanced**
   - เลือก ☑ **Load at startup**
   - คลิก **Apply** → **OK**

### วิธีที่ 2: สร้างด้วย Command Line (สำหรับขั้นสูง)

เปิด **PowerShell** หรือ **Command Prompt** แบบ **Administrator**:

```powershell
# สร้าง RAMDisk ขนาด 16GB ที่ไดรฟ์ R:
imdisk -a -s 16G -m R: -p "/fs:ntfs /q /y /v:RAMDISK"

# ตรวจสอบ
dir R:\
```

---

## 📋 ขั้นตอนที่ 2: ตรวจสอบ NVIDIA Driver

### ตรวจสอบเวอร์ชัน

เปิด **Command Prompt** หรือ **PowerShell**:

```bash
nvidia-smi
```

**ผลลัพธ์ที่ต้องการ:**
```
+-----------------------------------------------------------------------------+
| NVIDIA-SMI 5xx.xx       Driver Version: 5xx.xx       CUDA Version: 12.x    |
|-------------------------------+----------------------+----------------------+
| GPU  Name            TCC/WDDM | Bus-Id        Disp.A | Volatile Uncorr. ECC |
| Fan  Temp  Perf  Pwr:Usage/Cap|         Memory-Usage | GPU-Util  Compute M. |
|===============================+======================+======================|
|   0  NVIDIA GeForce ... WDDM  | 00000000:01:00.0  On |                  N/A |
| 30%   35C    P8    10W / 115W |    500MiB /  8192MiB |      2%      Default |
+-------------------------------+----------------------+----------------------+
```

### ถ้าไม่มีคำสั่ง `nvidia-smi`

1. **อัพเดต NVIDIA Driver:**
   - ไปที่: https://www.nvidia.com/Download/index.aspx
   - เลือก:
     - Product Type: GeForce
     - Product Series: GeForce RTX 40 Series
     - Product: GeForce RTX 4060
     - Operating System: Windows 11 (หรือ 10)
   - คลิก **Search**
   - ดาวน์โหลดและติดตั้ง

2. **Restart เครื่อง**

3. **ตรวจสอบอีกครั้ง:**
   ```bash
   nvidia-smi
   ```

---

## 📋 ขั้นตอนที่ 3: ติดตั้ง Node.js Dependencies

```bash
cd "D:\Vibe Code\VIBE-VIDEO"
npm install
```

ถ้ามี error ให้ลองใหม่ด้วย:

```bash
npm install --force
```

---

## 📋 ขั้นตอนที่ 4: ปรับแต่ง Config (ถ้าต้องการ)

แก้ไขไฟล์ `config.json`:

```json
{
  "useRAMDisk": true,          // เปิดใช้ RAMDisk
  "useGPU": true,              // เปิดใช้ GPU
  "ramDiskDrive": "R:",        // ไดรฟ์ RAMDisk (ถ้าใช้ไดรฟ์อื่นให้แก้ตรงนี้)
  "ramDiskSize": "16GB",       // ขนาด RAMDisk
  "priority": "normal"
}
```

**ตัวเลือกต่างๆ:**

| Option | ค่า | คำอธิบาย |
|--------|-----|---------|
| `useRAMDisk` | `true` / `false` | เปิด/ปิด RAMDisk (ปิดถ้าไม่มี RAMDisk) |
| `useGPU` | `true` / `false` | เปิด/ปิด GPU encoding |
| `ramDiskDrive` | `"R:"` / `"T:"` / ... | ไดรฟ์ที่ mount RAMDisk |
| `ramDiskSize` | `"16GB"` / `"24GB"` | ขนาด RAMDisk |
| `priority` | `"low"` / `"normal"` / `"high"` | ระดับ CPU priority |

---

## 📋 ขั้นตอนที่ 5: ทดสอบระบบ

### ทดสอบ RAMDisk

เปิด **File Explorer** → ควรเห็นไดรฟ์ **R:** (RAMDISK)

หรือตรวจสอบด้วยคำสั่ง:

```bash
dir R:\
```

### ทดสอบ GPU NVENC

สร้างไฟล์ `test-gpu.js`:

```javascript
const GPUVideoProcessor = require('./gpu-processor');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;

async function test() {
    const processor = new GPUVideoProcessor(ffmpegPath, ffprobePath);
    const supported = await processor.checkNVENCSupport();

    console.log(`NVENC Support: ${supported ? 'YES ✓' : 'NO ✗'}`);
}

test();
```

รันด้วย:

```bash
node test-gpu.js
```

**ผลลัพธ์ที่ต้องการ:**
```
Testing NVENC support...
✓ NVENC is supported
NVENC Support: YES ✓
```

---

## 📋 ขั้นตอนที่ 6: เริ่มใช้งาน

### เริ่มต้น Electron App

```bash
npm start
```

### ใช้งานแบบ GUI

1. **เลือกไฟล์:**
   - Audio: คลิก "Select Audio" หรือลากไฟล์ลงในกล่อง
   - Image: คลิก "Select Image" หรือลากไฟล์ลงในกล่อง
   - (Optional) Overlay: คลิก "Select Overlay"

2. **เพิ่มเข้าคิว:**
   - คลิก **"Add to Queue"**
   - เพิ่มคลิปอื่นๆ ต่อได้

3. **ประมวลผล:**
   - คลิก **"Process Queue"**
   - ระบบจะ:
     - เริ่มต้น RAMDisk
     - ตรวจสอบ GPU
     - ประมวลผลทีละคลิป
     - แสดง progress bar
     - บันทึกไฟล์ใน `video done/`

4. **ดูผลลัพธ์:**
   - ไฟล์วิดีโอจะอยู่ในโฟลเดอร์ **`video done/`**

---

## 🎯 Workflow ทั้งหมด

```
[Input Files]
    ↓
[Copy to RAMDisk]  ← ความเร็วสูง (RAM speed)
    ↓
[GPU Encoding]     ← NVENC acceleration
    ↓
[Move to SSD]      ← บันทึกผลลัพธ์
    ↓
[Cleanup]          ← ลบไฟล์ temp
    ↓
[Done!]
```

**ความเร็วโดยประมาณ:**
- วิดีโอ 3 นาที, Full HD
- **เดิม (CPU):** ~90 วินาที
- **ใหม่ (GPU + RAMDisk):** ~6-8 วินาที ⚡

---

## 🔥 Tips สำหรับการใช้งาน

### 1. ก่อนเริ่มใช้งาน
- ✅ ตรวจสอบว่า RAMDisk mount แล้ว (`R:\`)
- ✅ ปิดโปรแกรมที่ใช้ GPU อื่นๆ (เกม, video editor)
- ✅ ตรวจสอบ disk space ในโฟลเดอร์ `video done/`

### 2. ระหว่างใช้งาน
- 📊 เปิด **Task Manager** → **Performance** เพื่อดู:
  - GPU usage (ควรใกล้ 100%)
  - RAM usage
  - Disk I/O
- 🌡️ ดูอุณหภูมิการ์ดจอ (ไม่ควรเกิน 80°C)

### 3. หลังใช้งานเสร็จ
- 🗑️ ล้างไฟล์ temp ใน RAMDisk (อัตโนมัติ)
- 💾 Backup ไฟล์ output ไปที่อื่น (ถ้าต้องการ)

---

## ❓ FAQ

### Q: ต้องสร้าง RAMDisk ทุกครั้งที่เปิดเครื่องไหม?
**A:** ไม่ครับ ถ้าตั้งค่า "Load at startup" ไว้ในขั้นตอนที่ 1

### Q: ถ้าไม่มี RAMDisk จะใช้ได้ไหม?
**A:** ได้ครับ แก้ไข `config.json`:
```json
{
  "useRAMDisk": false
}
```
ระบบจะใช้ SSD แทน (ช้ากว่านิดหน่อย)

### Q: ถ้าการ์ดจอไม่รองรับ NVENC จะทำยังไง?
**A:** แก้ไข `config.json`:
```json
{
  "useGPU": false
}
```
ระบบจะใช้ CPU encoding แทน (ช้ากว่ามาก)

### Q: ปรับคุณภาพวิดีโอได้ไหม?
**A:** ได้ครับ แก้ไขไฟล์ `gpu-processor.js` line 91:
```javascript
'-cq 19',  // เปลี่ยนเป็น 18 = คุณภาพสูง, 23 = คุณภาพต่ำ
```

### Q: ใช้ RAM เท่าไหร่?
**A:**
- RAMDisk: 16 GB (ค่าเริ่มต้น)
- Electron App: ~200 MB
- ระบบอื่นๆ: ~4-8 GB
- **รวม:** ~20-24 GB (เหลือ RAM อีก ~40 GB สำหรับเครื่อง 64 GB)

---

## 🆘 หากพบปัญหา

1. **ดู log files:**
   ```
   video done/ → logs/
   ```

2. **เปิด DevTools:**
   - กด `Ctrl + Shift + I` ในแอป
   - ไปที่แท็บ **Console**

3. **ลองใหม่ด้วยค่า default:**
   - ลบไฟล์ `config.json`
   - เริ่มแอปใหม่

4. **ตรวจสอบ system resources:**
   - เปิด Task Manager
   - ดู CPU, GPU, RAM, Disk usage

---

**พร้อมแล้ว! เริ่มสร้างวิดีโอความเร็วสูงได้เลย 🚀**
