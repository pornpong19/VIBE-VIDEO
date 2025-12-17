# 🔧 Fix: Batch Status Updates

## ปัญหาที่แก้ไข

### 1. คลิปที่เสร็จแล้วยังแสดง "กำลังสร้าง..."

**ปัญหา:**
- เมื่อคลิปเสร็จแล้ว status ยังติดอยู่ที่ "กำลังสร้าง..."
- ไม่เปลี่ยนเป็น "เสร็จสิ้น" จนกว่า queue จะเสร็จทั้งหมด

**สาเหตุ:**
- Status update ทำ batch (ทั้งหมดพร้อมกัน) หลัง queue เสร็จ
- ไม่มี real-time update ระหว่างทำงาน

**วิธีแก้:**
1. เพิ่ม event `item-complete` จาก main → renderer
2. อัพเดต status ทันทีที่แต่ละคลิปเสร็จ

### 2. ชื่อไฟล์ output ไม่ตรงกับไฟล์เสียง

**ปัญหา:**
- (ไม่แน่ใจว่ามีหรือเปล่า แต่แก้ไขเผื่อไว้)

**วิธีแก้:**
- ใส่ `outputPath` ใน queue item อย่างชัดเจน
- สร้างจากชื่อไฟล์เสียง

---

## การแก้ไข

### 1. main.js - ส่ง event เมื่อคลิปเสร็จ

```javascript
queueProcessor.onItemComplete = (item) => {
    console.log(`Item completed: ${path.basename(item.outputPath)}`);
    // ส่ง event ไปยัง renderer
    if (mainWindow) {
        mainWindow.webContents.send('item-complete', {
            audioPath: item.audioPath,
            status: 'completed'
        });
    }
};

queueProcessor.onItemError = (item, error) => {
    console.error(`Item failed: ${path.basename(item.audioPath)}`, error.message);
    // ส่ง event ไปยัง renderer
    if (mainWindow) {
        mainWindow.webContents.send('item-complete', {
            audioPath: item.audioPath,
            status: 'error',
            error: error.message
        });
    }
};
```

### 2. renderer.js - รับ event และอัพเดต status

```javascript
// Listen for item completion (real-time status update)
ipcRenderer.on('item-complete', (event, data) => {
    console.log('Item complete event:', data);

    // หา batch item ที่ตรงกับ audioPath
    const itemIndex = this.batchQueue.findIndex(item => item.audioPath === data.audioPath);

    if (itemIndex !== -1) {
        const item = this.batchQueue[itemIndex];
        const batchItemElement = this.batchItems?.children[itemIndex];

        if (batchItemElement) {
            const statusSpan = batchItemElement.querySelector('.batch-item-status');
            if (statusSpan) {
                if (data.status === 'completed') {
                    item.status = 'completed';
                    statusSpan.textContent = 'เสร็จสิ้น';
                    statusSpan.className = 'batch-item-status batch-item-completed';
                } else if (data.status === 'error') {
                    item.status = 'error';
                    statusSpan.textContent = 'ผิดพลาด';
                    statusSpan.className = 'batch-item-status batch-item-error';
                }
            }
        }
    }
});
```

### 3. renderer.js - ใส่ outputPath อย่างชัดเจน

```javascript
addToQueue() {
    // ...

    // สร้าง output path จากชื่อไฟล์เสียง
    const audioFileName = this.getFileName(this.audioPath);
    const audioBaseName = audioFileName.substring(0, audioFileName.lastIndexOf('.'));
    const outputPath = `video done/${audioBaseName}.mp4`;

    const queueItem = {
        audioPath: this.audioPath,
        imagePath: this.imagePath,
        // ...
        outputPath: outputPath,  // ← ใช้ชื่อตามไฟล์เสียง
        status: 'pending',
        // ...
    };

    // ...
}
```

---

## ผลลัพธ์

### Before (Status ติดค้าง)

