const path = require('path');
const fs = require('fs');
const RAMDiskManager = require('./ramdisk-manager');
const GPUVideoProcessor = require('./gpu-processor');

/**
 * Queue Processor - ประมวลผลวิดีโอแบบ Queue ด้วย GPU + RAMDisk
 */
class QueueProcessor {
    constructor(config = {}) {
        this.config = {
            useRAMDisk: config.useRAMDisk !== false,
            useGPU: config.useGPU !== false,
            ramDiskDrive: config.ramDiskDrive || 'R:',
            ramDiskSize: config.ramDiskSize || '16GB',
            outputDir: config.outputDir || path.join(__dirname, 'video done'),
            logDir: config.logDir || path.join(__dirname, 'logs'),
            ffmpegPath: config.ffmpegPath,
            ffprobePath: config.ffprobePath,
            priority: config.priority || 'normal' // low, normal, high
        };

        // Initialize managers
        this.ramDiskManager = new RAMDiskManager({
            ramDiskDrive: this.config.ramDiskDrive,
            ramDiskSize: this.config.ramDiskSize,
            useRAMDisk: this.config.useRAMDisk
        });

        this.gpuProcessor = new GPUVideoProcessor(
            this.config.ffmpegPath,
            this.config.ffprobePath
        );

        this.queue = [];
        this.isProcessing = false;
        this.currentItemIndex = -1;
        this.stats = {
            total: 0,
            completed: 0,
            failed: 0,
            startTime: null,
            endTime: null
        };

        // Event callbacks
        this.onProgress = null;
        this.onItemComplete = null;
        this.onItemError = null;
        this.onQueueComplete = null;

        this.initialized = false;
    }

    /**
     * เริ่มต้นระบบ
     */
    async initialize() {
        if (this.initialized) return;

        console.log('='.repeat(60));
        console.log('Initializing Queue Processor...');
        console.log('='.repeat(60));

        // สร้างโฟลเดอร์ output
        if (!fs.existsSync(this.config.outputDir)) {
            fs.mkdirSync(this.config.outputDir, { recursive: true });
            console.log(`✓ Created output directory: ${this.config.outputDir}`);
        }

        // สร้างโฟลเดอร์ log
        if (!fs.existsSync(this.config.logDir)) {
            fs.mkdirSync(this.config.logDir, { recursive: true });
            console.log(`✓ Created log directory: ${this.config.logDir}`);
        }

        // Initialize RAMDisk
        if (this.config.useRAMDisk) {
            await this.ramDiskManager.initialize();
            const status = this.ramDiskManager.getStatus();
            console.log(`✓ RAMDisk: ${status.enabled ? 'Enabled' : 'Disabled'}`);
            if (status.enabled) {
                console.log(`  Drive: ${status.drive}`);
                console.log(`  Available: ${status.availableSpace} MB`);
            }
        } else {
            console.log('✓ RAMDisk: Disabled (using SSD)');
        }

        // Check GPU support
        if (this.config.useGPU) {
            const nvencSupported = await this.gpuProcessor.checkNVENCSupport();
            this.config.useGPU = nvencSupported;
            console.log(`✓ GPU Encoding: ${nvencSupported ? 'Enabled (NVENC)' : 'Disabled (Fallback to CPU)'}`);
        } else {
            console.log('✓ GPU Encoding: Disabled');
        }

        console.log('='.repeat(60));
        this.initialized = true;
    }

    /**
     * เพิ่มงานเข้า Queue
     */
    addToQueue(item) {
        const queueItem = {
            id: Date.now() + Math.random(),
            audioPath: item.audioPath,
            imagePath: item.imagePath,
            overlayPath: item.overlayPath || null,
            aspectRatio: item.aspectRatio || '1920x1080',
            overlayX: item.overlayX || 50,
            overlayY: item.overlayY || 50,
            overlayScale: item.overlayScale || 100,
            enableChromaKey: item.enableChromaKey || false,
            chromaColor: item.chromaColor || 'green',
            chromaSimilarity: item.chromaSimilarity || 0.3,
            outputPath: item.outputPath || this.generateOutputPath(item.audioPath),
            status: 'pending',
            progress: 0,
            error: null,
            startTime: null,
            endTime: null,
            metadata: item.metadata || {}
        };

        this.queue.push(queueItem);
        this.stats.total = this.queue.length;

        console.log(`Added to queue: ${path.basename(queueItem.audioPath)} (${this.queue.length} items)`);

        return queueItem.id;
    }

