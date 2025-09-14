/**
 * X 书签文件夹查看器 - 后台服务工作线程
 * 负责监听网络请求、数据处理和存储管理
 */

// 存储配置
const STORAGE_KEYS = {
  BOOKMARKS_DATA: 'bookmarks_data',
  FOLDERS_DATA: 'folders_data',
  LAST_SYNC: 'last_sync_time',
  SETTINGS: 'extension_settings'
};

// 默认设置
const DEFAULT_SETTINGS = {
  enabled: true,
  showUnCategorized: true,
  tagStyle: 'badge', // 'badge' | 'text' | 'minimal'
  syncInterval: 300000, // 5分钟
  debugMode: false
};

// GraphQL 端点和查询模式
const GRAPHQL_ENDPOINTS = {
  BOOKMARKS: '/i/api/graphql/',
  FOLDERS: '/i/api/graphql/'
};

// 初始化扩展
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('X 书签文件夹查看器已安装');
  
  // 初始化默认设置
  await initializeSettings();
  
  if (details.reason === 'install') {
    // 首次安装，显示欢迎页面
    chrome.tabs.create({ url: 'https://x.com/i/bookmarks' });
  }
});

/**
 * 初始化扩展设置
 */
async function initializeSettings() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    if (!result[STORAGE_KEYS.SETTINGS]) {
      await chrome.storage.local.set({
        [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS
      });
      console.log('默认设置已初始化');
    }
  } catch (error) {
    console.error('初始化设置失败:', error);
  }
}

/**
 * 监听来自内容脚本和弹出页面的消息
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('收到消息:', request.type);
  
  switch (request.type) {
    case 'GET_BOOKMARKS_DATA':
      getBookmarksData().then(sendResponse);
      return true; // 异步响应
      
    case 'GET_SETTINGS':
      getSettings().then(sendResponse);
      return true;
      
    case 'UPDATE_SETTINGS':
      updateSettings(request.settings).then(sendResponse);
      return true;
      
    case 'REFRESH_DATA':
      refreshBookmarksData().then(sendResponse);
      return true;
      
    case 'BOOKMARK_DATA_INTERCEPTED':
      handleInterceptedData(request.data).then(sendResponse);
      return true;
      
    default:
      sendResponse({ error: '未知的消息类型' });
  }
});

/**
 * 获取书签数据
 */
async function getBookmarksData() {
  try {
    const result = await chrome.storage.local.get([
      STORAGE_KEYS.BOOKMARKS_DATA,
      STORAGE_KEYS.FOLDERS_DATA,
      STORAGE_KEYS.LAST_SYNC
    ]);
    
    return {
      success: true,
      bookmarks: result[STORAGE_KEYS.BOOKMARKS_DATA] || {},
      folders: result[STORAGE_KEYS.FOLDERS_DATA] || {},
      lastSync: result[STORAGE_KEYS.LAST_SYNC] || 0
    };
  } catch (error) {
    console.error('获取书签数据失败:', error);
    return { success: false, error: error.message };
  }
}

/**
 * 获取扩展设置
 */
async function getSettings() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    return {
      success: true,
      settings: result[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS
    };
  } catch (error) {
    console.error('获取设置失败:', error);
    return { success: false, error: error.message };
  }
}

/**
 * 更新扩展设置
 */
async function updateSettings(newSettings) {
  try {
    const currentSettings = await getSettings();
    const mergedSettings = {
      ...currentSettings.settings,
      ...newSettings
    };
    
    await chrome.storage.local.set({
      [STORAGE_KEYS.SETTINGS]: mergedSettings
    });
    
    return { success: true, settings: mergedSettings };
  } catch (error) {
    console.error('更新设置失败:', error);
    return { success: false, error: error.message };
  }
}

/**
 * 刷新书签数据
 */
async function refreshBookmarksData() {
  try {
    // 清除缓存数据
    await chrome.storage.local.remove([
      STORAGE_KEYS.BOOKMARKS_DATA,
      STORAGE_KEYS.FOLDERS_DATA
    ]);
    
    // 通知内容脚本重新获取数据
    const tabs = await chrome.tabs.query({
      url: ['https://x.com/i/bookmarks*', 'https://twitter.com/i/bookmarks*']
    });
    
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'REFRESH_REQUIRED' });
    }
    
    return { success: true, message: '数据刷新请求已发送' };
  } catch (error) {
    console.error('刷新数据失败:', error);
    return { success: false, error: error.message };
  }
}

/**
 * 处理拦截到的数据
 */