```
Queue Processing:
  ├─ คลิป 1: [กำลังสร้าง...] → encoding... → done!
  ├─ คลิป 2: [กำลังสร้าง...] ← ยังติดอยู่
  └─ คลิป 3: [กำลังสร้าง...] ← ยังติดอยู่

Queue Complete:
  ├─ คลิป 1: [เสร็จสิ้น] ← เพิ่งเปลี่ยน
  ├─ คลิป 2: [เสร็จสิ้น] ← เพิ่งเปลี่ยน
  └─ คลิป 3: [เสร็จสิ้น] ← เพิ่งเปลี่ยน
```

### After (Real-time update)

```
Queue Processing:
  ├─ คลิป 1: [กำลังสร้าง...] → encoding... → [เสร็จสิ้น] ✓
  ├─ คลิป 2: [กำลังสร้าง...] → encoding... → [เสร็จสิ้น] ✓
  └─ คลิป 3: [กำลังสร้าง...] → encoding... → [เสร็จสิ้น] ✓

Queue Complete:
  └─ (ทุกคลิปแสดง "เสร็จสิ้น" อยู่แล้ว)
```

---

## Data Flow

```
Queue Processor (main.js):
  ├─ processItem(item1) → success
  ├─ onItemComplete(item1)
  │   └─ send('item-complete', { audioPath, status: 'completed' })
  │
  ├─ processItem(item2) → success
  ├─ onItemComplete(item2)
  │   └─ send('item-complete', { audioPath, status: 'completed' })
  │
  └─ ...

Renderer (renderer.js):
  ├─ on('item-complete') → รับ event
  ├─ findIndex(audioPath) → หา item ที่ตรง
  ├─ อัพเดต item.status
  └─ อัพเดต UI → แสดง "เสร็จสิ้น" ทันที
```

---

## ไฟล์ที่แก้ไข

1. ✅ `main.js` - ส่ง `item-complete` event
2. ✅ `renderer.js` - รับ event และอัพเดต status
3. ✅ `renderer.js` - ใส่ `outputPath` ใน queue item

---

## ทดสอบ

### Process Queue (3 คลิป)

```
เมื่อเริ่มต้น:
  ├─ คลิป 1: [รอดำเนินการ]
  ├─ คลิป 2: [รอดำเนินการ]
  └─ คลิป 3: [รอดำเนินการ]

กำลังประมวลผล:
  ├─ คลิป 1: [กำลังสร้าง...] 25%...
  ├─ คลิป 2: [รอดำเนินการ]
  └─ คลิป 3: [รอดำเนินการ]

คลิป 1 เสร็จ:
  ├─ คลิป 1: [เสร็จสิ้น] ✅ ← เปลี่ยนทันที!
  ├─ คลิป 2: [กำลังสร้าง...] 10%...
  └─ คลิป 3: [รอดำเนินการ]

คลิป 2 เสร็จ:
  ├─ คลิป 1: [เสร็จสิ้น] ✅
  ├─ คลิป 2: [เสร็จสิ้น] ✅ ← เปลี่ยนทันที!
  └─ คลิป 3: [กำลังสร้าง...] 50%...

ทุกคลิปเสร็จ:
  ├─ คลิป 1: [เสร็จสิ้น] ✅
  ├─ คลิป 2: [เสร็จสิ้น] ✅
  └─ คลิป 3: [เสร็จสิ้น] ✅
```

---

## ชื่อไฟล์ Output

**ตัวอย่าง:**

```
Input Audio:  D:\music\001_เพลง.mp3
Output Video: D:\Vibe Code\VIBE-VIDEO\video done\001_เพลง.mp4
              └─ ชื่อตามไฟล์เสียง
```

```
Input Audio:  C:\sounds\intro.wav
Output Video: D:\Vibe Code\VIBE-VIDEO\video done\intro.mp4
              └─ ชื่อตามไฟล์เสียง
```

---

**Version:** 2.0.4
**Fixed:**
- Real-time batch status updates
- Output filename follows audio filename
