# 🔧 Fix: แสดง Progress Bar เมื่อสร้างแบบ Queue

## ปัญหา

เมื่อกด **"Process Queue"** ไม่มี progress bar แสดง

## สาเหตุ

`processBatchQueue()` ไม่ได้:
1. ❌ เรียก `this.showProgress()` เพื่อแสดง progress bar
2. ❌ อัพเดต batch item status ระหว่างทำงาน

## วิธีแก้

### 1. เพิ่ม `showProgress()` ใน `processBatchQueue()`

```javascript
async processBatchQueue() {
    // ...

    // แสดง progress bar
    this.showProgress();  // ← เพิ่มบรรทัดนี้

    // ...
}
```

### 2. อัพเดต Event Listener ให้รองรับ Queue

แก้ไข event listener ใน `bindEvents()`:

```javascript
// Listen for video progress
ipcRenderer.on('video-progress', (event, data) => {
    console.log('Video progress event:', data);

    // Update progress bar
    this.updateProgress(data);

    // Update status message if processing queue
    if (this.isProcessing && data.itemIndex !== undefined && data.totalItems !== undefined) {
        this.statusMessage.textContent = `กำลังสร้างคลิป ${data.itemIndex + 1}/${data.totalItems}`;
        this.statusMessage.style.display = 'block';

        // Update batch item status
        const batchItemElement = this.batchItems?.children[data.itemIndex];
        if (batchItemElement) {
            const statusSpan = batchItemElement.querySelector('.batch-item-status');
            if (statusSpan) {
                statusSpan.textContent = 'กำลังสร้าง...';
                statusSpan.className = 'batch-item-status batch-item-processing';
            }
        }
    }
});
```

## ผลลัพธ์

### Before (ไม่มี progress)

```
[Process Queue]
↓
❌ ไม่มี progress bar
❌ ไม่รู้ว่าทำอะไรอยู่
❌ ไม่รู้ว่าถึงคลิปไหนแล้ว
```

### After (มี progress)

```
[Process Queue]
↓
✅ Progress bar แสดง (0-100%)
✅ แสดง "กำลังสร้างคลิป 1/3"
✅ แสดงเวลา (timemark)
✅ Batch item status อัพเดต realtime
```

## การทำงาน

### Flow

```
User: กด "Process Queue"
↓
renderer.js: processBatchQueue()
  ├─ showProgress() ← แสดง progress bar
  ├─ invoke('process-batch-queue', items)
  └─ รอ...

main.js: Queue Processor
  ├─ เริ่มประมวลผลคลิปแรก
  ├─ onProgress() → send('video-progress', data)
  └─ ทำซ้ำจนจบ

renderer.js: event listener
  ├─ รับ 'video-progress' event
  ├─ updateProgress() ← อัพเดต progress bar
  ├─ อัพเดต status message
  └─ อัพเดต batch item status
```

### Data Flow

```javascript
// main.js ส่ง
{
    percent: 45,           // ความคืบหน้า 0-100
    timemark: '00:01:23',  // เวลาที่ encode ไปแล้ว
    itemIndex: 0,          // คลิปที่ 1 (0-based)
    totalItems: 3          // จาก 3 คลิป
}

// renderer.js รับและแสดง
├─ Progress bar: 45%
├─ Status: "กำลังสร้างคลิป 1/3"
├─ Timemark: "00:01:23"
└─ Batch item 1: "กำลังสร้าง..."
```

## ไฟล์ที่แก้ไข

- ✅ `renderer.js`
  - แก้ `bindEvents()` - เพิ่ม logic สำหรับ queue progress
  - แก้ `processBatchQueue()` - เรียก `showProgress()`

## ทดสอบ

### Create Single

```
1. เลือก audio + image
2. กด "Create Single"
3. ✅ ควรเห็น progress bar
4. ✅ ควรเห็นเปอร์เซ็นต์ และเวลา
```

### Process Queue

```
1. เพิ่ม 2-3 คลิปเข้า Queue
2. กด "Process Queue"
3. ✅ ควรเห็น progress bar
4. ✅ ควรเห็น "กำลังสร้างคลิป 1/3", "2/3", "3/3"
5. ✅ Batch item แต่ละรายการควรแสดง status
6. ✅ เมื่อเสร็จ แสดงสรุป
```

## สรุป

✅ **Fixed!** ตอนนี้:
- Progress bar แสดงทั้ง "Create Single" และ "Process Queue"
- แสดงความคืบหน้าแบบเรียลไทม์
- แสดงคลิปไหนกำลังทำงาน
- อัพเดต batch item status

---

**Version:** 2.0.2
**Fixed:** Progress bar visibility in queue mode
