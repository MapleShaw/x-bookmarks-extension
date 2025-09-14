#!/usr/bin/env node

/**
 * 打包脚本 - 创建用于上传到 Chrome Web Store 的 ZIP 文件
 */

const fs = require('fs-extra');
const path = require('path');
const archiver = require('archiver');
const { build } = require('./build');

const BUILD_DIR = 'dist';
const OUTPUT_DIR = 'releases';

async function createZip() {
  console.log('📦 开始创建发布包...');
  
  try {
    // 确保先构建
    console.log('🔨 构建扩展...');
    await build();
    
    // 读取版本信息
    const packageJson = await fs.readJson('package.json');
    const version = packageJson.version;
    
    // 确保输出目录存在
    await fs.ensureDir(OUTPUT_DIR);
    
    // 创建 ZIP 文件名
    const zipName = `x-bookmark-folder-viewer-v${version}.zip`;
    const zipPath = path.join(OUTPUT_DIR, zipName);
    
    // 如果文件已存在，先删除
    if (await fs.pathExists(zipPath)) {
      await fs.remove(zipPath);
    }
    
    console.log(`📁 创建压缩包: ${zipName}`);
    
    // 创建压缩包
    await createArchive(BUILD_DIR, zipPath);
    
    // 获取文件信息
    const stats = await fs.stat(zipPath);
    const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
    
    console.log('\n✨ 打包完成！');
    console.log(`📄 文件: ${zipPath}`);
    console.log(`📏 大小: ${sizeInMB} MB`);
    
    // 验证 ZIP 内容
    console.log('\n📋 包含文件:');
    await listZipContents(zipPath);
    
    console.log('\n🚀 现在可以上传到 Chrome Web Store！');
    
  } catch (error) {
    console.error('❌ 打包失败:', error.message);
    process.exit(1);
  }
}

function createArchive(sourceDir, outputPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip', {
      zlib: { level: 9 } // 最高压缩级别
    });
    
    output.on('close', () => {
      resolve();
    });
    
    archive.on('error', (err) => {
      reject(err);
    });
    
    archive.pipe(output);
    
    // 添加整个构建目录
    archive.directory(sourceDir, false);
    
    archive.finalize();
  });
}

async function listZipContents(zipPath) {
  // 这里可以添加 ZIP 内容列表功能
  // 目前简单显示构建目录内容
  async function walkDir(dir, prefix = '') {
    const items = await fs.readdir(dir);
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const relativePath = path.join(prefix, item);
      const stat = await fs.stat(fullPath);
      
      if (stat.isDirectory()) {
        console.log(`📁 ${relativePath}/`);
        await walkDir(fullPath, relativePath);
      } else {
        const sizeKB = (stat.size / 1024).toFixed(1);
        console.log(`📄 ${relativePath} (${sizeKB} KB)`);
      }
    }
  }
  
  await walkDir(BUILD_DIR);
}

// 运行打包
if (require.main === module) {
  createZip();
}

module.exports = { createZip };
