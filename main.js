const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;
const QueueProcessor = require('./queue-processor');

// Set FFmpeg paths
ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

// Initialize Queue Processor
let queueProcessor = null;

function initQueueProcessor() {
    if (queueProcessor) return queueProcessor;

    // Load config
    const configPath = path.join(__dirname, 'config.json');
    let config = {
        useRAMDisk: true,        // เปิดใช้ RAMDisk
        useGPU: true,            // เปิดใช้ GPU NVENC
        ramDiskDrive: 'R:',      // ไดรฟ์ RAMDisk
        ramDiskSize: '16GB',     // ขนาด RAMDisk
        outputDir: path.join(__dirname, 'video done'),
        logDir: path.join(__dirname, 'logs'),
        ffmpegPath: ffmpegPath,
        ffprobePath: ffprobePath
    };

    // โหลด config จากไฟล์ (ถ้ามี)
    if (fs.existsSync(configPath)) {
        try {
            const userConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
            config = { ...config, ...userConfig };
            console.log('✓ Loaded config from config.json');
        } catch (error) {
            console.warn('Cannot load config.json, using defaults');
        }
    }

    queueProcessor = new QueueProcessor(config);

    // Setup callbacks
    queueProcessor.onProgress = (data) => {
        if (mainWindow) {
            mainWindow.webContents.send('video-progress', {
                percent: data.progress.percent || 0,
                timemark: data.progress.timemark || '00:00:00',
                currentFps: data.progress.currentFps || 0,
                itemIndex: data.itemIndex,
                totalItems: data.totalItems,
                audioDuration: data.audioDuration || 0  // ส่ง duration ไปด้วย
            });
        }
    };

    queueProcessor.onItemComplete = (item) => {
        console.log(`Item completed: ${path.basename(item.outputPath)}`);
        // ส่ง event ไปยัง renderer เพื่ออัพเดต batch item status
        if (mainWindow) {
            mainWindow.webContents.send('item-complete', {
                audioPath: item.audioPath,
                status: 'completed'
            });
        }
    };

    queueProcessor.onItemError = (item, error) => {
        console.error(`Item failed: ${path.basename(item.audioPath)}`, error.message);
        // ส่ง event ไปยัง renderer เพื่ออัพเดต batch item status
        if (mainWindow) {
            mainWindow.webContents.send('item-complete', {
                audioPath: item.audioPath,
                status: 'error',
                error: error.message
            });
        }
    };

    queueProcessor.onQueueComplete = (stats) => {
        console.log('Queue processing completed!');
        if (mainWindow) {
            mainWindow.webContents.send('queue-complete', stats);
        }
    };

    return queueProcessor;
}

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true
        },
        icon: path.join(__dirname, 'assets/icon.png'),
        titleBarStyle: 'default',
        show: false
    });

    mainWindow.loadFile('index.html');

    // Show window when ready to prevent visual flash
    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    // Open DevTools in development
    if (process.argv.includes('--dev')) {
        mainWindow.webContents.openDevTools();
    }
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// IPC handlers for file dialogs
ipcMain.handle('select-audio-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [
            { name: 'Audio Files', extensions: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a'] }
        ]
    });
    return result.filePaths[0];
});

ipcMain.handle('select-multiple-audio-files', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile', 'multiSelections'],
        filters: [
            { name: 'Audio Files', extensions: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a'] }
        ]
    });
    return result.filePaths;
});

ipcMain.handle('select-image-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [
            { name: 'Image Files', extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] }
        ]
    });
    return result.filePaths[0];
});

ipcMain.handle('select-overlay-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [
            { name: 'Video Files', extensions: ['mp4', 'mov', 'avi', 'webm', 'mkv'] }
        ]
    });
    return result.filePaths[0];
});

// Create output directory if it doesn't exist
function ensureVideoDoneDirectory() {
    const videoDoneDir = path.join(__dirname, 'video done');
    if (!fs.existsSync(videoDoneDir)) {
        fs.mkdirSync(videoDoneDir, { recursive: true });
    }
    return videoDoneDir;
}

// Generate output path based on audio filename
ipcMain.handle('generate-output-path', async (event, audioPath) => {
    const videoDoneDir = ensureVideoDoneDirectory();
    const audioFileName = path.basename(audioPath, path.extname(audioPath));
    const outputPath = path.join(videoDoneDir, `${audioFileName}.mp4`);
    return outputPath;
});

