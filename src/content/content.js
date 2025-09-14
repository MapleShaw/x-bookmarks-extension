/**
 * X 书签文件夹查看器 - 内容脚本
 * 核心功能：拦截API数据，解析文件夹信息，为推文添加标签
 */

console.log('🚀 X 书签文件夹查看器内容脚本启动');

// 全局状态
let settings = {
  enabled: true,
  showUnCategorized: true,
  tagStyle: 'badge'
};

let foldersData = {}; // 文件夹数据: {id: {name, ...}}
let bookmarksData = {}; // 书签数据: {tweetId: {folders: [id1, id2], ...}}

// 样式类名
const TAG_CLASSES = {
  BADGE: 'xbf-folder-badge',
  TEXT: 'xbf-folder-text', 
  MINIMAL: 'xbf-folder-minimal',
  UNCATEGORIZED: 'xbf-uncategorized'
};

// =================== 主要功能 ===================

/**
 * 初始化扩展
 */
async function initialize() {
  try {
    console.log('🔧 初始化扩展...');
    
    // 检查是否在书签页面
    if (!isBookmarksPage()) {
      console.log('❌ 不在书签页面，跳过初始化');
      return;
    }
    
    // 注入样式
    injectStyles();
    
    // 加载设置和数据
    await loadSettingsAndData();
    
    // 设置网络拦截
    setupNetworkInterception();
    
    // 添加测试按钮
    injectTestButton();
    
    // 开始监听页面变化
    startObservingPageChanges();
    
    console.log('✅ 扩展初始化完成');
  } catch (error) {
    console.error('❌ 扩展初始化失败:', error);
  }
}

/**
 * 检查是否在书签页面
 */
function isBookmarksPage() {
  return window.location.pathname.includes('/i/bookmarks') || 
         window.location.pathname.includes('/bookmarks');
}

/**
 * 加载设置和数据
 */
async function loadSettingsAndData() {
  try {
    // 获取设置
    const settingsResponse = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    if (settingsResponse.success) {
      settings = settingsResponse.settings;
    }
    
    // 获取书签数据
    const dataResponse = await chrome.runtime.sendMessage({ type: 'GET_BOOKMARKS_DATA' });
    if (dataResponse.success) {
      bookmarksData = dataResponse.bookmarks || {};
      foldersData = dataResponse.folders || {};
    }
    
    // 获取文件夹书签映射数据
    const folderMapResult = await chrome.storage.local.get('FOLDER_BOOKMARKS_MAP');
    window.folderBookmarksMap = folderMapResult['FOLDER_BOOKMARKS_MAP'] || {};
    
    console.log('📊 数据加载完成:', { 
      bookmarksCount: Object.keys(bookmarksData).length,
      foldersCount: Object.keys(foldersData).length,
      folderMapCount: Object.keys(window.folderBookmarksMap).length
    });
    console.log('📂 文件夹书签映射:', window.folderBookmarksMap);
  } catch (error) {
    console.error('❌ 加载设置和数据失败:', error);
  }
}

// =================== 网络拦截 ===================

/**
 * 设置网络拦截
 */
function setupNetworkInterception() {
  console.log('🕸️ 设置网络拦截...');
  
  // 拦截Fetch请求
  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const response = await originalFetch.apply(this, args);
    
    try {
      const url = args[0];
      if (isBookmarkRequest(url)) {
        const clonedResponse = response.clone();
        processGraphQLResponse(url, clonedResponse);
      }
    } catch (error) {
      console.error('❌ Fetch拦截处理失败:', error);
    }
    
    return response;
  };
  
  // 拦截XMLHttpRequest
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSend = XMLHttpRequest.prototype.send;
  
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    this._url = url;
    this._method = method;
    return originalXHROpen.call(this, method, url, ...args);
  };
  
  XMLHttpRequest.prototype.send = function(data) {
    const xhr = this;
    
    xhr.addEventListener('readystatechange', function() {
      if (xhr.readyState === 4 && xhr.status === 200) {
        try {
          if (isBookmarkRequest(xhr._url)) {
            const responseData = JSON.parse(xhr.responseText);
            processGraphQLResponseData(xhr._url, responseData);
          }
        } catch (error) {
          console.error('❌ XHR响应处理失败:', error);
        }
      }
    });
    
    return originalXHRSend.call(this, data);
  };
}

