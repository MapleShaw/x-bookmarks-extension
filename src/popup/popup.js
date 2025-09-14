// DOM 元素
const elements = {
    // 头部
    settingsBtn: document.getElementById('settingsBtn'),
    
    
    // 统计数据
    foldersCount: document.getElementById('foldersCount'),
    bookmarksCount: document.getElementById('bookmarksCount'),
    lastSyncTime: document.getElementById('lastSyncTime'),
    
    // 文件夹选择
    folderSelect: document.getElementById('folderSelect'),
    viewAllBtn: document.getElementById('viewAllBtn'),
    
    // 书签列表
    bookmarksSection: document.getElementById('bookmarksSection'),
    bookmarksSectionTitle: document.getElementById('bookmarksSectionTitle'),
    bookmarkCount: document.getElementById('bookmarkCount'),
    bookmarksContainer: document.getElementById('bookmarksContainer'),
    emptyState: document.getElementById('emptyState'),
    
    // 快速操作
    openBookmarksBtn: document.getElementById('openBookmarksBtn'),
    refreshDataBtn: document.getElementById('refreshDataBtn'),
    
    // 设置面板
    settingsPanel: document.getElementById('settingsPanel'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    showUncategorizedToggle: document.getElementById('showUncategorizedToggle'),
    tagStyleSelect: document.getElementById('tagStyleSelect'),
    
    // 加载状态
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText')
};

// 全局状态
let currentSettings = {};
let currentData = {};
let currentFolder = '';

/**
 * 初始化弹窗
 */
document.addEventListener('DOMContentLoaded', async () => {
    console.log('弹窗初始化开始...');
    
    try {
        await loadInitialData();
        setupEventListeners();
        updateUI();
        console.log('弹窗初始化完成');
    } catch (error) {
        console.error('弹窗初始化失败:', error);
        showError('初始化失败: ' + error.message);
    }
});

/**
 * 加载初始数据
 */
async function loadInitialData() {
    showLoading('加载设置和数据...');
    
    try {
        // 并行加载设置、数据和文件夹映射
        const [settingsResponse, dataResponse, storageResult] = await Promise.all([
            chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }),
            chrome.runtime.sendMessage({ type: 'GET_BOOKMARKS_DATA' }),
            chrome.storage.local.get(['FOLDER_BOOKMARKS_MAP', 'BOOKMARK_DETAILS_MAP'])
        ]);
        
        if (settingsResponse.success) {
            currentSettings = settingsResponse.settings;
            console.log('设置加载成功:', currentSettings);
        } else {
            throw new Error('加载设置失败: ' + settingsResponse.error);
        }
        
        if (dataResponse.success) {
            currentData = {
                bookmarks: dataResponse.bookmarks,
                folders: dataResponse.folders,
                lastSync: dataResponse.lastSync,
                folderBookmarksMap: storageResult['FOLDER_BOOKMARKS_MAP'] || {},
                bookmarkDetailsMap: storageResult['BOOKMARK_DETAILS_MAP'] || {}
            };
            console.log('数据加载成功:', {
                bookmarks: Object.keys(currentData.bookmarks).length,
                folders: Object.keys(currentData.folders).length,
                folderMap: Object.keys(currentData.folderBookmarksMap).length,
                detailsMap: Object.keys(currentData.bookmarkDetailsMap).length
            });
        } else {
            throw new Error('加载数据失败: ' + dataResponse.error);
        }
    } catch (error) {
        console.error('加载初始数据失败:', error);
        throw error;
    } finally {
        hideLoading();
    }
}

/**
 * 设置事件监听器
 */
function setupEventListeners() {
    // 头部按钮
    elements.settingsBtn.addEventListener('click', openSettings);
    
    
    // 文件夹选择
    elements.folderSelect.addEventListener('change', handleFolderChange);
    elements.viewAllBtn.addEventListener('click', handleViewAll);
    
    // 快速操作
    elements.openBookmarksBtn.addEventListener('click', handleOpenBookmarks);
    elements.refreshDataBtn.addEventListener('click', handleRefreshData);
    
    // 设置面板
    elements.closeSettingsBtn.addEventListener('click', closeSettings);
    elements.showUncategorizedToggle.addEventListener('change', handleSettingChange);
    elements.tagStyleSelect.addEventListener('change', handleSettingChange);
}

/**
 * 更新UI
 */
function updateUI() {
    updateStatsUI();
    updateFolderDropdown();
    updateSettingsUI();
}

/**
 * 更新统计数据UI
 */