async function handleInterceptedData(data) {
  try {
    console.log('🔍 处理拦截的数据:', data.type);
    console.log('📡 请求URL:', data.url);
    console.log('📦 响应数据结构:', Object.keys(data.response || {}));
    
    if (data.type === 'folders') {
      console.log('📁 处理文件夹数据...');
      await processFoldersData(data.response, data.url);
    } else if (data.type === 'bookmarks') {
      console.log('📚 处理书签数据...');
      await processBookmarksData(data.response, data.url);
    } else if (data.type === 'folder_timeline') {
      console.log('🎯 处理文件夹时间线数据...');
      await processFolderTimelineData(data.response, data.url);
    }
    
    // 更新同步时间
    await chrome.storage.local.set({
      [STORAGE_KEYS.LAST_SYNC]: Date.now()
    });
    
    return { success: true };
  } catch (error) {
    console.error('❌ 处理拦截数据失败:', error);
    return { success: false, error: error.message };
  }
}

/**
 * 处理书签数据
 */
async function processBookmarksData(response) {
  try {
    console.log('📚 开始处理书签数据...');
    
    const bookmarksData = {};
    
    // 根据截图数据结构，书签在这个路径
    if (response.data && 
        response.data.bookmark_timeline_v2 && 
        response.data.bookmark_timeline_v2.timeline &&
        response.data.bookmark_timeline_v2.timeline.instructions) {
      
      const instructions = response.data.bookmark_timeline_v2.timeline.instructions;
      console.log(`📋 找到 ${instructions.length} 个instruction`);
      
      instructions.forEach((instruction, instrIndex) => {
        if (instruction.entries && Array.isArray(instruction.entries)) {
          console.log(`📂 instruction[${instrIndex}] 包含 ${instruction.entries.length} 个entries`);
          
          instruction.entries.forEach((entry, entryIndex) => {
            try {
              // 提取推文ID
              let tweetId = null;
              if (entry.entryId && entry.entryId.includes('tweet-')) {
                tweetId = entry.entryId.replace('tweet-', '');
              }
              
              if (tweetId) {
                console.log(`📌 发现书签推文: ${tweetId}`);
                
                // 深度分析entry.content寻找文件夹信息
                const folderInfo = analyzeEntryForFolders(entry, entryIndex);
                
                bookmarksData[tweetId] = {
                  folders: folderInfo.folders,
                  metadata: folderInfo.metadata,
                  timestamp: Date.now(),
                  entryId: entry.entryId,
                  sortIndex: entry.sortIndex
                };
                
                console.log(`📚 书签 ${tweetId} → 文件夹: [${folderInfo.folders.join(', ')}]`);
                
                // 如果找到了文件夹信息，详细输出
                if (folderInfo.folders.length > 0 && folderInfo.folders[0] !== '未分类') {
                  console.log(`🎯 找到映射关系! 推文${tweetId} 属于文件夹: ${folderInfo.folders.join(', ')}`);
                  console.log('📖 详细信息:', JSON.stringify(folderInfo.metadata, null, 2));
                }
              }
            } catch (error) {
              console.error(`❌ 处理entry[${entryIndex}]失败:`, error);
            }
          });
        }
      });
    }
    
    // 保存处理后的数据
    await chrome.storage.local.set({
      [STORAGE_KEYS.BOOKMARKS_DATA]: bookmarksData
    });
    
    console.log(`✅ 成功处理了 ${Object.keys(bookmarksData).length} 条书签数据`);
    
    // 统计文件夹分布
    const folderStats = {};
    Object.values(bookmarksData).forEach(bookmark => {
      bookmark.folders.forEach(folder => {
        folderStats[folder] = (folderStats[folder] || 0) + 1;
      });
    });
    console.log('📊 文件夹分布统计:', folderStats);
    
  } catch (error) {
    console.error('❌ 处理书签数据失败:', error);
    throw error;
  }
}

/**
 * 深度分析entry内容寻找文件夹信息
 */
function analyzeEntryForFolders(entry, entryIndex) {
  try {
    const folders = [];
    let metadata = {};
    
    // 递归搜索所有可能包含文件夹信息的字段
    function searchForFolderInfo(obj, path = '') {
      if (!obj || typeof obj !== 'object') return;
      
      for (const [key, value] of Object.entries(obj)) {
        const keyLower = key.toLowerCase();
        
        // 查找可能的文件夹相关字段
        if (keyLower.includes('folder') || 
            keyLower.includes('collection') || 
            keyLower.includes('category') ||
            keyLower.includes('bookmark')) {
          
          console.log(`🔍 在 entry[${entryIndex}].${path}.${key} 发现可能的文件夹信息:`, value);
          
          if (typeof value === 'string' && value.length > 0) {
            folders.push(value);
          } else if (Array.isArray(value)) {
            value.forEach(item => {
              if (typeof item === 'string') folders.push(item);
              else if (item && item.name) folders.push(item.name);
              else if (item && item.id) folders.push(item.id);
            });
          } else if (value && typeof value === 'object') {
            if (value.name) folders.push(value.name);
            if (value.id) folders.push(value.id);
            metadata[key] = value;
          }
        }
        
        // 递归搜索
        if (typeof value === 'object' && value !== null) {
          searchForFolderInfo(value, path ? `${path}.${key}` : key);
        }
      }
    }
    
    // 开始搜索
    searchForFolderInfo(entry.content, 'content');
    
    // 如果没找到文件夹信息，返回未分类
    if (folders.length === 0) {
      folders.push('未分类');
    }
    
    return {
      folders: [...new Set(folders)], // 去重
      metadata
    };
  } catch (error) {
    console.error('❌ 分析entry文件夹信息失败:', error);
    return {
      folders: ['未分类'],
      metadata: {}
    };
  }
}

