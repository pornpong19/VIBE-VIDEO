const { ipcRenderer } = require('electron');

class VideoCreator {
    constructor() {
        this.audioPath = null;
        this.imagePath = null;
        this.overlayPath = null;
        this.audioDuration = null;
        this.isProcessing = false;
        this.batchQueue = [];
        this.currentBatchIndex = 0;
        this.currentVideoDuration = null;

        this.initializeElements();
        this.bindEvents();
    }

    initializeElements() {
        // Buttons
        this.selectAudioBtn = document.getElementById('select-audio');
        this.selectImageBtn = document.getElementById('select-image');
        this.selectOverlayBtn = document.getElementById('select-overlay');
        this.addToQueueBtn = document.getElementById('add-to-queue');
        this.createSingleBtn = document.getElementById('create-single');
        this.processQueueBtn = document.getElementById('process-queue');
        this.clearQueueBtn = document.getElementById('clear-queue');

        // File name displays
        this.audioFileName = document.getElementById('audio-file-name');
        this.imageFileName = document.getElementById('image-file-name');
        this.overlayFileName = document.getElementById('overlay-file-name');

        // Audio info
        this.audioInfo = document.getElementById('audio-info');

        // Aspect ratio
        this.aspectRatio = document.getElementById('aspect-ratio');

        // Overlay settings
        this.overlaySettings = document.getElementById('overlay-settings');
        this.overlayScaleGroup = document.getElementById('overlay-scale-group');
        this.overlayX = document.getElementById('overlay-x');
        this.overlayY = document.getElementById('overlay-y');
        this.xValue = document.getElementById('x-value');
        this.yValue = document.getElementById('y-value');
        this.overlayScale = document.getElementById('overlay-scale');
        this.scaleValue = document.getElementById('scale-value');

        // Chroma key settings
        this.chromaKeyGroup = document.getElementById('chroma-key-group');
        this.enableChromaKey = document.getElementById('enable-chroma-key');
        this.chromaColorSelect = document.getElementById('chroma-color-select');
        this.chromaColor = document.getElementById('chroma-color');
        this.chromaSimilarity = document.getElementById('chroma-similarity');
        this.similarityValue = document.getElementById('similarity-value');

        // Preview
        this.previewContainer = document.getElementById('preview-container');

        // Progress
        this.progressContainer = document.getElementById('progress-container');
        this.progressFill = document.getElementById('progress-fill');
        this.progressPercent = document.getElementById('progress-percent');
        this.progressTime = document.getElementById('progress-time');

        // Status
        this.statusMessage = document.getElementById('status-message');

        // Batch elements
        this.batchList = document.getElementById('batch-list');
        this.batchCount = document.getElementById('batch-count');
        this.batchItems = document.getElementById('batch-items');
    }

