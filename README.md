# Rain · 永无止境的飞升之旅

西西弗斯的个人博客。技术线写格与后量子，随笔线写给荒诞、石头与清晨。
纯手写 HTML / CSS / JS，无框架、无构建步骤、无外部依赖 —— 克隆下来就能跑，推到 GitHub Pages 就能上线。

- 开场动画：像素小鹿「逐光」（踏雪 → 腾跃 → 落地观星），每次会话首访播放一次，可跳过，可在首页页脚「重播开场」，也可用 `index.html?intro=1` 强制播放
- 页面转场：像素撕裂 + 扫描线 + 故障色块（RGB 错位、像素碎块）
- 视觉：墨蓝夜空、冰青主色、随笔线用暖琥珀色区分
- 响应式：桌面 / 平板 / 手机

## 目录结构

```
index.html          首页（开场动画 + Hero + 两条线 + 宣言）
posts.html          文章归档（全部 / 技术 / 随笔 筛选 + 搜索）
post.html           文章阅读页（?p=slug 渲染，目录、阅读进度、代码复制、上下篇）
about.html          关于
404.html            404（GitHub Pages 自动使用）
css/style.css       全部样式
js/posts.js         ★ 站点配置 + 全部文章内容（改这里就够了）
js/fx.js            公共脚本：导航/页脚、背景粒子、故障转场、归档与文章渲染等
js/deer.js          开场动画引擎（「逐光」小鹿，Canvas 逐像素程序化绘制）
assets/deer.png     首图 / 关于页头像（已去水印）
assets/favicon.svg  站点图标
```

## 本地预览

在项目根目录执行（不要直接双击 `index.html`，用本地服务器更接近线上）：

```bash
python -m http.server 8080
# 浏览器打开 http://localhost:8080
```

## 改内容

所有可改的东西都在 `js/posts.js` 顶部：

```js
window.RAIN_CONFIG = {
  site: 'Rain',
  subtitle: '永无止境的飞升之旅',
  author: '西西弗斯',
  motto: '推石上山，其乐无穷。',
  since: 2026,
  github: 'Stone-Pusher',         // 「关于」页的 GitHub 按钮
  email: '2505305055@qq.com',     // 「关于」页的邮箱按钮
  giscus: null     // 评论：见下方「扩展」
};
```

### 新增一篇文章

在 `window.RAIN_POSTS = [ ... ]` 数组里加一个对象（越靠前越新，页面会自动按 `date` 排序）：

```js
{
  slug: 'my-new-post',          // 文章地址：post.html?p=my-new-post（英文/数字/连字符）
  track: 'tech',                // 'tech' 技术线 / 'essay' 随笔线
  title: '文章标题',
  date: '2026-12-25',
  minutes: 6,                   // 预计阅读时长（分钟）
  tags: ['标签1', '标签2'],
  excerpt: '列表页显示的一句话摘要。',
  html: `
<p>正文第一段。</p>
<h2>小标题（会自动生成右侧目录）</h2>
<p>支持这些标签：h2 / h3 / p / ul / ol / li / blockquote / pre>code / table / strong / em / code / a / hr。</p>
<pre><code class="lang-py">print("代码块会自动带 COPY 按钮")</code></pre>
`
}
```

`html` 写在 JS 模板字符串里，正文里如果出现反引号需要转义为 `` \` ``。

### 改「关于」页

直接编辑 `about.html` 正文；`data-count="posts|tech|essay"` 的数字会自动统计，`data-link="github|email"` 的按钮会读取 `RAIN_CONFIG` 里的值。

## 部署到 GitHub Pages

仓库：`https://github.com/Stone-Pusher/Stone-Pusher.github.io`（用户站点，仓库名即 `<用户名>.github.io`），推送 `main` 后在 **Settings → Pages** 选 **Deploy from a branch → `main` → `/ (root)`** 即可。

之后本地改完内容照常提交推送：

```bash
git add -A && git commit -m "更新文章" && git push
```

站内所有链接、样式、脚本都是相对路径，直接工作。根目录的 `.nojekyll` 已就位，避免 GitHub 的 Jekyll 处理干扰。

> 本机直连 github.com 不通，git 走的是本机代理并需关闭证书吊销检查：`GIT_SSL_NO_VERIFY=true git push`。推送时如弹窗要求登录，按提示在浏览器里授权即可。

## 扩展（按需，目前均未启用）

- **自定义域名**：仓库 Settings → Pages → Custom domain 填入域名；在域名服务商处加一条 CNAME 记录指向 `<用户名>.github.io`；仓库根目录放一个内容为域名（不带 `https://`）的 `CNAME` 文件。HTTPS 证书 Pages 会自动签发。
- **评论（giscus）**：仓库需是 public，安装 giscus GitHub App 并开启 Discussions；把 `RAIN_CONFIG.giscus` 填成 `{ repo: '用户名/仓库名', repoId: '...', category: 'Announcements', categoryId: '...' }`，文章页会自动加载评论区（主题 transparent_dark，与站内配色一致）。
- **RSS**：由于文章数据都集中在 `js/posts.js`，可以用一个 Node 小脚本从 `RAIN_POSTS` 生成 `feed.xml`，再在 `<head>` 里加一行 `<link rel="alternate" type="application/rss+xml" href="feed.xml">`。

## 小贴士

- 开场动画每个浏览器会话只播一次（`sessionStorage` 的 `rain_intro_seen`）；想立刻再看一次，用 `index.html?intro=1`，或点首页页脚「重播开场」。
- 系统开启「减少动态效果」时，自动跳过开场与转场，内容直接呈现。
- 测试环境：Chrome / Edge。视觉中的 `color-mix()` 需要 Chrome 111+ / Safari 16.2+ / Firefox 113+。
