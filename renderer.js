const { ipcRenderer } = require('electron');

class VideoCreator {
    constructor() {
        this.audioPath = null;
        this.imagePath = null;
        this.overlayPath = null;
        this.audioDuration = null;
        this.isProcessing = false;

        this.initializeElements();
        this.bindEvents();
    }

    initializeElements() {
        // Buttons
        this.selectAudioBtn = document.getElementById('select-audio');
        this.selectImageBtn = document.getElementById('select-image');
        this.selectOverlayBtn = document.getElementById('select-overlay');
        this.createVideoBtn = document.getElementById('create-video');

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
    }

    bindEvents() {
        this.selectAudioBtn.addEventListener('click', () => this.selectAudioFile());
        this.selectImageBtn.addEventListener('click', () => this.selectImageFile());
        this.selectOverlayBtn.addEventListener('click', () => this.selectOverlayFile());
        this.createVideoBtn.addEventListener('click', () => this.createVideo());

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
        this.createVideoBtn.disabled = !canCreate;
    }

    async createVideo() {
        if (!this.audioPath || !this.imagePath || this.isProcessing) {
            return;
        }

        try {
            this.isProcessing = true;
            this.createVideoBtn.disabled = true;
            this.hideStatus();

            // Generate output path automatically
            const outputPath = await ipcRenderer.invoke('generate-output-path', this.audioPath);

            // Show progress
            this.showProgress();

            // Create video with overlay options
            const result = await ipcRenderer.invoke('create-video', {
                audioPath: this.audioPath,
                imagePath: this.imagePath,
                outputPath: outputPath,
                aspectRatio: this.aspectRatio.value,
                overlayPath: this.overlayPath,
                overlayX: parseInt(this.overlayX.value),
                overlayY: parseInt(this.overlayY.value),
                overlayScale: parseInt(this.overlayScale.value),
                enableChromaKey: this.enableChromaKey.checked,
                chromaColor: this.chromaColor.value,
                chromaSimilarity: parseFloat(this.chromaSimilarity.value)
            });

            this.hideProgress();

            // Show success message with file location
            const fileName = this.getFileName(outputPath);
            this.showSuccess(`สร้างวิดีโอเสร็จเรียบร้อยแล้ว!\nบันทึกที่: video done/${fileName}`);

        } catch (error) {
            this.hideProgress();
            this.showError('เกิดข้อผิดพลาดในการสร้างวิดีโอ: ' + error.message);
        } finally {
            this.isProcessing = false;
            this.checkCanCreateVideo();
        }
    }

    updateProgress(data) {
        const percent = Math.min(100, Math.max(0, data.percent || 0));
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