function updateStatsUI() {
    // 使用文件夹书签映射数据来计算真实的统计
    const folderBookmarksMap = currentData.folderBookmarksMap || {};
    
    // 计算书签总数（所有文件夹的书签去重）
    const allTweetIds = new Set();
    Object.values(folderBookmarksMap).forEach(tweetIds => {
        if (Array.isArray(tweetIds)) {
            tweetIds.forEach(id => allTweetIds.add(id));
        }
    });
    
    elements.bookmarksCount.textContent = allTweetIds.size.toString();
    
    // 文件夹数量
    const foldersCount = Object.keys(folderBookmarksMap).length;
    elements.foldersCount.textContent = foldersCount.toString();
    
    // 最后同步时间
    const lastSync = currentData.lastSync;
    if (lastSync) {
        const syncTime = new Date(lastSync);
        const now = new Date();
        const diffMinutes = Math.floor((now - syncTime) / (1000 * 60));
        
        if (diffMinutes < 1) {
            elements.lastSyncTime.textContent = '刚刚同步';
        } else if (diffMinutes < 60) {
            elements.lastSyncTime.textContent = `${diffMinutes} 分钟前同步`;
        } else {
            const diffHours = Math.floor(diffMinutes / 60);
            elements.lastSyncTime.textContent = `${diffHours} 小时前同步`;
        }
    } else {
        elements.lastSyncTime.textContent = '未同步';
    }
}

/**
 * 更新文件夹下拉框
 */
function updateFolderDropdown() {
    const folderBookmarksMap = currentData.folderBookmarksMap || {};
    const folderSelect = elements.folderSelect;
    
    // 清空现有选项
    folderSelect.innerHTML = '<option value="">选择文件夹...</option>';
    
    // 添加文件夹选项
    Object.entries(folderBookmarksMap).forEach(([folderName, tweetIds]) => {
        const option = document.createElement('option');
        option.value = folderName;
        option.textContent = `${folderName} (${tweetIds.length})`;
        folderSelect.appendChild(option);
    });
    
    // 如果没有文件夹，显示提示
    if (Object.keys(folderBookmarksMap).length === 0) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '暂无文件夹数据';
        option.disabled = true;
        folderSelect.appendChild(option);
    }
}

/**
 * 更新设置UI
 */
function updateSettingsUI() {
    if (currentSettings.showUncategorized !== undefined) {
        elements.showUncategorizedToggle.checked = currentSettings.showUncategorized;
    }
    
    if (currentSettings.tagStyle) {
        elements.tagStyleSelect.value = currentSettings.tagStyle;
    }
}


/**
 * 处理数据刷新
 */
async function handleRefreshData() {
    showLoading('正在更新数据...');
    
    try {
        // 清理缓存数据
        await chrome.storage.local.remove(['FOLDER_BOOKMARKS_MAP', 'BOOKMARK_DETAILS_MAP']);
        console.log('✅ 缓存已清理');
        
        // 触发重新获取数据
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && (tab.url.includes('x.com') || tab.url.includes('twitter.com'))) {
            await chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_TEST' });
            
            // 延迟重新加载界面数据
            setTimeout(async () => {
                await loadInitialData();
                updateUI();
                showToast('数据更新成功！');
            }, 3000);
        } else {
            // 如果不在X页面，只清理缓存，下次访问时会自动获取新数据
            showToast('缓存已清理，下次访问书签页时会自动获取最新数据');
        }
    } catch (error) {
        console.error('更新数据失败:', error);
        showError('更新数据失败，请重试');
    } finally {
        hideLoading();
    }
}

/**
 * 处理文件夹选择变化
 */
function handleFolderChange() {
    const selectedFolder = elements.folderSelect.value;
    currentFolder = selectedFolder;
    
    if (selectedFolder) {
        showBookmarksForFolder(selectedFolder);
    } else {
        showEmptyState();
    }
}

/**
 * 显示指定文件夹的书签
 */
function showBookmarksForFolder(folderName) {
    const folderBookmarksMap = currentData.folderBookmarksMap || {};
    const tweetIds = folderBookmarksMap[folderName] || [];
    
    elements.bookmarksSectionTitle.textContent = `文件夹: ${folderName}`;
    elements.bookmarkCount.textContent = tweetIds.length.toString();
    
    // 清空容器
    elements.bookmarksContainer.innerHTML = '';
    
    if (tweetIds.length === 0) {
        elements.bookmarksContainer.appendChild(createEmptyStateElement('此文件夹暂无书签'));
        return;
    }
    
    // 创建书签列表
    tweetIds.forEach((tweetId, index) => {
        const bookmarkElement = createBookmarkElement(tweetId, index);
        elements.bookmarksContainer.appendChild(bookmarkElement);
    });
}

/**
 * 创建书签元素
 */
function createBookmarkElement(tweetId, index) {
    const item = document.createElement('div');
    item.className = 'bookmark-item';
    item.dataset.tweetId = tweetId;
    
    // 获取书签详细信息
    const bookmarkDetails = currentData.bookmarkDetailsMap[tweetId];
    let displayText = '点击查看完整推文内容';
    let mediaTypeLabel = '';
    
    if (bookmarkDetails) {
        if (bookmarkDetails.text && bookmarkDetails.text.trim()) {
            // 截取前面20个字符作为预览
            displayText = bookmarkDetails.text.length > 20 
                ? bookmarkDetails.text.slice(0, 20) + '...' 
                : bookmarkDetails.text;
        }
        
        // 根据媒体类型添加标签
        if (bookmarkDetails.type === 'image') {
            mediaTypeLabel = '<span class="bookmark-type">图片</span>';
        } else if (bookmarkDetails.type === 'video') {
            mediaTypeLabel = '<span class="bookmark-type">视频</span>';
        }
    }
    
    item.innerHTML = `
        <div class="bookmark-avatar">
            <div style="width: 100%; height: 100%; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 10px; font-weight: bold;">
                ${(index + 1).toString().padStart(2, '0')}
            </div>
        </div>
        <div class="bookmark-content">
            <div class="bookmark-text">${displayText}</div>
            <div class="bookmark-meta">
                ${mediaTypeLabel}
                <span>点击跳转</span>
            </div>
        </div>
    `;
    
    // 添加点击事件
    item.addEventListener('click', () => {
        openTweet(tweetId);
    });
    
    return item;
}

