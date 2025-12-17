const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');

/**
 * RAMDisk Manager - จัดการ RAMDisk สำหรับ Windows
 * รองรับ ImDisk Virtual Disk Driver (ฟรี)
 */
class RAMDiskManager {
    constructor(config = {}) {
        // ค่าเริ่มต้น
        this.ramDiskDrive = config.ramDiskDrive || 'R:';
        this.ramDiskSize = config.ramDiskSize || '16GB'; // ขนาด RAMDisk
        this.tempFolder = path.join(this.ramDiskDrive, 'temp');
        this.isInitialized = false;
        this.useRAMDisk = config.useRAMDisk !== false; // เปิดใช้งาน RAMDisk (default: true)
    }

    /**
     * ตรวจสอบว่า RAMDisk พร้อมใช้งานหรือไม่
     */
    checkRAMDiskAvailable() {
        try {
            // ตรวจสอบว่าไดรฟ์มีอยู่จริง
            if (fs.existsSync(this.ramDiskDrive)) {
                console.log(`✓ RAMDisk detected at ${this.ramDiskDrive}`);
                return true;
            }
            console.warn(`⚠ RAMDisk not found at ${this.ramDiskDrive}`);
            return false;
        } catch (error) {
            console.error('Error checking RAMDisk:', error.message);
            return false;
        }
    }

    /**
     * สร้าง RAMDisk ด้วย ImDisk (ถ้ามี)
     * หมายเหตุ: ต้องติดตั้ง ImDisk Toolkit ก่อน
     * ดาวน์โหลดได้ที่: https://sourceforge.net/projects/imdisk-toolkit/
     */
    async createRAMDisk() {
        if (!this.useRAMDisk) {
            console.log('RAMDisk disabled, skipping creation');
            return false;
        }

        try {
            // ตรวจสอบว่ามี ImDisk หรือไม่
            const imDiskPath = 'imdisk';

            // ลบ : ออกจาก drive letter
            const driveLetter = this.ramDiskDrive.replace(':', '');

            // คำสั่งสร้าง RAMDisk
            const command = `${imDiskPath} -a -s ${this.ramDiskSize} -m ${driveLetter}: -p "/fs:ntfs /q /y"`;

            console.log(`Creating RAMDisk: ${command}`);
            execSync(command, { stdio: 'inherit' });

            // รอให้ระบบ mount เสร็จ
            await this.sleep(2000);

            return this.checkRAMDiskAvailable();
        } catch (error) {
            console.warn('Cannot create RAMDisk automatically:', error.message);
            console.warn('Please create RAMDisk manually or disable RAMDisk in config');
            return false;
        }
    }

    /**
     * ลบ RAMDisk
     */
    async removeRAMDisk() {
        if (!this.useRAMDisk) return;

        try {
            const driveLetter = this.ramDiskDrive.replace(':', '');
            const command = `imdisk -D -m ${driveLetter}:`;

            console.log(`Removing RAMDisk: ${command}`);
            execSync(command, { stdio: 'inherit' });
            console.log('✓ RAMDisk removed');
        } catch (error) {
            console.warn('Cannot remove RAMDisk:', error.message);
        }
    }

    /**
     * เริ่มต้น RAMDisk
     */
    async initialize() {
        if (!this.useRAMDisk) {
            console.log('RAMDisk disabled - using SSD for temp files');
            this.tempFolder = path.join(__dirname, 'temp');
            this.isInitialized = true;
            return true;
        }

        // ตรวจสอบว่า RAMDisk มีอยู่แล้วหรือไม่
        if (!this.checkRAMDiskAvailable()) {
            console.log('RAMDisk not available, attempting to create...');
            const created = await this.createRAMDisk();

            if (!created) {
                console.warn('⚠ Falling back to SSD temp folder');
                this.useRAMDisk = false;
                this.tempFolder = path.join(__dirname, 'temp');
                this.isInitialized = true;
                return true;
            }
        }

        // สร้างโฟลเดอร์ temp
        if (!fs.existsSync(this.tempFolder)) {
            fs.mkdirSync(this.tempFolder, { recursive: true });
            console.log(`✓ Created temp folder: ${this.tempFolder}`);
        }

        this.isInitialized = true;
        console.log(`✓ RAMDisk initialized: ${this.ramDiskDrive}`);
        return true;
    }

