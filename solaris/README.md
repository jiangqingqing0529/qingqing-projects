# SOLARIS · 太阳系 3D 漫游

单文件 Three.js 3D 太阳系可视化漫游应用：所有星球表面纹理均由 Canvas 程序化生成，零本地资源依赖。
双击打开 [`solaris.html`](solaris.html) 即可运行（需联网加载 Three.js CDN）。

![总览](previews/preview-overview.png)

## 特性

- **炽热太阳**：Shader 表面流动 + 多层日冕辉光 / 爆裂星芒 + 点光源
- **八大行星**：水星、金星、地球（独立云层与大气辉光）、火星、木星（大红斑）、土星（C/B/A/F 四层半透明光环）、天王星、海王星，外加绕地公转的月球
- **小行星带**：1250 颗实例化岩石，各自沿椭圆轨道运行
- **轨道与星空**：椭圆轨道线、等距柱状银河背景、约 9800 颗闪烁星点
- **交互**：点击星球或顶部导航 → 相机平滑飞入并锁定跟随，弹出毛玻璃天文百科卡；拖动旋转、滚轮 / 双指缩放；`全景` 或 `Esc` 返回
- **时间流速**：暂停 / 1× / 10× / 50×（`Space` 快速暂停/继续）
- **自适应**：桌面与移动端布局自动切换（移动端卡片为底部抽屉），窗口 Resize 实时适配

| 地球特写 | 土星特写 | 移动端 |
| --- | --- | --- |
| ![地球](previews/preview-earth.png) | ![土星](previews/preview-saturn.png) | ![移动端](previews/preview-saturn-mobile.png) |

## 运行

双击打开 `solaris.html`，或拖进浏览器窗口。页面按顺序尝试 5 个公共 CDN 加载 Three.js 0.160.0：
npmmirror → jsDelivr → staticfile → unpkg → cdnjs。

## 目录结构

```
solaris.html          最终交付的单文件应用（HTML/CSS/JS 全部内联）
previews/             桌面端与移动端运行截图
src/
  head.html           页面结构与全部 CSS
  app_core.js         天文数据、噪声与程序化纹理生成、Three.js 加载
  app_scene.js        场景搭建、相机编排、交互与每帧更新
  tail.html           闭合标签
  build.py            拼装脚本：python3 build.py → solaris.html
```

## 重新构建

```bash
cd src && python3 build.py
```

## 数据口径

天文数据（半径、公转周期、表面温度、自转、卫星数量等）参考 NASA 公开资料；卫星数量采用 NASA 口径
（木星 95、土星 274、天王星 28、海王星 16、地球 1、火星 2、水星/金星 0）。
画面中星球大小与轨道距离为观感优化后的非真实比例。

## 技术栈

Three.js 0.160.0（ES Module，公共 CDN）、原生 Canvas 2D 程序化纹理、WebGL / GLSL、无构建依赖。