    bindEvents() {
        this.selectAudioBtn.addEventListener('click', () => this.selectAudioFile());
        this.selectImageBtn.addEventListener('click', () => this.selectImageFile());
        this.selectOverlayBtn.addEventListener('click', () => this.selectOverlayFile());
        this.addToQueueBtn.addEventListener('click', () => {
            console.log('Add to queue button clicked');
            this.addToQueue();
        });
        this.createSingleBtn.addEventListener('click', () => {
            console.log('Create single button clicked');
            this.createSingleVideo(this.audioPath);
        });
        this.processQueueBtn.addEventListener('click', () => {
            console.log('Process queue button clicked');
            this.processBatchQueue();
        });
        this.clearQueueBtn.addEventListener('click', () => {
            console.log('Clear queue button clicked');
            this.clearQueue();
        });

        // Setup drag and drop
        this.setupDragAndDrop('audio-drop-zone', ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a'], (file) => this.handleAudioDrop(file));
        this.setupDragAndDrop('image-drop-zone', ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'], (file) => this.handleImageDrop(file));
        this.setupDragAndDrop('overlay-drop-zone', ['mp4', 'mov', 'avi', 'webm', 'mkv'], (file) => this.handleOverlayDrop(file));

        // Overlay scale slider
        this.overlayScale.addEventListener('input', (e) => {
            this.scaleValue.textContent = e.target.value + '%';
            this.updatePreview();
        });

        // Overlay X slider
        this.overlayX.addEventListener('input', (e) => {
            this.xValue.textContent = e.target.value + '%';
            this.updatePreview();
        });

        // Overlay Y slider
        this.overlayY.addEventListener('input', (e) => {
            this.yValue.textContent = e.target.value + '%';
            this.updatePreview();
        });

        // Chroma key checkbox
        this.enableChromaKey.addEventListener('change', (e) => {
            this.chromaColorSelect.style.display = e.target.checked ? 'block' : 'none';
        });

        // Chroma similarity slider
        this.chromaSimilarity.addEventListener('input', (e) => {
            this.similarityValue.textContent = e.target.value;
        });

        // Listen for video progress
        ipcRenderer.on('video-progress', (event, data) => {
            this.updateProgress(data);
        });
    }

    async selectAudioFile() {
        try {
            const filePath = await ipcRenderer.invoke('select-audio-file');
            if (filePath) {
                this.audioPath = filePath;
                this.audioFileName.textContent = this.getFileName(filePath);

                // Get audio duration
                const duration = await ipcRenderer.invoke('get-audio-duration', filePath);
                this.audioDuration = duration;

                this.showAudioInfo(duration);
                this.checkCanCreateVideo();
            }
        } catch (error) {
            this.showError('เกิดข้อผิดพลาดในการเลือกไฟล์เสียง: ' + error.message);
        }
    }

    async selectImageFile() {
        try {
            const filePath = await ipcRenderer.invoke('select-image-file');
            if (filePath) {
                this.imagePath = filePath;
                this.imageFileName.textContent = this.getFileName(filePath);
                this.showImagePreview(filePath);
                this.checkCanCreateVideo();
            }
        } catch (error) {
            this.showError('เกิดข้อผิดพลาดในการเลือกรูปภาพ: ' + error.message);
        }
    }

    async selectOverlayFile() {
        try {
            const filePath = await ipcRenderer.invoke('select-overlay-file');
            if (filePath) {
                this.overlayPath = filePath;
                this.overlayFileName.textContent = this.getFileName(filePath);
                this.overlaySettings.style.display = 'block';
                this.overlayScaleGroup.style.display = 'block';
                this.chromaKeyGroup.style.display = 'block';
                this.updatePreview();
            }
        } catch (error) {
            this.showError('เกิดข้อผิดพลาดในการเลือกวิดีโอ overlay: ' + error.message);
        }
    }

    showAudioInfo(duration) {
        const minutes = Math.floor(duration / 60);
        const seconds = Math.floor(duration % 60);
        const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

        this.audioInfo.innerHTML = `
            <strong>ความยาว:</strong> ${timeStr} (${duration.toFixed(2)} วินาที)
        `;
        this.audioInfo.style.display = 'block';
    }

    showImagePreview(imagePath) {
        const wrapper = document.createElement('div');
        wrapper.className = 'preview-wrapper';

        const img = document.createElement('img');
        img.src = `file://${imagePath}`;
        img.className = 'preview-image';
        img.alt = 'Preview';
        img.id = 'main-preview-image';

        wrapper.appendChild(img);
        this.previewContainer.innerHTML = '';
        this.previewContainer.appendChild(wrapper);

        // Update preview if overlay exists
        if (this.overlayPath) {
            this.updatePreview();
        }
    }

    updatePreview() {
        if (!this.imagePath || !this.overlayPath) return;

        const wrapper = this.previewContainer.querySelector('.preview-wrapper');
        if (!wrapper) return;

        // Remove existing overlay
        const existingOverlay = wrapper.querySelector('.preview-overlay');
        if (existingOverlay) existingOverlay.remove();

        const mainImg = wrapper.querySelector('.preview-image');
        if (!mainImg) return;

        const applyOverlay = () => {
            const scale = this.overlayScale.value / 100;
            const xPercent = this.overlayX.value / 100;
            const yPercent = this.overlayY.value / 100;

            const overlayWidth = mainImg.offsetWidth * scale;
            const overlayHeight = mainImg.offsetHeight * scale;

            // Calculate position based on X Y percentage
            const x = (mainImg.offsetWidth - overlayWidth) * xPercent;
            const y = (mainImg.offsetHeight - overlayHeight) * yPercent;

            // Always use video element (no chroma key in preview to avoid lag)
            const video = document.createElement('video');
            video.src = `file://${this.overlayPath}`;
            video.className = 'preview-overlay';
            video.muted = true;
            video.loop = true;
            video.autoplay = true;
            video.style.width = overlayWidth + 'px';
            video.style.height = overlayHeight + 'px';
            video.style.left = x + 'px';
            video.style.top = y + 'px';
            wrapper.appendChild(video);
        };

        // Trigger update if image already loaded
        if (mainImg.complete) {
            applyOverlay();
        } else {
            mainImg.onload = applyOverlay;
        }
    }

    checkCanCreateVideo() {
        const canCreate = this.audioPath && this.imagePath && !this.isProcessing;
        this.addToQueueBtn.disabled = !canCreate;
        this.createSingleBtn.disabled = !canCreate;
    }

    addToQueue() {
        if (!this.audioPath || !this.imagePath) {
            this.showError('กรุณาเลือกไฟล์เสียงและรูปภาพ');
            return;
        }

        const queueItem = {
            audioPath: this.audioPath,
            imagePath: this.imagePath,
            overlayPath: this.overlayPath || null,
            aspectRatio: this.aspectRatio.value,
            overlayX: parseInt(this.overlayX.value) || 50,
            overlayY: parseInt(this.overlayY.value) || 50,
            overlayScale: parseInt(this.overlayScale.value) || 100,
            enableChromaKey: this.enableChromaKey.checked || false,
            chromaColor: this.chromaColor.value || 'black',
            chromaSimilarity: parseFloat(this.chromaSimilarity.value) || 0.6,
            status: 'pending',
            audioFileName: this.getFileName(this.audioPath),
            imageFileName: this.getFileName(this.imagePath),
            overlayFileName: this.overlayPath ? this.getFileName(this.overlayPath) : null
        };

        console.log('Adding to queue:', queueItem);
        this.batchQueue.push(queueItem);
        this.updateBatchDisplay();

        // Reset form for next item
        this.audioPath = null;
        this.audioFileName.textContent = 'ยังไม่ได้เลือกไฟล์';
        this.audioInfo.style.display = 'none';
        this.checkCanCreateVideo();

        this.showSuccess(`เพิ่มเข้าคิวแล้ว! (${this.batchQueue.length} คลิป)`);
        setTimeout(() => this.hideStatus(), 2000);
    }

    clearQueue() {
        if (confirm('ต้องการล้างคิวทั้งหมดหรือไม่?')) {
            this.batchQueue = [];
            this.updateBatchDisplay();
            this.showSuccess('ล้างคิวเรียบร้อยแล้ว');
            setTimeout(() => this.hideStatus(), 2000);
        }
    }

    removeFromQueue(index) {
        this.batchQueue.splice(index, 1);
        this.updateBatchDisplay();
        if (this.batchQueue.length === 0) {
            this.showSuccess('ลบคลิปออกจากคิวแล้ว');
            setTimeout(() => this.hideStatus(), 2000);
        }
    }

    async createSingleVideo(audioPath, queueItem = null, batchItemElement = null) {
        // Don't check isProcessing in batch mode
        const isBatchMode = queueItem !== null;

        if (!isBatchMode && this.isProcessing) {
            console.log('Already processing, skipping...');
            return false;
        }

        try {
            if (!isBatchMode) {
                this.isProcessing = true;
                this.addToQueueBtn.disabled = true;
                this.createSingleBtn.disabled = true;
            }
            this.hideStatus();

            // Use queue item settings or current form settings
            const settings = queueItem || {
                audioPath: audioPath,
                imagePath: this.imagePath,
                overlayPath: this.overlayPath,
                aspectRatio: this.aspectRatio.value,
                overlayX: parseInt(this.overlayX.value) || 50,
                overlayY: parseInt(this.overlayY.value) || 50,
                overlayScale: parseInt(this.overlayScale.value) || 100,
                enableChromaKey: this.enableChromaKey.checked,
                chromaColor: this.chromaColor.value || 'black',
                chromaSimilarity: parseFloat(this.chromaSimilarity.value) || 0.6
            };

            console.log('Creating video with settings:', settings);

            // Get audio duration for progress calculation
            this.currentVideoDuration = await ipcRenderer.invoke('get-audio-duration', settings.audioPath);
            console.log('Audio duration:', this.currentVideoDuration);

            // Generate output path automatically
            const outputPath = await ipcRenderer.invoke('generate-output-path', settings.audioPath);

            // Show progress
            this.showProgress();

            // Update batch item status if in batch mode
            if (batchItemElement) {
                const statusSpan = batchItemElement.querySelector('.batch-item-status');
                statusSpan.textContent = 'กำลังสร้าง...';
                statusSpan.className = 'batch-item-status batch-item-processing';
            }

            // Create video with overlay options
            const result = await ipcRenderer.invoke('create-video', {
                audioPath: settings.audioPath,
                imagePath: settings.imagePath,
                outputPath: outputPath,
                aspectRatio: settings.aspectRatio,
                overlayPath: settings.overlayPath || null,
                overlayX: settings.overlayX || 50,
                overlayY: settings.overlayY || 50,
                overlayScale: settings.overlayScale || 100,
                enableChromaKey: settings.enableChromaKey || false,
                chromaColor: settings.chromaColor || 'black',
                chromaSimilarity: settings.chromaSimilarity || 0.6
            });

            this.hideProgress();

            // Update batch item status
            if (batchItemElement) {
                const statusSpan = batchItemElement.querySelector('.batch-item-status');
                statusSpan.textContent = 'เสร็จสิ้น';
                statusSpan.className = 'batch-item-status batch-item-completed';
            }

            // Show success message with file location
            const fileName = this.getFileName(outputPath);
            if (!queueItem) {
                this.showSuccess(`สร้างวิดีโอเสร็จเรียบร้อยแล้ว!\nบันทึกที่: video done/${fileName}`);
            }

            return true;

        } catch (error) {
            this.hideProgress();

            console.error('Error creating video:', error);

            // Update batch item status on error
            if (batchItemElement) {
                const statusSpan = batchItemElement.querySelector('.batch-item-status');
                statusSpan.textContent = 'ผิดพลาด';
                statusSpan.className = 'batch-item-status batch-item-error';
            }

            if (!queueItem) {
                this.showError('เกิดข้อผิดพลาดในการสร้างวิดีโอ: ' + error.message);
            } else {
                console.error('Batch item error:', error.message);
            }

            return false;
        } finally {
            if (!isBatchMode) {
                this.isProcessing = false;
                this.checkCanCreateVideo();
            }
            this.currentVideoDuration = null;
        }
    }

    async processBatchQueue() {
        console.log('processBatchQueue called, queue length:', this.batchQueue.length);

        if (this.batchQueue.length === 0) {
            this.showError('ไม่มีคลิปในคิว');
            return;
        }

        console.log('Starting batch processing...');
        this.isProcessing = true;
        this.addToQueueBtn.disabled = true;
        this.createSingleBtn.disabled = true;

        let successCount = 0;
        let errorCount = 0;

        for (let i = 0; i < this.batchQueue.length; i++) {
            console.log(`Processing item ${i + 1}/${this.batchQueue.length}`);
            const item = this.batchQueue[i];
            const batchItemElement = this.batchItems.children[i];

            item.status = 'processing';

            // Update batch progress in status message
            this.statusMessage.textContent = `กำลังสร้างคลิป ${i + 1}/${this.batchQueue.length}`;
            this.statusMessage.className = 'status-message';
            this.statusMessage.style.display = 'block';
            this.statusMessage.style.background = 'rgba(255, 165, 0, 0.2)';
            this.statusMessage.style.border = '1px solid #ff8c00';
            this.statusMessage.style.color = '#ffaa00';

            try {
                const success = await this.createSingleVideo(item.audioPath, item, batchItemElement);

                if (success) {
                    item.status = 'completed';
                    successCount++;
                    console.log(`Item ${i + 1} completed successfully`);
                } else {
                    item.status = 'error';
                    errorCount++;
                    console.log(`Item ${i + 1} failed`);
                }
            } catch (error) {
                console.error(`Error processing item ${i + 1}:`, error);
                item.status = 'error';
                errorCount++;
            }
        }

        this.isProcessing = false;
        this.checkCanCreateVideo();
        console.log(`Batch completed. Success: ${successCount}, Errors: ${errorCount}`);

        // Show summary
        this.showSuccess(`Batch สำเร็จ: ${successCount}/${this.batchQueue.length} คลิป\n${errorCount > 0 ? `ผิดพลาด: ${errorCount} คลิป` : ''}`);
    }

    updateBatchDisplay() {
        if (this.batchQueue.length === 0) {
            this.batchList.style.display = 'none';
            return;
        }

        this.batchList.style.display = 'block';
        this.batchCount.textContent = this.batchQueue.length;
        this.batchItems.innerHTML = '';

        this.batchQueue.forEach((item, index) => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'batch-item';

            // Info section
            const infoDiv = document.createElement('div');
            infoDiv.className = 'batch-item-info';

            const fileName = document.createElement('div');
            fileName.textContent = `${index + 1}. ${item.audioFileName}`;
            fileName.style.fontWeight = '600';

            const details = document.createElement('div');
            details.className = 'batch-item-details';
            const detailsParts = [
                `รูป: ${item.imageFileName}`,
                item.overlayFileName ? `Overlay: ${item.overlayFileName}` : null,
                `สัดส่วน: ${item.aspectRatio}`
            ].filter(Boolean);
            details.textContent = detailsParts.join(' | ');

            infoDiv.appendChild(fileName);
            infoDiv.appendChild(details);

            // Status and actions
            const actionsDiv = document.createElement('div');
            actionsDiv.style.display = 'flex';
            actionsDiv.style.alignItems = 'center';

            const status = document.createElement('span');
            status.className = `batch-item-status batch-item-${item.status}`;
            status.textContent = this.getStatusText(item.status);

            const removeBtn = document.createElement('button');
            removeBtn.className = 'batch-item-remove';
            removeBtn.textContent = '×';
            removeBtn.onclick = () => this.removeFromQueue(index);

            actionsDiv.appendChild(status);
            if (item.status === 'pending') {
                actionsDiv.appendChild(removeBtn);
            }

            itemDiv.appendChild(infoDiv);
            itemDiv.appendChild(actionsDiv);
            this.batchItems.appendChild(itemDiv);
        });
    }

    getStatusText(status) {
        const statusMap = {
            'pending': 'รอดำเนินการ',
            'processing': 'กำลังสร้าง...',
            'completed': 'เสร็จสิ้น',
            'error': 'ผิดพลาด'
        };
        return statusMap[status] || status;
    }

    updateProgress(data) {
        let percent = data.percent || 0;

        // If FFmpeg doesn't provide percent (returns 0), calculate from timemark
        if (percent === 0 && data.timemark && this.currentVideoDuration) {
            const timeParts = data.timemark.split(':');
            if (timeParts.length === 3) {
                const hours = parseInt(timeParts[0]) || 0;
                const minutes = parseInt(timeParts[1]) || 0;
                const seconds = parseFloat(timeParts[2]) || 0;

                const currentTime = hours * 3600 + minutes * 60 + seconds;

                // Only calculate if currentTime is positive
                if (currentTime > 0 && this.currentVideoDuration > 0) {
                    percent = (currentTime / this.currentVideoDuration) * 100;
                }
            }
        }

        percent = Math.min(100, Math.max(0, percent));
        this.progressFill.style.width = percent + '%';
        this.progressPercent.textContent = Math.round(percent) + '%';
        this.progressTime.textContent = data.timemark || '00:00:00';
    }

    showProgress() {
        this.progressContainer.style.display = 'block';
        this.progressFill.style.width = '0%';
        this.progressPercent.textContent = '0%';
        this.progressTime.textContent = '00:00:00';
    }

    hideProgress() {
        this.progressContainer.style.display = 'none';
    }

    showSuccess(message) {
        this.statusMessage.textContent = message;
        this.statusMessage.className = 'status-message status-success';
        this.statusMessage.style.display = 'block';

        setTimeout(() => {
            this.hideStatus();
        }, 5000);
    }

    showError(message) {
        this.statusMessage.textContent = message;
        this.statusMessage.className = 'status-message status-error';
        this.statusMessage.style.display = 'block';
    }

    hideStatus() {
        this.statusMessage.style.display = 'none';
    }

    getFileName(filePath) {
        return filePath.split(/[\\/]/).pop();
    }

    setupDragAndDrop(zoneId, allowedExtensions, callback) {
        const zone = document.getElementById(zoneId);
        if (!zone) return;

        // Prevent default drag behaviors
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            zone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
        });

