# 🔴 Cancel Button Implementation

## การเพิ่มปุ่มยกเลิก (Cancel Button)

### ✨ Features

- ปุ่มยกเลิกจะแสดงเฉพาะตอนกำลังสร้างวิดีโอ
- กดปุ่มแล้วจะหยุดการสร้างวิดีโอทันที
- รีเซ็ต UI กลับมาสถานะปกติ
- แสดงข้อความ "ยกเลิกการสร้างวิดีโอแล้ว"

---

## การทำงาน

### 1. UI - ปุ่มยกเลิก (index.html)

```html
<button type="button" class="create-button" id="cancel-button"
    style="margin-top: 12px;
           background: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%);
           font-size: 14px;
           padding: 10px 15px;
           display: none;">
    ยกเลิก
</button>
```

**ตำแหน่ง:** อยู่ใน `progress-container` (ด้านล่าง progress bar)

**สไตล์:**
- สีแดง (gradient: #e74c3c → #c0392b)
- ขนาดเล็กกว่าปุ่มหลัก (14px vs 16px)
- ซ่อนไว้ตอนเริ่มต้น (`display: none`)

---

### 2. Event Listener (renderer.js)

```javascript
// Cancel button
const cancelBtn = document.getElementById('cancel-button');
if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
        console.log('Cancel button clicked');
        this.cancelProcessing();
    });
}
```

**ตำแหน่ง:** ใน `bindEvents()` method (บรรทัด 96-103)

---

### 3. Cancel Processing Method (renderer.js)

```javascript
async cancelProcessing() {
    if (!this.isProcessing) {
        this.showError('ไม่มีงานที่กำลังทำอยู่');
        return;
    }

    try {
        console.log('Cancelling processing...');

        // Set cancelled flag FIRST (ป้องกันแสดงข้อความ "สร้างเสร็จแล้ว")
        this.isCancelled = true;

        // Call cancel-queue IPC
        const result = await ipcRenderer.invoke('cancel-queue');

        // Reset processing state
        this.isProcessing = false;

        // Hide progress
        this.hideProgress();

        // Re-enable buttons
        this.checkCanCreateVideo();

        // Show cancellation message
        this.showError('ยกเลิกการสร้างวิดีโอแล้ว');

        console.log('Processing cancelled successfully');
    } catch (error) {
        console.error('Error cancelling processing:', error);
        this.showError('เกิดข้อผิดพลาดในการยกเลิก: ' + error.message);
    }
}
```

**ตำแหน่ง:** ใน `VideoCreator` class (บรรทัด 663-695)

**สำคัญ:** ต้องตั้ง `this.isCancelled = true` **ก่อน** เรียก cancel-queue เพื่อให้ methods อื่นรู้ว่าถูกยกเลิกแล้ว

**ขั้นตอน:**
1. ✅ เช็คว่ามีงานกำลังทำอยู่หรือไม่
2. ✅ เรียก IPC `cancel-queue` เพื่อหยุด FFmpeg
3. ✅ รีเซ็ต `isProcessing = false`
4. ✅ ซ่อน progress bar
5. ✅ เปิดปุ่มต่างๆ ใหม่
6. ✅ แสดงข้อความยกเลิก

---

### 4. Show/Hide Cancel Button

#### showProgress() - แสดงปุ่มยกเลิก

```javascript
showProgress() {
    this.progressContainer.style.display = 'block';
    this.progressFill.style.width = '0%';
    this.progressPercent.textContent = '0%';
    this.progressTime.textContent = '00:00:00';

    // Show cancel button
    const cancelBtn = document.getElementById('cancel-button');
    if (cancelBtn) {
        cancelBtn.style.display = 'block';
    }
}
```

#### hideProgress() - ซ่อนปุ่มยกเลิก

```javascript
hideProgress() {
    this.progressContainer.style.display = 'none';

    // Hide cancel button
    const cancelBtn = document.getElementById('cancel-button');
    if (cancelBtn) {
        cancelBtn.style.display = 'none';
    }
}
```

**ตำแหน่ง:** ใน `VideoCreator` class (บรรทัด 719-740)

---

## Data Flow (การไหลของข้อมูล)

```
User clicks Cancel Button
  ↓
renderer.js → cancelProcessing()
  ├─ this.isCancelled = true (ตั้งค่า flag ก่อน!)
  ↓
ipcRenderer.invoke('cancel-queue')
  ↓
main.js → IPC handler
  ↓
queueProcessor.cancel()
  ↓
gpuProcessor.cancel()
  ↓
FFmpeg process killed
  ↓
[กลับมาที่ createSingleVideo() หรือ processBatchQueue()]
  ├─ await ipcRenderer.invoke() เสร็จ
  ├─ เช็ค if (this.isCancelled) → true
  └─ return (ไม่แสดง "สร้างเสร็จแล้ว")
  ↓
renderer.js → cleanup UI (ใน cancelProcessing())
  ├─ isProcessing = false
  ├─ hideProgress() → ซ่อนปุ่มยกเลิก
  ├─ checkCanCreateVideo() → เปิดปุ่มอื่นๆ
  └─ showError('ยกเลิกการสร้างวิดีโอแล้ว')
```

---

## UI States (สถานะของ UI)

### ไม่มีงาน (Idle)
```
[สร้างคลิป]  [เพิ่มเข้า Queue]
[Progress Bar: ซ่อน]
[Cancel Button: ซ่อน]
```

### กำลังประมวลผล (Processing)
```
[สร้างคลิป: ปิด]  [เพิ่มเข้า Queue: ปิด]
[Progress Bar: แสดง] ████████░░ 80%
[Cancel Button: แสดง] [ยกเลิก] ← คลิกได้
```

### หลังยกเลิก (After Cancel)
```
[สร้างคลิป: เปิด]  [เพิ่มเข้า Queue: เปิด]
[Progress Bar: ซ่อน]
[Cancel Button: ซ่อน]
[ข้อความ: "ยกเลิกการสร้างวิดีโอแล้ว"]
```

---

## ไฟล์ที่แก้ไข

1. ✅ `index.html` - เพิ่มปุ่มยกเลิก (บรรทัด 496)
2. ✅ `renderer.js` - เพิ่ม `isCancelled` flag ใน constructor (บรรทัด 10)
3. ✅ `renderer.js` - เพิ่ม event listener (บรรทัด 96-103)
4. ✅ `renderer.js` - เพิ่ม `cancelProcessing()` method (บรรทัด 663-695)
5. ✅ `renderer.js` - อัพเดต `createSingleVideo()`:
   - Reset `isCancelled = false` เมื่อเริ่มต้น (บรรทัด 403)
   - เช็ค `if (this.isCancelled)` หลัง invoke (บรรทัด 464-467)
6. ✅ `renderer.js` - อัพเดต `processBatchQueue()`:
   - Reset `isCancelled = false` เมื่อเริ่มต้น (บรรทัด 532)
   - เช็ค `if (this.isCancelled)` หลัง invoke (บรรทัด 556-559)
   - ไม่แสดง error ถ้าถูก cancel (บรรทัด 603-605)
7. ✅ `renderer.js` - อัพเดต `showProgress()` (บรรทัด 727-738)
8. ✅ `renderer.js` - อัพเดต `hideProgress()` (บรรทัด 740-748)

---

## การทดสอบ

### Test Case 1: Cancel Single Video

```
1. เลือก audio + image
2. กด "สร้างคลิป"
3. รอ progress 50%
4. กด "ยกเลิก"

ผลลัพธ์:
- FFmpeg หยุดทำงาน
- Progress bar หาย
- ปุ่มยกเลิกหาย
- แสดงข้อความ "ยกเลิกการสร้างวิดีโอแล้ว"
- ปุ่ม "สร้างคลิป" ใช้งานได้ปกติ
```

### Test Case 2: Cancel Queue (3 คลิป)

```
1. เพิ่ม 3 คลิปเข้า Queue
2. กด "สร้างทั้งหมด"
3. รอคลิปที่ 2 กำลังสร้าง (50%)
4. กด "ยกเลิก"

ผลลัพธ์:
- FFmpeg หยุดทำงาน
- Progress bar หาย
- ปุ่มยกเลิกหาย
- คลิป 1: เสร็จสิ้น ✓
- คลิป 2: ยังไม่เสร็จ (ถูกยกเลิก)
- คลิป 3: รอดำเนินการ (ไม่ได้ทำ)
- Queue ยังอยู่ (ไม่ถูกลบ)
```

### Test Case 3: Click Cancel When Not Processing

```
1. ไม่มีงานกำลังทำอยู่
2. พยายามกด "ยกเลิก" (แต่ปุ่มถูกซ่อน)

ผลลัพธ์:
- ปุ่มไม่แสดง (ไม่สามารถกดได้)
```

---

## เปรียบเทียบ Before/After

### Before (ไม่มีปุ่มยกเลิก)

```
ปัญหา:
- ไม่สามารถหยุดการสร้างวิดีโอได้
- ถ้าสร้างผิด ต้องรอให้เสร็จ
- ถ้า queue ยาว ต้องรอให้ทั้งหมดเสร็จ
```

### After (มีปุ่มยกเลิก) - Version 1

```
ปัญหา:
- กดยกเลิกแล้วแต่ยังขึ้นข้อความ "สร้างเสร็จแล้ว" ❌
- Success callback ยังทำงานต่อหลังยกเลิก
```

### After (มีปุ่มยกเลิก) - Version 2 ✅

```
แก้ไข:
- เพิ่ม isCancelled flag
- เช็ค flag หลัง await invoke()
- ถ้า cancelled = true → return ทันที (ไม่แสดง success)
- แสดงเฉพาะข้อความ "ยกเลิกการสร้างวิดีโอแล้ว"
```

---

## หมายเหตุ

### ความแตกต่างระหว่าง Cancel กับ Clear Queue

| Feature | Cancel | Clear Queue |
|---------|--------|-------------|
| หยุดการทำงาน | ✅ ใช่ | ❌ ไม่ |
| ลบ Queue | ❌ ไม่ | ✅ ใช่ |
| แสดงเมื่อ | กำลังประมวลผล | Queue มีรายการ |
| ปุ่มสี | แดง | ขาว |

### Backend (IPC Handler)

IPC handler `cancel-queue` มีอยู่แล้วใน `main.js`:

```javascript
ipcMain.handle('cancel-queue', async () => {
    try {
        queueProcessor.cancel();
        return { success: true };
    } catch (error) {
        console.error('Error cancelling queue:', error);
        return { success: false, error: error.message };
    }
});
```

ไม่ต้องแก้ไขอะไร - ใช้ได้เลย!

---

## สรุปการแก้ไข

### ปัญหาที่พบ (Bug Report)

**Issue:** กดยกเลิกแล้วแต่ยังขึ้นข้อความ "สร้างเสร็จแล้ว"

**สาเหตุ:**
- `cancelProcessing()` เรียก `cancel-queue` IPC
- FFmpeg ถูก kill แล้ว
- แต่ `await ipcRenderer.invoke()` ใน `createSingleVideo()` และ `processBatchQueue()` ยังทำงานต่อ
- มันไป execute success callback → แสดงข้อความ "สร้างเสร็จแล้ว"

**วิธีแก้:**
1. เพิ่ม `isCancelled` flag ใน constructor
2. Set `isCancelled = true` **ก่อน** เรียก `cancel-queue`
3. Reset `isCancelled = false` เมื่อเริ่มต้น single/batch
4. เช็ค `if (this.isCancelled)` หลัง `await invoke()`
5. ถ้า true → `return` ทันที (ไม่แสดง success message)

**ผลลัพธ์:**
- ✅ กดยกเลิก → แสดง "ยกเลิกการสร้างวิดีโอแล้ว" เท่านั้น
- ✅ ไม่แสดงข้อความ "สร้างเสร็จแล้ว" อีกต่อไป

---

**Version:** 2.0.5
**Added:** Cancel button for video creation
**Fixed:** Cancel button now shows correct message (not "สร้างเสร็จแล้ว")
**Files Modified:** index.html, renderer.js
