const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

/**
 * GPU Video Processor - ใช้ NVENC ของการ์ดจอ NVIDIA
 * เหมาะสำหรับ RTX 4060
 */
class GPUVideoProcessor {
    constructor(ffmpegPath, ffprobePath) {
        if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath);
        if (ffprobePath) ffmpeg.setFfprobePath(ffprobePath);

        this.currentProcess = null;
    }

    /**
     * ตรวจสอบว่าการ์ดจอรองรับ NVENC หรือไม่
     */
    async checkNVENCSupport() {
        return new Promise((resolve) => {
            ffmpeg()
                .input('color=c=black:s=640x480:d=1')
                .inputFormat('lavfi')
                .outputOptions(['-c:v h264_nvenc', '-f null'])
                .output('-')
                .on('start', (cmd) => {
                    console.log('Testing NVENC support...');
                })
                .on('end', () => {
                    console.log('✓ NVENC is supported');
                    resolve(true);
                })
                .on('error', (err) => {
                    console.warn('⚠ NVENC not available:', err.message);
                    console.warn('Falling back to CPU encoding (libx264)');
                    resolve(false);
                })
                .run();
        });
    }

    /**
     * สร้างวิดีโอด้วย GPU (NVENC)
     */
    async createVideoWithGPU(options, onProgress) {
        const {
            audioPath,
            imagePath,
            outputPath,
            aspectRatio,
            overlayPath,
            overlayX = 50,
            overlayY = 50,
            overlayScale = 100,
            enableChromaKey = false,
            chromaColor = 'green',
            chromaSimilarity = 0.3,
            useGPU = true // สามารถปิดใช้ GPU ได้
        } = options;

        return new Promise((resolve, reject) => {
            // Validate inputs
            if (!fs.existsSync(audioPath)) {
                return reject(new Error(`Audio file not found: ${audioPath}`));
            }
            if (!fs.existsSync(imagePath)) {
                return reject(new Error(`Image file not found: ${imagePath}`));
            }
            if (overlayPath && !fs.existsSync(overlayPath)) {
                return reject(new Error(`Overlay file not found: ${overlayPath}`));
            }

            const [width, height] = aspectRatio.split('x').map(Number);

            // สร้าง FFmpeg command
            const command = ffmpeg()
                .input(imagePath)
                .inputOptions(['-loop 1'])
                .input(audioPath);

            // GPU Decoding (ถ้าเปิดใช้) - แต่ไม่ใช้ cuda output format เพื่อให้ทำงานกับ overlay ได้
            if (useGPU) {
                command.inputOptions(['-hwaccel cuda']);
            }

            // Add overlay input
            if (overlayPath) {
                command.input(overlayPath).inputOptions(['-stream_loop -1']);
            }

            // Build filter complex - ใช้ CPU filters ทั้งหมดเพื่อความเสถียร
            // GPU จะทำงานที่ตอน encode (h264_nvenc) เท่านั้น
            let filterComplex = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black[base]`;

            // Overlay filter
            if (overlayPath) {
                const scale = overlayScale / 100;
                const overlayWidth = Math.floor(width * scale);
                const overlayHeight = Math.floor(height * scale);

                const xPercent = overlayX / 100;
                const yPercent = overlayY / 100;

                const xPos = Math.floor((width - overlayWidth) * xPercent);
                const yPos = Math.floor((height - overlayHeight) * yPercent);

                // Build overlay filter
                let overlayFilter = `[2:v]scale=${overlayWidth}:${overlayHeight}`;

                // Chroma key
                if (enableChromaKey) {
                    const chromaKeyColors = {
                        'green': '0x00FF00',
                        'blue': '0x0000FF',
                        'black': '0x000000',
                        'white': '0xFFFFFF'
                    };

                    const keyColor = chromaKeyColors[chromaColor] || '0x00FF00';
                    const similarity = chromaSimilarity || 0.3;
                    const blend = 0.1;

                    overlayFilter += `,colorkey=${keyColor}:${similarity}:${blend}`;
                }

                overlayFilter += `[ovr];[base][ovr]overlay=${xPos}:${yPos}:shortest=1`;
                filterComplex += `;${overlayFilter}`;
            }

            // Output options - GPU NVENC
            const outputOptions = [];

            if (useGPU) {
                // NVENC Encoding - ตัวเลือกที่ดีที่สุดสำหรับ RTX 4060
                outputOptions.push(
                    '-c:v h264_nvenc',          // ใช้ NVENC encoder
                    '-preset p5',                // p5 = เร็ว + คุณภาพดี (p1-p7, p7 = slow/best)
                    '-rc vbr',                   // Variable Bitrate
                    '-cq 19',                    // Constant Quality (18-24 แนะนำ)
                    '-b:v 8M',                   // Target bitrate
                    '-maxrate 10M',              // Max bitrate
                    '-bufsize 16M',              // Buffer size
                    '-spatial-aq 1',             // Adaptive Quantization (เพิ่มคุณภาพ)
                    '-temporal-aq 1',            // Temporal AQ
                    '-rc-lookahead 32',          // Lookahead frames (เพิ่มประสิทธิภาพ)
                    '-gpu 0',                    // GPU ID (0 = การ์ดจอหลัก)
                    '-pix_fmt yuv420p'           // Pixel format
                );
            } else {
                // CPU Fallback
                outputOptions.push(
                    '-c:v libx264',
                    '-preset medium',
                    '-crf 23',
                    '-pix_fmt yuv420p'
                );
            }

            // Audio encoding
            outputOptions.push(
                '-c:a aac',
                '-b:a 192k',
                '-ar 48000',                    // Sample rate
                '-shortest'
            );

            // Multi-threading
            outputOptions.push('-threads 0');

            // Apply filter complex
            if (overlayPath) {
                outputOptions.push('-filter_complex', filterComplex);
            } else {
                // ใช้ CPU filter ทั้งหมด (GPU จะใช้ตอน encode เท่านั้น)
                outputOptions.push('-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`);
            }

            command.outputOptions(outputOptions).output(outputPath);

            // Progress tracking
            command.on('progress', (progress) => {
                if (onProgress) {
                    onProgress({
                        percent: progress.percent || 0,
                        timemark: progress.timemark || '00:00:00',
                        currentFps: progress.currentFps || 0,
                        currentKbps: progress.currentKbps || 0
                    });
                }
            });

            command.on('end', () => {
                console.log('✓ Video created successfully:', path.basename(outputPath));
                this.currentProcess = null;
                resolve(outputPath);
            });

            command.on('error', (err, stdout, stderr) => {
                console.error('FFmpeg error:', err.message);

                // ตรวจสอบว่าเป็นปัญหาจาก NVENC หรือไม่
                if (stderr && stderr.includes('nvenc')) {
                    console.error('NVENC error detected. Please check:');
                    console.error('1. NVIDIA driver is up to date');
                    console.error('2. GPU supports NVENC (RTX 4060 should support)');
                    console.error('3. FFmpeg is built with NVENC support');
                }

                this.currentProcess = null;
                reject(new Error(`FFmpeg error: ${err.message}`));
            });

            command.on('start', (commandLine) => {
                console.log('FFmpeg command:', commandLine);
                console.log(`Encoding with: ${useGPU ? 'GPU (NVENC)' : 'CPU (libx264)'}`);
            });

            // Store current process for cancellation
            this.currentProcess = command;

            command.run();
        });
    }

    /**
     * ยกเลิกการ encode
     */
    cancel() {
        if (this.currentProcess) {
            console.log('Cancelling FFmpeg process...');
            this.currentProcess.kill('SIGKILL');
            this.currentProcess = null;
        }
    }

    /**
     * ดึงข้อมูล metadata ของวิดีโอ
     */
    async getMetadata(filePath) {
        return new Promise((resolve, reject) => {
            ffmpeg.ffprobe(filePath, (err, metadata) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(metadata);
                }
            });
        });
    }

    /**
     * ดึงความยาววิดีโอ
     */
    async getDuration(filePath) {
        const metadata = await this.getMetadata(filePath);
        return metadata.format.duration;
    }
}

module.exports = GPUVideoProcessor;