/**
 * 判断是否是书签相关请求
 */
function isBookmarkRequest(url) {
  if (!url || typeof url !== 'string') return false;
  
  // 文件夹接口
  if (url.includes('BookmarkFoldersSlice')) {
    return { type: 'folders', url };
  }
  
  // 书签接口
  if (url.includes('/Bookmarks?') && url.includes('graphql')) {
    return { type: 'bookmarks', url };
  }
  
  // 文件夹时间线接口（特定文件夹下的书签）
  if (url.includes('BookmarkFolderTimeline')) {
    return { type: 'folder_timeline', url };
  }
  
  return false;
}

/**
 * 处理GraphQL响应
 */
async function processGraphQLResponse(url, clonedResponse) {
  try {
    const responseData = await clonedResponse.json();
    processGraphQLResponseData(url, responseData);
  } catch (error) {
    console.error('❌ 处理GraphQL响应失败:', error);
  }
}

/**
 * 处理GraphQL响应数据
 */
async function processGraphQLResponseData(url, responseData) {
  try {
    const requestInfo = isBookmarkRequest(url);
    if (!requestInfo) return;
    
    console.log(`✅ 拦截到${requestInfo.type === 'folders' ? '文件夹' : '书签'}数据`);
    
    // 发送到后台处理
    const result = await chrome.runtime.sendMessage({
      type: 'BOOKMARK_DATA_INTERCEPTED',
      data: {
        type: requestInfo.type,
        url: url,
        response: responseData
      }
    });
    
    if (result && result.success) {
      console.log('✅ 后台处理成功，刷新本地数据');
      
      // 重新加载数据
      await loadSettingsAndData();
      
      // 重新处理页面标签
      processAllBookmarks();
    }
  } catch (error) {
    console.error('❌ 处理GraphQL响应数据失败:', error);
  }
}

// =================== 页面处理 ===================

/**
 * 开始监听页面变化
 */
function startObservingPageChanges() {
  const observer = new MutationObserver((mutations) => {
    let shouldProcess = false;
    
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.matches('article[data-testid="tweet"]') || 
              node.querySelector('article[data-testid="tweet"]')) {
            shouldProcess = true;
          }
        }
      });
    });
    
    if (shouldProcess) {
      setTimeout(processAllBookmarks, 500); // 延迟处理，避免频繁执行
    }
  });
  
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  
  console.log('👀 开始监听页面变化');
}

/**
 * 处理页面上的所有书签
 */
function processAllBookmarks() {
  try {
    // 检查扩展是否启用
    if (!settings.enabled) {
      console.log('⏸️ 扩展已禁用，跳过标签处理');
      return;
    }
    
    // 只在书签页面执行标签插入
    if (!window.location.pathname.includes('/bookmarks')) {
      console.log('⏸️ 不在书签页面，跳过标签处理');
      return;
    }
    
    console.log('🔄 处理页面书签...');
    
    const bookmarkItems = document.querySelectorAll('article[data-testid="tweet"]');
    let processedCount = 0;
    
    bookmarkItems.forEach((item, index) => {
      try {
        // 检查是否已有标签容器（更严格的检查）
        if (item.querySelector('.xbf-tags-container')) {
          return; // 已有标签，跳过
        }
        
        const tweetId = extractTweetId(item);
        if (tweetId) {
          const folderNames = getBookmarkFolderNames(tweetId);
          if (folderNames && folderNames.length > 0) {
            addFolderTags(item, folderNames);
            processedCount++;
          }
        }
      } catch (error) {
        console.error(`❌ 处理书签 ${index + 1} 失败:`, error);
      }
    });
    
    console.log(`✅ 处理了 ${processedCount} 个书签`);
  } catch (error) {
    console.error('❌ 处理页面书签失败:', error);
  }
}

/**
 * 从书签项目提取推文ID
 */
function extractTweetId(bookmarkItem) {
  try {
    // 从链接href中提取
    const tweetLinks = bookmarkItem.querySelectorAll('a[href*="/status/"]');
    for (const link of tweetLinks) {
      const match = link.href.match(/\/status\/(\d+)/);
      if (match) return match[1];
    }
    return null;
  } catch (error) {
    console.error('❌ 提取推文ID失败:', error);
    return null;
  }
}

