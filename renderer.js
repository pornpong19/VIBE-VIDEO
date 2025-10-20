const { ipcRenderer } = require('electron');

class VideoCreator {
    constructor() {
        this.audioPath = null;
        this.imagePath = null;
        this.audioDuration = null;
        this.isProcessing = false;

        this.initializeElements();
        this.bindEvents();
    }

    initializeElements() {
        // Buttons
        this.selectAudioBtn = document.getElementById('select-audio');
        this.selectImageBtn = document.getElementById('select-image');
        this.createVideoBtn = document.getElementById('create-video');

        // File name displays
        this.audioFileName = document.getElementById('audio-file-name');
        this.imageFileName = document.getElementById('image-file-name');

        // Audio info
        this.audioInfo = document.getElementById('audio-info');

        // Aspect ratio
        this.aspectRatio = document.getElementById('aspect-ratio');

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
        this.createVideoBtn.addEventListener('click', () => this.createVideo());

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
        const img = document.createElement('img');
        img.src = `file://${imagePath}`;
        img.className = 'preview-image';
        img.alt = 'Preview';

        this.previewContainer.innerHTML = '';
        this.previewContainer.appendChild(img);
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

            // Create video
            const result = await ipcRenderer.invoke('create-video', {
                audioPath: this.audioPath,
                imagePath: this.imagePath,
                outputPath: outputPath,
                aspectRatio: this.aspectRatio.value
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
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new VideoCreator();
});