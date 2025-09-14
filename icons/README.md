# 图标文件说明

## 所需图标尺寸

Chrome 扩展需要以下尺寸的图标文件：

- `icon16.png` - 16x16px (工具栏小图标)
- `icon32.png` - 32x32px (Windows 系统)
- `icon48.png` - 48x48px (扩展管理页面)
- `icon128.png` - 128x128px (Chrome Web Store)

## 图标设计要求

### 视觉元素
- 主色调：#667eea (紫蓝色渐变)
- 辅助色：#fbbf24 (书签黄色), #22c55e (成功绿色)
- 核心图形：文件夹 + 书签 + 标签

### 设计原则
1. **简洁明了**：图标应该在小尺寸下也能清晰识别
2. **品牌一致**：与扩展的整体设计风格保持一致
3. **功能指向**：明确表达书签文件夹管理的功能

### 制作建议
1. 使用 `icon.svg` 作为基础模板
2. 导出不同尺寸的 PNG 文件
3. 确保在浅色和深色背景下都有良好的可见性
4. 在小尺寸下测试清晰度

## 当前状态

目前提供了 SVG 模板文件 `icon.svg`，需要手动转换为所需的 PNG 文件。

### 转换方法

可以使用以下工具将 SVG 转换为 PNG：

1. **在线工具**：
   - [Convertio](https://convertio.co/svg-png/)
   - [Online-Convert](https://image.online-convert.com/convert-to-png)

2. **设计软件**：
   - Adobe Illustrator
   - Figma
   - Inkscape (免费)

3. **命令行工具**：
   ```bash
   # 使用 ImageMagick
   convert icon.svg -resize 16x16 icon16.png
   convert icon.svg -resize 32x32 icon32.png
   convert icon.svg -resize 48x48 icon48.png
   convert icon.svg -resize 128x128 icon128.png
   ```

## 文件结构

```
icons/
├── README.md          # 本说明文件
├── icon.svg          # SVG 模板
├── icon16.png        # 需要生成
├── icon32.png        # 需要生成  
├── icon48.png        # 需要生成
└── icon128.png       # 需要生成
```

生成 PNG 文件后，Chrome 扩展就可以正常显示图标了。