/**
 * 获取书签的文件夹名称（简化版：直接在文件夹映射中查找）
 */
function getBookmarkFolderNames(tweetId) {
  try {
    // 使用新的文件夹书签映射数据
    const folderBookmarksMap = window.folderBookmarksMap || {};
    
    const folderNames = [];
    
    // 遍历所有文件夹，查找包含此推文的文件夹
    for (const [folderName, tweetIds] of Object.entries(folderBookmarksMap)) {
      if (tweetIds && tweetIds.includes(tweetId)) {
        folderNames.push(folderName);
        console.log(`🎯 推文 ${tweetId} 属于文件夹: ${folderName}`);
      }
    }
    
    // 如果没找到，根据设置决定是否显示未分类
    if (folderNames.length === 0 && settings.showUnCategorized) {
      folderNames.push('未分类');
    }
    
    return folderNames;
  } catch (error) {
    console.error('❌ 获取文件夹名称失败:', error);
    return settings.showUnCategorized ? ['未分类'] : [];
  }
}

/**
 * 为书签添加文件夹标签
 */
function addFolderTags(bookmarkItem, folderNames) {
  try {
    if (!folderNames || folderNames.length === 0) return;
    
    console.log('📌 准备为推文添加标签:', folderNames);
    
    // 根据实际DOM结构查找书签图标
    // 查找操作按钮容器（role="group"）
    const actionGroup = bookmarkItem.querySelector('[role="group"]');
    if (!actionGroup) {
      console.log('❌ 未找到操作按钮组');
      return;
    }
    
    // 更精确地查找书签图标
    // 从截图看，书签图标是操作组中的最后一个元素
    const actionChildren = actionGroup.children;
    let bookmarkContainer = null;
    
    // 方法1: 查找最后一个操作按钮（通常书签在最后）
    for (let i = actionChildren.length - 1; i >= 0; i--) {
      const child = actionChildren[i];
      const svg = child.querySelector('svg');
      if (svg) {
        bookmarkContainer = child;
        console.log(`✅ 找到第${i}个操作按钮（可能是书签）`);
        break;
      }
    }
    
    if (!bookmarkContainer) {
      console.log('❌ 未找到书签图标容器');
      return;
    }
    
    console.log('📌 找到书签图标容器，准备插入标签:', folderNames);
    
    // 创建标签容器
    const tagContainer = document.createElement('div');
    tagContainer.className = 'xbf-tags-container';
    tagContainer.style.cssText = 'display: inline-flex; gap: 4px; margin-left: 8px; align-items: center; vertical-align: middle;';
    
    // 为每个文件夹创建标签
    folderNames.forEach(folderName => {
      const tag = createFolderTag(folderName);
      tagContainer.appendChild(tag);
    });
    
    // 在书签图标旁边插入标签（在操作组内）
    if (bookmarkContainer.nextSibling) {
      actionGroup.insertBefore(tagContainer, bookmarkContainer.nextSibling);
      console.log('✅ 方法1: 插入到书签图标后面成功');
    } else {
      // 如果书签是最后一个，直接添加到操作组末尾
      actionGroup.appendChild(tagContainer);
      console.log('✅ 方法2: 添加到操作组末尾成功');
    }
  } catch (error) {
    console.error('❌ 添加文件夹标签失败:', error);
  }
}

/**
 * 创建文件夹标签
 */
function createFolderTag(folderName) {
  const tag = document.createElement('span');
  tag.className = TAG_CLASSES.BADGE;
  tag.textContent = folderName;
  tag.title = `文件夹: ${folderName}`;
  
  if (folderName === '未分类') {
    tag.classList.add(TAG_CLASSES.UNCATEGORIZED);
  }
  
  return tag;
}

// =================== 工具函数 ===================

/**
 * 注入样式
 */