    /**
     * ล้าง Queue
     */
    clearQueue() {
        if (this.isProcessing) {
            throw new Error('Cannot clear queue while processing');
        }
        this.queue = [];
        this.stats.total = 0;
        console.log('Queue cleared');
    }

    /**
     * ลบ item จาก Queue
     */
    removeFromQueue(itemId) {
        if (this.isProcessing) {
            throw new Error('Cannot remove items while processing');
        }
        const index = this.queue.findIndex(item => item.id === itemId);
        if (index !== -1) {
            this.queue.splice(index, 1);
            this.stats.total = this.queue.length;
            console.log(`Removed item ${itemId} from queue`);
            return true;
        }
        return false;
    }

    /**
     * เริ่มประมวลผล Queue
     */
    async processQueue() {
        if (!this.initialized) {
            await this.initialize();
        }

        if (this.isProcessing) {
            throw new Error('Queue is already processing');
        }

        if (this.queue.length === 0) {
            throw new Error('Queue is empty');
        }

        this.isProcessing = true;
        this.stats.startTime = Date.now();
        this.stats.completed = 0;
        this.stats.failed = 0;

        console.log('='.repeat(60));
        console.log(`Starting Queue Processing (${this.queue.length} items)`);
        console.log('='.repeat(60));

        for (let i = 0; i < this.queue.length; i++) {
            this.currentItemIndex = i;
            const item = this.queue[i];

            console.log(`\n[${i + 1}/${this.queue.length}] Processing: ${path.basename(item.audioPath)}`);

            try {
                await this.processItem(item);
                this.stats.completed++;
            } catch (error) {
                console.error(`Error processing item ${i + 1}:`, error.message);
                this.stats.failed++;
            }
        }

        this.stats.endTime = Date.now();
        this.isProcessing = false;
        this.currentItemIndex = -1;

        // Generate summary
        this.printSummary();

        // Cleanup RAMDisk
        if (this.config.useRAMDisk) {
            await this.ramDiskManager.cleanup();
        }

        // Call completion callback
        if (this.onQueueComplete) {
            this.onQueueComplete(this.stats);
        }

        return this.stats;
    }

