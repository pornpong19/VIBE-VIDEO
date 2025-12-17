/**
 * ไฟล์ทดสอบระบบ GPU + RAMDisk
 * รันด้วย: node test-system.js
 */

const RAMDiskManager = require('./ramdisk-manager');
const GPUVideoProcessor = require('./gpu-processor');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;
const fs = require('fs');
const path = require('path');

console.log('='.repeat(60));
console.log('🔍 VIBE Video Creator - System Test');
console.log('='.repeat(60));

async function testRAMDisk() {
    console.log('\n📀 Testing RAMDisk...');

    const manager = new RAMDiskManager({
        ramDiskDrive: 'R:',
        ramDiskSize: '16GB',
        useRAMDisk: true
    });

    try {
        await manager.initialize();
        const status = manager.getStatus();

        console.log(`  ✓ RAMDisk: ${status.enabled ? 'Enabled' : 'Disabled'}`);
        console.log(`  ✓ Drive: ${status.drive}`);
        console.log(`  ✓ Temp folder: ${status.tempFolder}`);
        console.log(`  ✓ Available space: ${status.availableSpace} MB`);

        // Test write/read
        const testFile = path.join(__dirname, 'package.json');
        if (fs.existsSync(testFile)) {
            console.log(`\n  Testing file operations...`);
            const ramPath = await manager.copyToRAMDisk(testFile);
            console.log(`  ✓ Copy to RAMDisk: OK`);

            if (fs.existsSync(ramPath)) {
                fs.unlinkSync(ramPath);
                console.log(`  ✓ Delete from RAMDisk: OK`);
            }
        }

        return true;
    } catch (error) {
        console.error(`  ✗ RAMDisk Error: ${error.message}`);
        return false;
    }
}

async function testGPU() {
    console.log('\n🎮 Testing GPU (NVENC)...');

    const processor = new GPUVideoProcessor(ffmpegPath, ffprobePath);

    try {
        const supported = await processor.checkNVENCSupport();

        if (supported) {
            console.log('  ✓ NVENC: Supported');
            console.log('  ✓ Hardware acceleration: Available');
            console.log('  ✓ Encoder: h264_nvenc');
        } else {
            console.log('  ⚠ NVENC: Not supported');
            console.log('  ℹ Fallback: CPU encoding (libx264)');
        }

        return supported;
    } catch (error) {
        console.error(`  ✗ GPU Error: ${error.message}`);
        return false;
    }
}

async function testFFmpeg() {
    console.log('\n🎬 Testing FFmpeg...');

    const { execSync } = require('child_process');

    try {
        // Test FFmpeg version
        const version = execSync(`"${ffmpegPath}" -version`, { encoding: 'utf-8' });
        const versionLine = version.split('\n')[0];
        console.log(`  ✓ ${versionLine}`);

        // Test FFprobe
        const probeVersion = execSync(`"${ffprobePath}" -version`, { encoding: 'utf-8' });
        const probeVersionLine = probeVersion.split('\n')[0];
        console.log(`  ✓ ${probeVersionLine}`);

        // Check for NVENC encoders
        const encoders = execSync(`"${ffmpegPath}" -encoders`, { encoding: 'utf-8' });

        const nvencEncoders = [];
        if (encoders.includes('h264_nvenc')) nvencEncoders.push('h264_nvenc');
        if (encoders.includes('hevc_nvenc')) nvencEncoders.push('hevc_nvenc');

        if (nvencEncoders.length > 0) {
            console.log(`  ✓ NVENC encoders: ${nvencEncoders.join(', ')}`);
        } else {
            console.log('  ⚠ No NVENC encoders found');
        }

        return true;
    } catch (error) {
        console.error(`  ✗ FFmpeg Error: ${error.message}`);
        return false;
    }
}

