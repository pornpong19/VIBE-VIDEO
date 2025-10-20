const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;

// Set FFmpeg paths
ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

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

ipcMain.handle('select-image-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [
            { name: 'Image Files', extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] }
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

// Create video
ipcMain.handle('create-video', async (event, { audioPath, imagePath, outputPath, aspectRatio }) => {
    return new Promise((resolve, reject) => {
        const [width, height] = aspectRatio.split('x').map(Number);

        const command = ffmpeg()
            .input(imagePath)
            .inputOptions(['-loop 1'])
            .input(audioPath)
            .outputOptions([
                '-c:v libx264',
                '-tune stillimage',
                '-c:a aac',
                '-b:a 192k',
                '-pix_fmt yuv420p',
                '-shortest',
                `-vf scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`
            ])
            .output(outputPath);

        // Progress tracking
        command.on('progress', (progress) => {
            mainWindow.webContents.send('video-progress', {
                percent: progress.percent || 0,
                timemark: progress.timemark
            });
        });

        command.on('end', () => {
            resolve('Video created successfully');
        });

        command.on('error', (err) => {
            reject(err);
        });

        command.run();
    });
});