/**
 * 创建空状态元素
 */
function createEmptyStateElement(message) {
    const element = document.createElement('div');
    element.className = 'empty-state';
    element.innerHTML = `
        <div class="empty-icon">📭</div>
        <p>${message}</p>
    `;
    return element;
}

/**
 * 显示空状态
 */
function showEmptyState() {
    elements.bookmarksSectionTitle.textContent = '书签列表';
    elements.bookmarkCount.textContent = '0';
    elements.bookmarksContainer.innerHTML = '';
    elements.bookmarksContainer.appendChild(elements.emptyState);
}

/**
 * 处理查看全部按钮
 */
function handleViewAll() {
    elements.folderSelect.value = '';
    currentFolder = '';
    
    elements.bookmarksSectionTitle.textContent = '所有书签';
    
    const folderBookmarksMap = currentData.folderBookmarksMap || {};
    const allTweetIds = new Set();
    
    Object.values(folderBookmarksMap).forEach(tweetIds => {
        if (Array.isArray(tweetIds)) {
            tweetIds.forEach(id => allTweetIds.add(id));
        }
    });
    
    const uniqueTweetIds = Array.from(allTweetIds);
    elements.bookmarkCount.textContent = uniqueTweetIds.length.toString();
    
    // 清空容器
    elements.bookmarksContainer.innerHTML = '';
    
    if (uniqueTweetIds.length === 0) {
        elements.bookmarksContainer.appendChild(createEmptyStateElement('暂无书签数据'));
        return;
    }
    
    // 显示所有书签（限制显示数量以避免性能问题）
    const displayLimit = 20;
    uniqueTweetIds.slice(0, displayLimit).forEach((tweetId, index) => {
        const bookmarkElement = createBookmarkElement(tweetId, index);
        elements.bookmarksContainer.appendChild(bookmarkElement);
    });
    
    // 如果有更多书签，显示提示
    if (uniqueTweetIds.length > displayLimit) {
        const moreElement = document.createElement('div');
        moreElement.className = 'bookmark-item';
        moreElement.style.opacity = '0.6';
        moreElement.innerHTML = `
            <div class="bookmark-content">
                <div class="bookmark-text">还有 ${uniqueTweetIds.length - displayLimit} 个书签...</div>
            </div>
        `;
        elements.bookmarksContainer.appendChild(moreElement);
    }
}

/**
 * 打开推文
 */
function openTweet(tweetId) {
    const url = `https://x.com/i/status/${tweetId}`;
    chrome.tabs.create({ url });
}


/**
 * 处理设置变化
 */
async function handleSettingChange() {
    const settings = {
        showUncategorized: elements.showUncategorizedToggle.checked,
        tagStyle: elements.tagStyleSelect.value
    };
    
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'UPDATE_SETTINGS',
            settings: settings
        });
        
        if (response.success) {
            Object.assign(currentSettings, settings);
            showToast('设置已保存');
        } else {
            throw new Error(response.error);
        }
    } catch (error) {
        console.error('更新设置失败:', error);
        showError('设置更新失败');
    }
}

/**
 * 打开设置面板
 */
function openSettings() {
    elements.settingsPanel.classList.add('open');
}

/**
 * 关闭设置面板
 */
function closeSettings() {
    elements.settingsPanel.classList.remove('open');
}

/**
 * 处理打开书签页
 */
function handleOpenBookmarks() {
    chrome.tabs.create({ url: 'https://x.com/i/bookmarks' });
}


/**
 * 显示加载状态
 */
function showLoading(message = '加载中...') {
    elements.loadingText.textContent = message;
    elements.loadingOverlay.classList.add('show');
}

/**
 * 隐藏加载状态
 */
function hideLoading() {
    elements.loadingOverlay.classList.remove('show');
}

/**
 * 显示错误消息
 */
function showError(message) {
    showToast(message, 'error');
}

/**
 * 显示提示消息
 */
function showToast(message, type = 'success') {
    // 创建提示元素
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${type === 'error' ? '#ef4444' : '#10b981'};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        font-size: 14px;
        z-index: 1000;
        animation: slideIn 0.3s ease;
    `;
    
    document.body.appendChild(toast);
    
    // 3秒后移除
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            document.body.removeChild(toast);
        }, 300);
    }, 3000);
}

// 添加CSS动画
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
        to { opacity: 1; transform: translateX(-50%) translateY(0); }
    }
    
    @keyframes slideOut {
        from { opacity: 1; transform: translateX(-50%) translateY(0); }
        to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
    }
`;
document.head.appendChild(style);