/**
 * 处理文件夹时间线数据（简化版：直接建立文件夹→推文列表的映射）
 */
async function processFolderTimelineData(response, url) {
  try {
    console.log('🎯 开始处理文件夹时间线数据...');
    
    // 从URL中提取文件夹信息
    const folderIdMatch = url.match(/folder_id=([^&]+)/);
    const folderNameMatch = url.match(/folder_name=([^&]+)/);
    
    if (!folderIdMatch) {
      console.error('❌ 无法从URL中提取文件夹ID');
      return;
    }
    
    const folderId = folderIdMatch[1];
    const folderName = folderNameMatch ? decodeURIComponent(folderNameMatch[1]) : `文件夹${folderId}`;
    
    console.log(`📂 处理文件夹 "${folderName}" (${folderId}) 的书签...`);
    
    // 获取现有的文件夹书签映射数据
    const existingData = await chrome.storage.local.get('FOLDER_BOOKMARKS_MAP');
    const folderBookmarksMap = existingData['FOLDER_BOOKMARKS_MAP'] || {};
    
    // 初始化该文件夹的书签列表
    const tweetIds = [];
    
    // 解析时间线数据，提取所有推文ID
    if (response.data && 
        response.data.bookmark_timeline_v2 && 
        response.data.bookmark_timeline_v2.timeline &&
        response.data.bookmark_timeline_v2.timeline.instructions) {
      
      const instructions = response.data.bookmark_timeline_v2.timeline.instructions;
      
      instructions.forEach((instruction) => {
        if (instruction.entries && Array.isArray(instruction.entries)) {
          
          instruction.entries.forEach((entry) => {
            try {
              // 提取推文ID
              if (entry.entryId && entry.entryId.includes('tweet-')) {
                const tweetId = entry.entryId.replace('tweet-', '');
                tweetIds.push(tweetId);
                console.log(`📌 文件夹 "${folderName}" 包含推文: ${tweetId}`);
              }
            } catch (error) {
              console.error(`❌ 处理entry失败:`, error);
            }
          });
        }
      });
    }
    
    // 保存文件夹→推文列表的映射
    folderBookmarksMap[folderName] = tweetIds;
    
    await chrome.storage.local.set({
      'FOLDER_BOOKMARKS_MAP': folderBookmarksMap
    });
    
    console.log(`✅ 文件夹 "${folderName}" 包含 ${tweetIds.length} 个书签`);
    console.log(`📋 推文ID列表:`, tweetIds.slice(0, 5), tweetIds.length > 5 ? '...' : '');
    
    // 显示当前所有文件夹的书签统计
    console.log('📊 当前文件夹书签统计:', Object.keys(folderBookmarksMap).map(folder => ({
      folder,
      count: folderBookmarksMap[folder].length
    })));
    
  } catch (error) {
    console.error('❌ 处理文件夹时间线数据失败:', error);
    throw error;
  }
}

/**
 * 处理文件夹数据
 */
