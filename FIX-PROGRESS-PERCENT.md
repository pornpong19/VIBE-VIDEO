# 🔧 Fix: Progress เปอร์เซ็นต์ติด 0%

## ปัญหา

Progress bar แสดงแล้ว แต่เปอร์เซ็นต์ติด **0%** ตลอด

## สาเหตุ

`updateProgress()` ต้องการ `this.currentVideoDuration` เพื่อคำนวณเปอร์เซ็นต์จาก timemark:

```javascript
// renderer.js - updateProgress()
if (percent === 0 && data.timemark && this.currentVideoDuration) {
    const currentTime = parseTimemark(data.timemark);
    percent = (currentTime / this.currentVideoDuration) * 100;  // ← ต้องการ duration
}
```

**ปัญหา:**
- ✅ Create Single: มี `currentVideoDuration` (เรียก `get-audio-duration` ก่อน)
- ❌ Process Queue: **ไม่มี** `currentVideoDuration` (ไม่ได้เรียก)

## วิธีแก้

### 1. Queue Processor ดึง Duration

แก้ไข `queue-processor.js`:

```javascript
// Step 2: Process video with GPU
console.log('Encoding video...');

// Get audio duration for progress calculation
let audioDuration = 0;
try {
    audioDuration = await this.gpuProcessor.getDuration(item.audioPath);
} catch (error) {
    console.warn('Could not get audio duration:', error.message);
}

await this.gpuProcessor.createVideoWithGPU(
    {...},
    (progress) => {
        // Call progress callback
        if (this.onProgress) {
            this.onProgress({
                itemIndex: this.currentItemIndex,
                totalItems: this.queue.length,
                item: item,
                progress: progress,
                audioDuration: audioDuration  // ← ส่ง duration ไปด้วย
            });
        }
    }
);
```

### 2. Main.js ส่ง Duration

แก้ไข `main.js`:

```javascript
queueProcessor.onProgress = (data) => {
    if (mainWindow) {
        mainWindow.webContents.send('video-progress', {
            percent: data.progress.percent || 0,
            timemark: data.progress.timemark || '00:00:00',
            currentFps: data.progress.currentFps || 0,
            itemIndex: data.itemIndex,
            totalItems: data.totalItems,
            audioDuration: data.audioDuration || 0  // ← ส่งต่อไปยัง renderer
        });
    }
};
```

### 3. Renderer.js ใช้ Duration

แก้ไข `renderer.js`:

```javascript
ipcRenderer.on('video-progress', (event, data) => {
    console.log('Video progress event:', data);

    // Set currentVideoDuration from event data (for queue mode)
    if (data.audioDuration && data.audioDuration > 0) {
        this.currentVideoDuration = data.audioDuration;  // ← set duration
    }

    // Update progress bar
    this.updateProgress(data);  // ← ตอนนี้จะคำนวณได้แล้ว

    // ...
});
```

## การทำงาน

### Before (ติด 0%)

```
Queue Processor:
  ├─ createVideoWithGPU()
  ├─ onProgress({ percent: 0, timemark: "00:01:23" })
  └─ send to renderer

Renderer:
  ├─ receive progress event
  ├─ updateProgress(data)
  ├─ this.currentVideoDuration = undefined  ← ไม่มี!
  └─ percent = 0  ← คำนวณไม่ได้
```

### After (ทำงานได้)

```
Queue Processor:
  ├─ getDuration(audioPath) → 180 seconds
  ├─ createVideoWithGPU()
  ├─ onProgress({
  │     percent: 0,
  │     timemark: "00:01:23",
  │     audioDuration: 180  ← ส่ง duration ไปด้วย
  │   })
  └─ send to renderer

Renderer:
  ├─ receive progress event
  ├─ this.currentVideoDuration = 180  ← set จาก event
  ├─ updateProgress(data)
  ├─ currentTime = 83s (จาก "00:01:23")
  ├─ percent = (83 / 180) * 100 = 46%  ← คำนวณได้!
  └─ แสดง 46%
```

## ผลลัพธ์

### Before
```
Progress bar: ████░░░░░░░░░░░░░░░░ 0%   00:01:23
              ↑ แสดงแถบ แต่เปอร์เซ็นต์ติด 0
```

### After
```
Progress bar: █████████░░░░░░░░░░░ 46%  00:01:23
              ↑ แสดงถูกต้องแล้ว!
```

## ไฟล์ที่แก้ไข

1. ✅ `queue-processor.js` - ดึง duration และส่งใน progress event
2. ✅ `main.js` - ส่ง audioDuration ไปยัง renderer
3. ✅ `renderer.js` - set currentVideoDuration จาก event

## ทดสอบ

### Create Single
```
1. เลือก audio + image
2. กด "Create Single"
3. ✅ ควรเห็น 0% → 50% → 100%
```

### Process Queue
```
1. เพิ่ม 2-3 คลิปเข้า Queue
2. กด "Process Queue"
3. ✅ ควรเห็น progress แต่ละคลิป:
   - คลิป 1: 0% → 50% → 100%
   - คลิป 2: 0% → 50% → 100%
   - คลิป 3: 0% → 50% → 100%
```

## Technical Notes

### ทำไม FFmpeg ส่ง percent = 0?

FFmpeg ไม่ได้ส่ง `percent` มาเสมอ โดยเฉพาะเมื่อใช้ image input (`-loop 1`)

ต้องคำนวณเอง:
```javascript
percent = (currentTime / totalDuration) * 100
```

โดย:
- `currentTime` = parse จาก `timemark` (00:01:23 → 83 seconds)
- `totalDuration` = audio duration

### ทำไมต้องส่ง duration ผ่าน event?

เพราะ Queue Processor ทำงานใน main process ส่วน progress tracking ทำงานใน renderer process

```
Main Process (queue-processor.js)
  ├─ มี audio file
  ├─ เรียก getDuration()
  ├─ ส่ง duration + progress → renderer

Renderer Process (renderer.js)
  ├─ รับ event
  ├─ ใช้ duration คำนวณ %
  └─ แสดง progress bar
```

---

**Version:** 2.0.3
**Fixed:** Progress percentage calculation in queue mode