async function testSystemResources() {
    console.log('\n💻 Testing System Resources...');

    const os = require('os');

    // CPU
    const cpus = os.cpus();
    console.log(`  ✓ CPU: ${cpus[0].model}`);
    console.log(`  ✓ Cores: ${cpus.length}`);

    // RAM
    const totalRAM = Math.round(os.totalmem() / 1024 / 1024 / 1024);
    const freeRAM = Math.round(os.freemem() / 1024 / 1024 / 1024);
    console.log(`  ✓ Total RAM: ${totalRAM} GB`);
    console.log(`  ✓ Free RAM: ${freeRAM} GB`);

    if (totalRAM < 16) {
        console.log(`  ⚠ Warning: Low RAM (recommended: 64 GB)`);
    }

    // Platform
    console.log(`  ✓ Platform: ${os.platform()}`);
    console.log(`  ✓ Architecture: ${os.arch()}`);

    return true;
}

async function checkConfig() {
    console.log('\n⚙️  Checking Configuration...');

    const configPath = path.join(__dirname, 'config.json');

    if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        console.log('  ✓ config.json found');
        console.log(`     - useRAMDisk: ${config.useRAMDisk}`);
        console.log(`     - useGPU: ${config.useGPU}`);
        console.log(`     - ramDiskDrive: ${config.ramDiskDrive}`);
        console.log(`     - ramDiskSize: ${config.ramDiskSize}`);
        return true;
    } else {
        console.log('  ⚠ config.json not found (using defaults)');
        return false;
    }
}

async function checkDirectories() {
    console.log('\n📁 Checking Directories...');

    const dirs = [
        path.join(__dirname, 'video done'),
        path.join(__dirname, 'logs')
    ];

    for (const dir of dirs) {
        if (fs.existsSync(dir)) {
            console.log(`  ✓ ${path.basename(dir)}/`);
        } else {
            console.log(`  ⚠ ${path.basename(dir)}/ (will be created on first run)`);
        }
    }

    return true;
}

async function main() {
    const results = {
        ramDisk: false,
        gpu: false,
        ffmpeg: false,
        system: false,
        config: false,
        directories: false
    };

    try {
        results.system = await testSystemResources();
        results.ffmpeg = await testFFmpeg();
        results.gpu = await testGPU();
        results.ramDisk = await testRAMDisk();
        results.config = await checkConfig();
        results.directories = await checkDirectories();

        console.log('\n' + '='.repeat(60));
        console.log('📊 Test Summary');
        console.log('='.repeat(60));

        console.log(`System Resources:    ${results.system ? '✓' : '✗'}`);
        console.log(`FFmpeg:              ${results.ffmpeg ? '✓' : '✗'}`);
        console.log(`GPU (NVENC):         ${results.gpu ? '✓' : '⚠ (CPU fallback)'}`);
        console.log(`RAMDisk:             ${results.ramDisk ? '✓' : '⚠ (SSD fallback)'}`);
        console.log(`Configuration:       ${results.config ? '✓' : '⚠ (using defaults)'}`);
        console.log(`Directories:         ${results.directories ? '✓' : '✗'}`);

        console.log('\n' + '='.repeat(60));

        const allGood = results.system && results.ffmpeg;

        if (allGood) {
            console.log('✅ System is ready!');

            if (results.gpu && results.ramDisk) {
                console.log('🚀 Full acceleration enabled (GPU + RAMDisk)');
                console.log('   Expected speed: 10-15x faster than CPU-only');
            } else if (results.gpu) {
                console.log('⚡ GPU acceleration enabled');
                console.log('   Expected speed: 8-10x faster than CPU-only');
            } else {
                console.log('⚠️  Using CPU-only mode');
                console.log('   Performance will be slower');
            }

            console.log('\n💡 Next steps:');
            console.log('   1. Run: npm start');
            console.log('   2. Add videos to queue');
            console.log('   3. Click "Process Queue"');
        } else {
            console.log('❌ System check failed!');
            console.log('\n🔧 Please fix the issues above before running the app.');
        }

        console.log('='.repeat(60));

    } catch (error) {
        console.error('\n❌ Test failed:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run tests
main().catch(console.error);