async function processFoldersData(response, url) {
  try {
    console.log('📁 开始处理文件夹数据...');
    console.log('📋 完整响应结构:', JSON.stringify(response, null, 2));
    
    const foldersData = {};
    
    // 解析 BookmarkFoldersSlice 响应
    if (response.data) {
      console.log('📊 response.data 结构:', Object.keys(response.data));
      
      // 直接从正确路径提取文件夹数据
      let foundFolders = [];
      
      // 根据截图数据结构，文件夹在这个路径
      if (response.data && 
          response.data.viewer && 
          response.data.viewer.user_results && 
          response.data.viewer.user_results.result && 
          response.data.viewer.user_results.result.bookmark_collections_slice &&
          response.data.viewer.user_results.result.bookmark_collections_slice.items) {
        
        foundFolders = response.data.viewer.user_results.result.bookmark_collections_slice.items;
        console.log(`✅ 在 bookmark_collections_slice.items 找到文件夹数组:`, foundFolders.length, '个文件夹');
      }
      
      if (foundFolders.length > 0) {
        foundFolders.forEach(folder => {
          if (folder.id && (folder.name || folder.title)) {
            const folderName = folder.name || folder.title;
            foldersData[folder.id] = {
              id: folder.id,
              name: folderName,
              created_at: folder.created_at,
              ...folder
            };
            console.log(`📂 文件夹: ${folderName} (ID: ${folder.id})`);
          } else {
            console.log('⚠️ 跳过无效文件夹对象:', folder);
          }
        });
      } else {
        console.log('❌ 未找到文件夹数据，尝试手动检查所有可能的路径...');
        
        // 手动检查已知的可能路径
        const knownPaths = [
          'data.viewer.bookmark_folders',
          'data.user.bookmark_folders',
          'data.bookmark_folders',
          'data.folders'
        ];
        
        for (const pathStr of knownPaths) {
          const pathParts = pathStr.split('.');
          let current = response;
          
          for (const part of pathParts) {
            current = current?.[part];
            if (!current) break;
          }
          
          if (current && Array.isArray(current)) {
            console.log(`🔍 在路径 ${pathStr} 找到数组:`, current);
            current.forEach(item => {
              console.log('🔍 数组项:', typeof item, Object.keys(item || {}));
            });
          }
        }
      }
    }
    
    // 保存数据
    await chrome.storage.local.set({
      [STORAGE_KEYS.FOLDERS_DATA]: foldersData
    });
    
    console.log(`✅ 成功处理了 ${Object.keys(foldersData).length} 个文件夹`);
    console.log('📁 最终文件夹数据:', foldersData);
    
    // 立即验证存储
    const verification = await chrome.storage.local.get(STORAGE_KEYS.FOLDERS_DATA);
    console.log('🔍 存储验证:', verification[STORAGE_KEYS.FOLDERS_DATA]);
    
  } catch (error) {
    console.error('❌ 处理文件夹数据失败:', error);
    throw error;
  }
}

/**
 * 从书签对象中提取文件夹信息
 */
function extractFolderInfoFromBookmark(bookmarkObj, parentObj) {
  try {
    const folderIds = [];
    let metadata = {};
    
    // 在书签对象或其父对象中查找文件夹相关信息
    function findFolderReferences(obj, objName = '') {
      if (!obj || typeof obj !== 'object') return;
      
      for (const [key, value] of Object.entries(obj)) {
        const keyLower = key.toLowerCase();
        
        // 查找文件夹ID相关字段
        if (keyLower.includes('folder') && (keyLower.includes('id') || keyLower.includes('ids'))) {
          if (Array.isArray(value)) {
            folderIds.push(...value.filter(id => id && typeof id === 'string'));
            console.log(`📁 在 ${objName}.${key} 找到文件夹ID数组:`, value);
          } else if (value && typeof value === 'string') {
            folderIds.push(value);
            console.log(`📁 在 ${objName}.${key} 找到文件夹ID:`, value);
          }
        }
        
        // 查找书签元数据
        if (keyLower.includes('bookmark') && typeof value === 'object') {
          metadata = { ...metadata, ...value };
          console.log(`📋 在 ${objName}.${key} 找到书签元数据:`, value);
        }
        
        // 递归搜索嵌套对象
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          findFolderReferences(value, `${objName}.${key}`);
        }
      }
    }
    
    // 搜索书签对象本身
    findFolderReferences(bookmarkObj, 'bookmark');
    
    // 搜索父对象
    if (parentObj && parentObj !== bookmarkObj) {
      findFolderReferences(parentObj, 'parent');
    }
    
    return {
      folders: [...new Set(folderIds)], // 去重
      metadata
    };
  } catch (error) {
    console.error('❌ 提取书签文件夹信息失败:', error);
    return {
      folders: [],
      metadata: {}
    };
  }
}

/**
 * 从响应条目中提取书签信息（保留兼容性）
 */
function extractBookmarkInfo(entry) {
  try {
    // 这个函数保留用于向后兼容
    return extractFolderInfoFromBookmark(entry, null);
  } catch (error) {
    console.error('提取书签信息失败:', error);
    return {
      folders: [],
      metadata: {}
    };
  }
}

/**
 * 定期清理过期数据
 */
setInterval(async () => {
  try {
    const settings = await getSettings();
    if (settings.success && settings.settings.enabled) {
      // 清理超过24小时的数据
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const result = await chrome.storage.local.get(STORAGE_KEYS.LAST_SYNC);
      
      if (result[STORAGE_KEYS.LAST_SYNC] < oneDayAgo) {
        console.log('清理过期数据');
        await chrome.storage.local.remove([
          STORAGE_KEYS.BOOKMARKS_DATA,
          STORAGE_KEYS.FOLDERS_DATA
        ]);
      }
    }
  } catch (error) {
    console.error('清理数据失败:', error);
  }
}, 60 * 60 * 1000); // 每小时检查一次

console.log('X 书签文件夹查看器 - 后台服务已启动');