        // Highlight drop zone when dragging over it
        ['dragenter', 'dragover'].forEach(eventName => {
            zone.addEventListener(eventName, () => {
                zone.classList.add('drag-over');
            });
        });

        ['dragleave', 'drop'].forEach(eventName => {
            zone.addEventListener(eventName, () => {
                zone.classList.remove('drag-over');
            });
        });

        // Handle dropped files
        zone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                const file = files[0];
                const ext = file.name.split('.').pop().toLowerCase();

                if (allowedExtensions.includes(ext)) {
                    callback(file.path);
                } else {
                    this.showError(`กรุณาเลือกไฟล์นามสกุล: ${allowedExtensions.join(', ')}`);
                }
            }
        });
    }

    async handleAudioDrop(filePath) {
        try {
            this.audioPath = filePath;
            this.audioFileName.textContent = this.getFileName(filePath);

            // Get audio duration
            const duration = await ipcRenderer.invoke('get-audio-duration', filePath);
            this.audioDuration = duration;

            this.showAudioInfo(duration);
            this.checkCanCreateVideo();
        } catch (error) {
            this.showError('เกิดข้อผิดพลาดในการโหลดไฟล์เสียง: ' + error.message);
        }
    }

    handleImageDrop(filePath) {
        this.imagePath = filePath;
        this.imageFileName.textContent = this.getFileName(filePath);
        this.showImagePreview(filePath);
        this.checkCanCreateVideo();
    }

    handleOverlayDrop(filePath) {
        this.overlayPath = filePath;
        this.overlayFileName.textContent = this.getFileName(filePath);
        this.overlaySettings.style.display = 'block';
        this.overlayScaleGroup.style.display = 'block';
        this.chromaKeyGroup.style.display = 'block';
        this.updatePreview();
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new VideoCreator();
});