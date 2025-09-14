#!/usr/bin/env node

/**
 * 构建脚本 - 准备扩展文件用于发布
 */

const fs = require('fs-extra');
const path = require('path');

const BUILD_DIR = 'dist';
const SRC_FILES = [
  'manifest.json',
  'src/',
  'icons/',
  'LICENSE',
  'README.md'
];

async function build() {
  console.log('🚀 开始构建 X 书签文件夹查看器...');
  
  try {
    // 清理输出目录
    console.log('🧹 清理输出目录...');
    await fs.remove(BUILD_DIR);
    await fs.ensureDir(BUILD_DIR);
    
    // 复制文件
    console.log('📁 复制源文件...');
    for (const file of SRC_FILES) {
      const srcPath = path.join(process.cwd(), file);
      const destPath = path.join(BUILD_DIR, file);
      
      if (await fs.pathExists(srcPath)) {
        await fs.copy(srcPath, destPath);
        console.log(`✅ 已复制: ${file}`);
      } else {
        console.log(`⚠️  文件不存在，跳过: ${file}`);
      }
    }
    
    // 处理 manifest.json
    console.log('⚙️ 处理 manifest.json...');
    const manifestPath = path.join(BUILD_DIR, 'manifest.json');
    const manifest = await fs.readJson(manifestPath);
    
    // 移除开发相关配置
    if (manifest.declarative_net_request) {
      delete manifest.declarative_net_request;
    }
    
    // 更新版本信息
    const packageJson = await fs.readJson('package.json');
    manifest.version = packageJson.version;
    
    await fs.writeJson(manifestPath, manifest, { spaces: 2 });
    
    // 验证构建结果
    console.log('🔍 验证构建结果...');
    const buildStats = await getBuildStats();
    
    console.log('\n📊 构建统计:');
    console.log(`总文件数: ${buildStats.totalFiles}`);
    console.log(`总大小: ${formatBytes(buildStats.totalSize)}`);
    
    console.log('\n✨ 构建完成！');
    console.log(`输出目录: ${path.resolve(BUILD_DIR)}`);
    
  } catch (error) {
    console.error('❌ 构建失败:', error.message);
    process.exit(1);
  }
}

async function getBuildStats() {
  const stats = { totalFiles: 0, totalSize: 0 };
  
  async function walkDir(dir) {
    const items = await fs.readdir(dir);
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = await fs.stat(fullPath);
      
      if (stat.isDirectory()) {
        await walkDir(fullPath);
      } else {
        stats.totalFiles++;
        stats.totalSize += stat.size;
      }
    }
  }
  
  await walkDir(BUILD_DIR);
  return stats;
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 运行构建
if (require.main === module) {
  build();
}

module.exports = { build };