    /**
     * ประมวลผล item เดียว
     */
    async processItem(item) {
        item.status = 'processing';
        item.startTime = Date.now();

        let ramAudioPath = item.audioPath;
        let ramImagePath = item.imagePath;
        let ramOverlayPath = item.overlayPath;
        let ramOutputPath = item.outputPath;

        try {
            // Step 1: Copy inputs to RAMDisk (if enabled)
            if (this.config.useRAMDisk && this.ramDiskManager.isInitialized) {
                console.log('Copying files to RAMDisk...');

                ramAudioPath = await this.ramDiskManager.copyToRAMDisk(item.audioPath);
                ramImagePath = await this.ramDiskManager.copyToRAMDisk(item.imagePath);

                if (item.overlayPath) {
                    ramOverlayPath = await this.ramDiskManager.copyToRAMDisk(item.overlayPath);
                }

                // Generate temp output path in RAMDisk
                ramOutputPath = this.ramDiskManager.getTempOutputPath(path.basename(item.outputPath));
            }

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
                {
                    audioPath: ramAudioPath,
                    imagePath: ramImagePath,
                    outputPath: ramOutputPath,
                    aspectRatio: item.aspectRatio,
                    overlayPath: ramOverlayPath,
                    overlayX: item.overlayX,
                    overlayY: item.overlayY,
                    overlayScale: item.overlayScale,
                    enableChromaKey: item.enableChromaKey,
                    chromaColor: item.chromaColor,
                    chromaSimilarity: item.chromaSimilarity,
                    useGPU: this.config.useGPU
                },
                (progress) => {
                    item.progress = progress.percent;

                    // Call progress callback
                    if (this.onProgress) {
                        this.onProgress({
                            itemIndex: this.currentItemIndex,
                            totalItems: this.queue.length,
                            item: item,
                            progress: progress,
                            audioDuration: audioDuration  // ส่ง duration ไปด้วย
                        });
                    }
                }
            );

            // Step 3: Move output from RAMDisk to SSD (if using RAMDisk)
            if (this.config.useRAMDisk && ramOutputPath !== item.outputPath) {
                console.log('Moving output to SSD...');
                await this.ramDiskManager.moveFromRAMDisk(ramOutputPath, item.outputPath);

                // Cleanup temp files in RAMDisk
                this.cleanupTempFiles([ramAudioPath, ramImagePath, ramOverlayPath]);
            }

            // Success
            item.status = 'completed';
            item.endTime = Date.now();
            item.progress = 100;

            const duration = ((item.endTime - item.startTime) / 1000).toFixed(2);
            console.log(`✓ Completed in ${duration}s: ${path.basename(item.outputPath)}`);

            // Call completion callback
            if (this.onItemComplete) {
                this.onItemComplete(item);
            }

        } catch (error) {
            item.status = 'failed';
            item.error = error.message;
            item.endTime = Date.now();

            console.error(`✗ Failed: ${error.message}`);

            // Cleanup on error
            if (this.config.useRAMDisk) {
                this.cleanupTempFiles([ramAudioPath, ramImagePath, ramOverlayPath, ramOutputPath]);
            }

            // Call error callback
            if (this.onItemError) {
                this.onItemError(item, error);
            }

            throw error;
        }
    }

    /**
     * ลบไฟล์ temp
     */
    cleanupTempFiles(files) {
        for (const file of files) {
            if (file && fs.existsSync(file)) {
                try {
                    fs.unlinkSync(file);
                } catch (error) {
                    console.warn(`Cannot delete temp file: ${file}`);
                }
            }
        }
    }

    /**
     * สร้าง output path อัตโนมัติ
     */
    generateOutputPath(audioPath) {
        const fileName = path.basename(audioPath, path.extname(audioPath));
        return path.join(this.config.outputDir, `${fileName}.mp4`);
    }

    /**
     * แสดงสรุปผล
     */
    printSummary() {
        const duration = ((this.stats.endTime - this.stats.startTime) / 1000).toFixed(2);

        console.log('\n' + '='.repeat(60));
        console.log('QUEUE PROCESSING SUMMARY');
        console.log('='.repeat(60));
        console.log(`Total items:      ${this.stats.total}`);
        console.log(`Completed:        ${this.stats.completed} ✓`);
        console.log(`Failed:           ${this.stats.failed} ✗`);
        console.log(`Total time:       ${duration}s`);
        console.log(`Average per item: ${(duration / this.stats.total).toFixed(2)}s`);
        console.log('='.repeat(60));
    }

    /**
     * ดูสถานะ Queue
     */
    getStatus() {
        return {
            isProcessing: this.isProcessing,
            currentItemIndex: this.currentItemIndex,
            queueLength: this.queue.length,
            stats: this.stats,
            config: {
                useRAMDisk: this.config.useRAMDisk,
                useGPU: this.config.useGPU,
                ramDiskDrive: this.config.ramDiskDrive
            }
        };
    }

    /**
     * ยกเลิกการประมวลผล
     */
    cancel() {
        if (!this.isProcessing) return;

        console.log('Cancelling queue processing...');
        this.gpuProcessor.cancel();
        this.isProcessing = false;
    }
}

module.exports = QueueProcessor;
