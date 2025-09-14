#!/usr/bin/env node

/**
 * 开发脚本 - 设置开发环境和监控文件变化
 */

const fs = require('fs-extra');
const path = require('path');
const { build } = require('./build');

const WATCH_DIRS = ['src', 'manifest.json'];
const DEBOUNCE_DELAY = 500;

let buildTimeout;

async function dev() {
  console.log('🚀 启动开发模式...');
  
  try {
    // 初始构建
    await build();
    
    console.log('\n👀 监控文件变化...');
    console.log('修改源文件将自动重新构建\n');
    
    // 监控文件变化
    const watchers = [];
    
    for (const watchPath of WATCH_DIRS) {
      if (await fs.pathExists(watchPath)) {
        const watcher = fs.watch(watchPath, { recursive: true }, (eventType, filename) => {
          if (filename) {
            console.log(`📝 检测到文件变化: ${filename}`);
            debouncedBuild();
          }
        });
        
        watchers.push(watcher);
        console.log(`👁️  监控: ${watchPath}`);
      }
    }
    
    // 优雅退出处理
    process.on('SIGINT', () => {
      console.log('\n🛑 停止开发模式...');
      watchers.forEach(watcher => watcher.close());
      process.exit(0);
    });
    
    console.log('\n✅ 开发模式已启动');
    console.log('按 Ctrl+C 退出\n');
    
  } catch (error) {
    console.error('❌ 启动开发模式失败:', error.message);
    process.exit(1);
  }
}

function debouncedBuild() {
  clearTimeout(buildTimeout);
  buildTimeout = setTimeout(async () => {
    try {
      console.log('🔄 重新构建...');
      await build();
      console.log('✅ 重新构建完成\n');
    } catch (error) {
      console.error('❌ 重新构建失败:', error.message);
    }
  }, DEBOUNCE_DELAY);
}

// 运行开发模式
if (require.main === module) {
  dev();
}

module.exports = { dev };