// Get audio duration
ipcMain.handle('get-audio-duration', async (event, audioPath) => {
    return new Promise((resolve, reject) => {
        ffmpeg.ffprobe(audioPath, (err, metadata) => {
            if (err) {
                reject(err);
            } else {
                resolve(metadata.format.duration);
            }
        });
    });
});

// Process entire batch queue with GPU + RAMDisk
ipcMain.handle('process-batch-queue', async (event, batchItems) => {
    try {
        const processor = initQueueProcessor();

        // Initialize if not already
        if (!processor.initialized) {
            await processor.initialize();
        }

        // Clear existing queue
        if (processor.queue.length > 0) {
            processor.clearQueue();
        }

        // Add all items to queue
        for (const item of batchItems) {
            processor.addToQueue(item);
        }

        // Start processing
        const stats = await processor.processQueue();

        return {
            success: true,
            stats: stats
        };

    } catch (error) {
        console.error('Batch queue error:', error);
        return {
            success: false,
            error: error.message
        };
    }
});

// Get queue processor status
ipcMain.handle('get-queue-status', async () => {
    if (!queueProcessor) {
        return { initialized: false };
    }
    return queueProcessor.getStatus();
});

// Cancel queue processing
ipcMain.handle('cancel-queue', async () => {
    if (queueProcessor) {
        queueProcessor.cancel();
    }
});

// Create video (ใช้ระบบเดิมสำหรับ single video - เพื่อ backward compatibility)
ipcMain.handle('create-video', async (event, { audioPath, imagePath, outputPath, aspectRatio, overlayPath, overlayX, overlayY, overlayScale, enableChromaKey, chromaColor, chromaSimilarity }) => {
    return new Promise((resolve, reject) => {
        console.log('Creating video with params:', {
            audioPath,
            imagePath,
            outputPath,
            aspectRatio,
            overlayPath,
            overlayX,
            overlayY,
            overlayScale,
            enableChromaKey,
            chromaColor,
            chromaSimilarity
        });

        // Validate inputs
        if (!audioPath || !imagePath || !outputPath) {
            return reject(new Error('Missing required file paths'));
        }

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

        const command = ffmpeg()
            .input(imagePath)
            .inputOptions(['-loop 1'])
            .input(audioPath);

        // Add overlay input if provided
        if (overlayPath) {
            command.input(overlayPath).inputOptions(['-stream_loop -1']);
        }

        // Build filter complex for overlay
        let filterComplex = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black[base]`;

        if (overlayPath) {
            // Calculate overlay scale and position
            const scale = overlayScale / 100;
            const overlayWidth = Math.floor(width * scale);
            const overlayHeight = Math.floor(height * scale);

            // Position calculation using X Y percentage
            const xPercent = overlayX / 100;
            const yPercent = overlayY / 100;

            const xPos = Math.floor((width - overlayWidth) * xPercent);
            const yPos = Math.floor((height - overlayHeight) * yPercent);

            // Build overlay filter with optional chroma key
            let overlayFilter = `[2:v]scale=${overlayWidth}:${overlayHeight}`;

            if (enableChromaKey) {
                // Chroma key color mapping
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

        const outputOptions = [
            '-c:v libx264',
            '-preset ultrafast',
            '-tune stillimage',
            '-crf 23',
            '-c:a aac',
            '-b:a 192k',
            '-pix_fmt yuv420p',
            '-threads 0',
            '-shortest'
        ];

        if (overlayPath) {
            outputOptions.push(`-filter_complex`, filterComplex);
        } else {
            outputOptions.push(`-vf`, `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`);
        }

        command.outputOptions(outputOptions).output(outputPath);

        // Progress tracking
        command.on('progress', (progress) => {
            console.log('FFmpeg progress:', progress);
            const percent = progress.percent || 0;
            mainWindow.webContents.send('video-progress', {
                percent: percent,
                timemark: progress.timemark || '00:00:00'
            });
        });

        command.on('end', () => {
            console.log('Video created successfully:', outputPath);
            resolve('Video created successfully');
        });

        command.on('error', (err, stdout, stderr) => {
            console.error('FFmpeg error:', err.message);
            console.error('FFmpeg stderr:', stderr);
            reject(new Error(`FFmpeg error: ${err.message}`));
        });

        command.on('start', (commandLine) => {
            console.log('FFmpeg command:', commandLine);
        });

        command.run();
    });
});