function injectStyles() {
  if (document.getElementById('xbf-injected-styles')) return;
  
  const style = document.createElement('style');
  style.id = 'xbf-injected-styles';
  style.textContent = `
    .${TAG_CLASSES.BADGE} {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 3px 8px;
      background: #1d9bf0;
      color: white;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      user-select: none;
      line-height: 1;
      height: 18px;
      min-width: 18px;
    }
    
    .${TAG_CLASSES.UNCATEGORIZED} {
      background: #657786 !important;
    }
    
    .xbf-tags-container {
      display: inline-flex !important;
      align-items: center !important;
      gap: 4px !important;
      margin-left: 8px !important;
      margin-top: 0 !important;
      white-space: nowrap !important;
      flex-wrap: nowrap !important;
    }
    
    .xbf-test-button {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 9999;
      padding: 8px 12px;
      background: #1d9bf0;
      color: white;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
    }
  `;
  
  document.head.appendChild(style);
}

/**
 * 注入测试按钮（已禁用，通过扩展面板操作）
 */
function injectTestButton() {
  // 不再注入测试按钮，通过扩展面板操作
  return;
}

/**
 * 测试获取书签数据（简化日志版）
 */
async function testFetchBookmarkData() {
  try {
    console.clear(); // 清空之前的日志
    console.log('🚀 【步骤1】开始测试...');
    
    // 清理旧的缓存数据
    console.log('🧹 【步骤1.5】清理旧缓存数据...');
    await chrome.storage.local.remove(['FOLDER_BOOKMARKS_MAP', 'BOOKMARK_DETAILS_MAP']);
    console.log('✅ 旧缓存数据已清理');
    
    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      console.error('❌ 无法获取CSRF Token');
      return;
    }
    
    const headers = {
      "accept": "*/*",
      "authorization": "Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA",
      "x-csrf-token": csrfToken,
      "x-twitter-active-user": "yes",
      "x-twitter-auth-type": "OAuth2Session"
    };
    
    // 步骤1: 获取文件夹列表
    console.log('📁 【步骤2】获取文件夹列表...');
    const foldersResponse = await fetch('https://x.com/i/api/graphql/i78YDd0Tza-dV4SYs58kRg/BookmarkFoldersSlice?variables=%7B%7D', {
      headers,
      method: "GET",
      mode: "cors",
      credentials: "include"
    });
    
    let folderIds = [];
    if (foldersResponse.ok) {
      const foldersData = await foldersResponse.json();
      
      // 提取文件夹ID
      if (foldersData.data?.viewer?.user_results?.result?.bookmark_collections_slice?.items) {
        folderIds = foldersData.data.viewer.user_results.result.bookmark_collections_slice.items.map(item => ({
          id: item.id,
          name: item.name
        }));
        console.log(`✅ 【步骤2】成功获取 ${folderIds.length} 个文件夹:`, folderIds.map(f => f.name));
      } else {
        console.error('❌ 【步骤2】文件夹数据结构不正确');
      }
    } else {
      console.error('❌ 【步骤2】文件夹接口请求失败:', foldersResponse.status);
    }
    
    // 步骤2: 获取每个文件夹的书签
    if (folderIds.length > 0) {
      console.log('🎯 【步骤3】开始获取每个文件夹的书签...');
      
      for (let i = 0; i < folderIds.length; i++) {
        const folder = folderIds[i];
        console.log(`📂 【步骤3.${i+1}】处理文件夹 "${folder.name}"...`);
        
        try {
          const folderTimelineUrl = `https://x.com/i/api/graphql/GVBoYA6IcWInG54gt_tllg/BookmarkFolderTimeline?variables=%7B%22bookmark_collection_id%22%3A%22${folder.id}%22%2C%22includePromotedContent%22%3Atrue%7D&features=%7B%22rweb_video_screen_enabled%22%3Afalse%2C%22payments_enabled%22%3Afalse%2C%22profile_label_improvements_pcf_label_in_post_enabled%22%3Atrue%2C%22rweb_tipjar_consumption_enabled%22%3Atrue%2C%22verified_phone_label_enabled%22%3Afalse%2C%22creator_subscriptions_tweet_preview_api_enabled%22%3Atrue%2C%22responsive_web_graphql_timeline_navigation_enabled%22%3Atrue%2C%22responsive_web_graphql_skip_user_profile_image_extensions_enabled%22%3Afalse%2C%22premium_content_api_read_enabled%22%3Afalse%2C%22communities_web_enable_tweet_community_results_fetch%22%3Atrue%2C%22c9s_tweet_anatomy_moderator_badge_enabled%22%3Atrue%2C%22responsive_web_grok_analyze_button_fetch_trends_enabled%22%3Afalse%2C%22responsive_web_grok_analyze_post_followups_enabled%22%3Atrue%2C%22responsive_web_jetfuel_frame%22%3Atrue%2C%22responsive_web_grok_share_attachment_enabled%22%3Atrue%2C%22articles_preview_enabled%22%3Atrue%2C%22responsive_web_edit_tweet_api_enabled%22%3Atrue%2C%22graphql_is_translatable_rweb_tweet_is_translatable_enabled%22%3Atrue%2C%22view_counts_everywhere_api_enabled%22%3Atrue%2C%22longform_notetweets_consumption_enabled%22%3Atrue%2C%22responsive_web_twitter_article_tweet_consumption_enabled%22%3Atrue%2C%22tweet_awards_web_tipping_enabled%22%3Afalse%2C%22responsive_web_grok_show_grok_translated_post%22%3Afalse%2C%22responsive_web_grok_analysis_button_from_backend%22%3Afalse%2C%22creator_subscriptions_quote_tweet_preview_enabled%22%3Afalse%2C%22freedom_of_speech_not_reach_fetch_enabled%22%3Atrue%2C%22standardized_nudges_misinfo%22%3Atrue%2C%22tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled%22%3Atrue%2C%22longform_notetweets_rich_text_read_enabled%22%3Atrue%2C%22longform_notetweets_inline_media_enabled%22%3Atrue%2C%22responsive_web_grok_image_annotation_enabled%22%3Atrue%2C%22responsive_web_grok_imagine_annotation_enabled%22%3Atrue%2C%22responsive_web_grok_community_note_auto_translation_is_enabled%22%3Afalse%2C%22responsive_web_enhance_cards_enabled%22%3Afalse%7D`;
          
          const folderTimelineResponse = await fetch(folderTimelineUrl, {
            headers,
            method: "GET",
            mode: "cors", 
            credentials: "include"
          });
          
          if (folderTimelineResponse.ok) {
            const folderTimelineData = await folderTimelineResponse.json();
            
            // 调试：显示数据结构
            console.log(`🔍 【步骤3.${i+1}】文件夹 "${folder.name}" 数据结构检查:`, {
              hasData: !!folderTimelineData.data,
              hasTimeline: !!folderTimelineData.data?.bookmark_collection_timeline,
              hasInstructions: !!folderTimelineData.data?.bookmark_collection_timeline?.timeline?.instructions,
              instructionsCount: folderTimelineData.data?.bookmark_collection_timeline?.timeline?.instructions?.length || 0
            });
            
            // 提取推文数据（ID + 内容）
            const bookmarkData = [];
            
            // 方法1: 尝试从 bookmark_collection_timeline 中提取（根据日志发现的正确路径）
            if (folderTimelineData.data?.bookmark_collection_timeline?.timeline?.instructions) {
              folderTimelineData.data.bookmark_collection_timeline.timeline.instructions.forEach((instruction, instrIdx) => {
                console.log(`  🔍 instruction[${instrIdx}] 类型:`, instruction.type, '包含entries:', !!instruction.entries);
                
                if (instruction.entries) {
                  instruction.entries.forEach((entry, entryIdx) => {
                    if (entry.entryId && entry.entryId.includes('tweet-')) {
                      const tweetId = entry.entryId.replace('tweet-', '');
                      
                      // 提取推文内容
                      let tweetText = '';
                      let mediaType = 'text';
                      
                      try {
                        const tweetResult = entry.content?.itemContent?.tweet_results?.result;
                        if (tweetResult) {
                          // 提取文本内容
                          const legacy = tweetResult.legacy;
                          if (legacy?.full_text) {
                            tweetText = legacy.full_text;
                          }
                          
                          // 检查媒体类型
                          if (legacy?.entities?.media && legacy.entities.media.length > 0) {
                            const media = legacy.entities.media[0];
                            if (media.type === 'photo') {
                              mediaType = 'image';
                              if (!tweetText.trim()) tweetText = '纯图片推文';
                            } else if (media.type === 'video') {
                              mediaType = 'video';
                              if (!tweetText.trim()) tweetText = '纯视频推文';
                            }
                          }
                        }
                      } catch (error) {
                        console.warn(`解析推文内容失败:`, error);
                        tweetText = '无法获取推文内容';
                      }
                      
                      bookmarkData.push({
                        id: tweetId,
                        text: tweetText || '空推文',
                        type: mediaType
                      });
                      
                      console.log(`    📌 找到推文: ${tweetId} - ${tweetText.slice(0, 20)}...`);
                    } else {
                      console.log(`    ⚠️ entry[${entryIdx}] entryId:`, entry.entryId);
                    }
                  });
                }
              });
            }
            
            console.log(`✅ 【步骤3.${i+1}】文件夹 "${folder.name}" 包含 ${bookmarkData.length} 个书签`);
            
            if (bookmarkData.length > 0) {
              // 保存详细的书签数据映射
              const folderMapResult = await chrome.storage.local.get(['FOLDER_BOOKMARKS_MAP', 'BOOKMARK_DETAILS_MAP']);
              const folderBookmarksMap = folderMapResult['FOLDER_BOOKMARKS_MAP'] || {};
              const bookmarkDetailsMap = folderMapResult['BOOKMARK_DETAILS_MAP'] || {};
              
              // 保存文件夹→推文ID列表的映射
              folderBookmarksMap[folder.name] = bookmarkData.map(b => b.id);
              
              // 保存推文ID→详细信息的映射
              bookmarkData.forEach(bookmark => {
                bookmarkDetailsMap[bookmark.id] = {
                  text: bookmark.text,
                  type: bookmark.type,
                  folder: folder.name
                };
              });
              
              await chrome.storage.local.set({
                'FOLDER_BOOKMARKS_MAP': folderBookmarksMap,
                'BOOKMARK_DETAILS_MAP': bookmarkDetailsMap
              });
            } else {
              console.error(`❌ 【步骤3.${i+1}】文件夹 "${folder.name}" 未找到任何推文！`);
            }
            
          } else {
            console.error(`❌ 【步骤3.${i+1}】文件夹 "${folder.name}" 时间线请求失败:`, folderTimelineResponse.status);
          }
          
          // 延迟
          await new Promise(resolve => setTimeout(resolve, 300));
          
        } catch (error) {
          console.error(`❌ 【步骤3.${i+1}】处理文件夹 "${folder.name}" 失败:`, error);
        }
      }
      
      // 步骤3: 验证数据
      setTimeout(async () => {
        console.log('🔍 【步骤4】验证最终数据...');
        
        const folderMapResult = await chrome.storage.local.get('FOLDER_BOOKMARKS_MAP');
        const folderBookmarksMap = folderMapResult['FOLDER_BOOKMARKS_MAP'] || {};
        
        console.log('📊 【步骤4】文件夹书签映射结果:');
        Object.entries(folderBookmarksMap).forEach(([folderName, tweetIds]) => {
          console.log(`  - ${folderName}: ${tweetIds.length} 个书签`);
        });
        
        if (Object.keys(folderBookmarksMap).length === 0) {
          console.error('❌ 【步骤4】文件夹书签映射为空！数据保存失败！');
        } else {
          console.log('✅ 【步骤4】数据保存成功，开始更新页面标签...');
          
          // 更新全局数据
          window.folderBookmarksMap = folderBookmarksMap;
          
          // 重新处理页面标签
          processAllBookmarks();
        }
      }, 2000);
    }
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
  }
}

/**
 * 获取CSRF Token
 */
function getCsrfToken() {
  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'ct0') return value;
  }
  return '';
}

// =================== 消息监听 ===================

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.type) {
    case 'REFRESH_REQUIRED':
      loadSettingsAndData().then(() => {
        processAllBookmarks();
        sendResponse({ success: true });
      });
      break;
    case 'TRIGGER_TEST':
      console.log('🧪 收到弹窗测试触发请求...');
      testFetchBookmarkData();
      sendResponse({ success: true });
      break;
    default:
      sendResponse({ error: '未知消息类型' });
  }
});

// =================== 启动 ===================

// 页面加载完成后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}