    /**
     * คัดลอกไฟล์เข้า RAMDisk
     */
    async copyToRAMDisk(sourceFile) {
        if (!this.isInitialized) {
            throw new Error('RAMDisk not initialized. Call initialize() first.');
        }

        const fileName = path.basename(sourceFile);
        const targetPath = path.join(this.tempFolder, fileName);

        console.log(`Copying ${fileName} to ${this.useRAMDisk ? 'RAMDisk' : 'temp folder'}...`);

        const startTime = Date.now();

        // ใช้ fs.copyFileSync เพื่อความเร็ว
        fs.copyFileSync(sourceFile, targetPath);

        const elapsed = Date.now() - startTime;
        const fileSize = fs.statSync(sourceFile).size / 1024 / 1024; // MB

        console.log(`✓ Copied ${fileSize.toFixed(2)} MB in ${elapsed} ms (${(fileSize / (elapsed / 1000)).toFixed(2)} MB/s)`);

        return targetPath;
    }

    /**
     * ย้ายไฟล์จาก RAMDisk กลับ SSD
     */
    async moveFromRAMDisk(ramDiskFile, targetPath) {
        console.log(`Moving ${path.basename(ramDiskFile)} to SSD...`);

        const startTime = Date.now();

        // ตรวจสอบว่าไฟล์มีอยู่
        if (!fs.existsSync(ramDiskFile)) {
            throw new Error(`Output file not found: ${ramDiskFile}`);
        }

        // สร้างโฟลเดอร์ปลายทางถ้ายังไม่มี
        const targetDir = path.dirname(targetPath);
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        // คัดลอกไปยังปลายทาง
        fs.copyFileSync(ramDiskFile, targetPath);

        // ลบไฟล์ต้นฉบับ
        fs.unlinkSync(ramDiskFile);

        const elapsed = Date.now() - startTime;
        const fileSize = fs.statSync(targetPath).size / 1024 / 1024; // MB

        console.log(`✓ Moved ${fileSize.toFixed(2)} MB in ${elapsed} ms (${(fileSize / (elapsed / 1000)).toFixed(2)} MB/s)`);

        return targetPath;
    }

    /**
     * สร้าง path สำหรับ output file ใน RAMDisk
     */
    getTempOutputPath(originalFileName) {
        const fileName = path.basename(originalFileName);
        return path.join(this.tempFolder, fileName);
    }

    /**
     * ทำความสะอาดไฟล์ temp
     */
    async cleanup() {
        try {
            if (fs.existsSync(this.tempFolder)) {
                const files = fs.readdirSync(this.tempFolder);

                for (const file of files) {
                    const filePath = path.join(this.tempFolder, file);
                    try {
                        fs.unlinkSync(filePath);
                        console.log(`Deleted temp file: ${file}`);
                    } catch (error) {
                        console.warn(`Cannot delete ${file}:`, error.message);
                    }
                }

                console.log('✓ RAMDisk cleaned up');
            }
        } catch (error) {
            console.warn('Cleanup error:', error.message);
        }
    }

    /**
     * รับขนาดว่างใน RAMDisk (MB)
     */
    getAvailableSpace() {
        if (!this.useRAMDisk || !this.isInitialized) {
            return 0;
        }

        try {
            // ใช้ wmic เพื่อดูขนาดว่าง (Windows only)
            const driveLetter = this.ramDiskDrive.replace(':', '');
            const output = execSync(`wmic logicaldisk where "DeviceID='${driveLetter}:'" get FreeSpace`, { encoding: 'utf-8' });

            const lines = output.trim().split('\n');
            if (lines.length > 1) {
                const freeSpace = parseInt(lines[1].trim());
                return Math.floor(freeSpace / 1024 / 1024); // MB
            }
        } catch (error) {
            console.warn('Cannot get RAMDisk free space:', error.message);
        }

        return 0;
    }

    /**
     * Helper: sleep
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * ดูสถานะ RAMDisk
     */
    getStatus() {
        return {
            enabled: this.useRAMDisk,
            initialized: this.isInitialized,
            drive: this.ramDiskDrive,
            tempFolder: this.tempFolder,
            availableSpace: this.getAvailableSpace(),
            size: this.ramDiskSize
        };
    }
}

module.exports = RAMDiskManager;
