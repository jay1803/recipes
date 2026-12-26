# AGENTS.md

本文件写给后续维护本项目的 AI Agent / 开发者。修改本项目前请先通读，遵守以下规范，保持结构与风格统一。

## 项目是什么

一个中文菜谱合集网站（recipes.maxoxo.me），用 Astro 生成纯静态页面，部署在 Cloudflare Workers。每道菜是一个 YAML 内容文件，构建成独立的 HTML 页面；页面不依赖前端框架、CDN 或外部字体。
所有菜谱改编自 RecipeTin Eats、Adam Ragusea、Julia Child 等公开来源，页脚均注明出处链接。

## 目录结构

```
src/
├── content/recipes/{类别}/{文件名}.yaml   ← 每道菜一个文件 → /{类别}/{文件名}.html
├── content.config.ts                     ← 菜谱字段 schema（必填项缺失时构建失败）
├── pages/
│   ├── index.astro                       ← 首页：卡片、计数、筛选都从内容生成；筛选分组在 FILTERS
│   ├── [category]/[slug].astro           ← 菜谱详情页模板
│   ├── techniques/*.astro                ← 公共步骤页（正文是手写 HTML）
│   ├── sitemap.xml.ts                    ← 站点地图，菜谱和公共步骤页自动收录
│   └── offline.astro                     ← service worker 的离线兜底页
├── layouts/Base.astro                    ← 所有页面的 <head> 和外壳
├── components/Topbar.astro, Breadcrumb.astro, Lens.astro ← maxOS 顶栏、面包屑、健身 / 备餐卡片
├── lib/preparations.ts                   ← 展开公共步骤
├── lib/plain-text.ts                     ← 内联 HTML 转纯文字，给 <meta> 用
├── techniques/steps.json                 ← 公共步骤模板
├── integrations/offline.mjs, sw-template.js ← 构建后生成 dist/sw.js
└── worker/index.js                       ← Cloudflare：目录地址补 index.html，其余 404
public/                                   ← 原样输出：styles.css、index.css、pwa.css/js、reminders.js、theme.js、fonts/、icons/、manifest、shortcuts/
tests/                                    ← node 测试，针对构建产物 dist/
```

- 类别文件夹：`beef`/`chicken`/`pork`/`lamb`/`seafood`/`vegetable`。文件名用英文 kebab-case，对应菜名（如 `beef/beef-tataki.yaml`）。
- 网址与迁移前一致，**不要改已有文件名**：已收藏的链接和已安装 App 的离线缓存都认这些地址。

## 添加一道新菜谱

1. **确定类别**，复制同类菜谱的 YAML 到对应文件夹，改内容即可。没有合适类别时再新建文件夹。
2. **字段**（完整定义见 `src/content.config.ts`，标着「html」的字段可写内联 `<b>`、`<span class="temp">`、`<a>`）：
   - `order`：首页排序，数字大的在前。新菜填当前最大值 + 1。
   - `pageTitle`（浏览器标题）、`eyebrow`、`title` + `accent`（菜名和副标题，换行显示）、`subtitle`、`meta`（若干 `k`/`v`）、`credit`（出处，含链接）
   - `ingredients`：若干分组，每组 `icon`、`head`、`items`（`name`、可选 `opt` 说明、`qty`），可选 `note` 小字
   - `phases`：若干阶段，每段 `tag`、`title`、`note`、`steps`；步骤是 HTML 字符串，或公共步骤 `{ prep, params }`（见下）
   - `tips`：`title`、`lead`、`items`（`title` + `body`）
   - `fitness` / `prep`：双视角（见下），**必填**
   - `foot`：页脚出处链接
   - `card`：首页卡片 —— `emoji`、`kicker`、`title`、`desc`、`tags`、`fit`、`prep`、`time`、`timeKind`
3. `card.tags` 里的标签要出现在 `src/pages/index.astro` 的 `FILTERS` 某一组里，否则那道菜点不出来（构建会警告）。新菜系 / 做法就在 `FILTERS` 里加。
4. 运行 `npm test`。首页计数、卡片、离线清单都会自动更新，不需要手改。

### 食材数量

- 数量未知、缺失、来源未标注或尚未确认时，数量字段统一写「适量」，不要写「用量未标」「个数未标」「未确认」，也不要猜测或编造数字。
- 已知数量保留实际用量和单位。
- Apple 提醒事项子任务只写「食材 x 数量」，例如「鸡腿肉 x 900 g」「盐 x 适量」。不添加食材分组或 `.opt` 中的处理、可选说明。

## 样式（public/styles.css）

- 视觉跟 maxOS 家族（maxoxo.me 博客）一致，规范见 [Design.md](Design.md)。
- 所有页面共用 `public/styles.css`：token、顶栏、详情页与公共步骤页样式都在这里。首页专属的筛选条和列表样式在 `public/index.css`。
- 配色用 CSS 变量（`:root` 里，浅色 / 深色两套）：中性色 `--bg`、`--surface`、`--ink`、`--text`、`--ink-2`、`--ink-3`、`--rule` 等与博客同名同值；菜谱语义色 `--fit`、`--prep`、`--mid`、`--warn` 只用于小圆点和徽章。不要硬编码颜色。
- 字体：`--sans`（自托管 Geist 拉丁子集 + 系统中文字体），别引入外部字体或 CDN。
- 个别页面专用的样式要注释用途（如 `.alt*` / `.bonus*` 仅勃艮第炖牛肉的「变体标记」和「四个版本速览」用）。
- 组件里不写 `<style>`、不用 Astro 打包的脚本：资源一律放 `public/` 并用相对路径引用，离线清单才能覆盖全部文件。

## 家族顶栏与外观（Topbar.astro / theme.js）

- 顶栏在 `src/components/Topbar.astro`，导航列表 `NAV` 与博客 `src/config/site.ts` 的 `nav` 对应，改动要几站同步。
- `public/theme.js` 读写 `.maxoxo.me` 上共享的 `maxos-theme` Cookie（light|dark|system），与博客、MaxAI、阅读同一个外观选择。
- 首页以外的内容页用面包屑（`Breadcrumb.astro`：菜谱合集 / 公共步骤 / 腌虾仁）回上级，不放「返回」按钮。菜谱页的名称取 `card.title`。
- 菜谱页不放公共步骤入口（公共步骤只从首页 `.techniques-link` 进入）。

## 双视角模块（每道菜底部必备）

每道菜谱页底部并排两个评估卡片，措辞避免简单的「适合 / 不适合」，而是落在「日常 vs 偶尔」「能否批量备餐」的维度：

- **`fitness`（💪 健身视角）**：宏量营养判断。`verdict.level`：不写（中性）/ `lean`（很友好）/ `mid` / `rich`（偏丰盛）。
  - `body` 依次写段落 `p`、宏量 `macros`（4 个 `v`/`k`：热量 / 蛋白 / 脂肪 / 碳水）、来源小字 `micro`（「仅供参考」）
- **`prep`（🥡 备餐友好度）**：能否一次做、冷藏 / 冷冻、分批吃。`verdict.level`：不写（正常）/ `low`（不适合批量、现做现吃）。
  - `body` 里用 `facts`（若干 `k`/`v`）列保存时间速查（冷藏 / 冷冻 / 复热 / 风味变化）。

首页卡片上的 `card.fit.level`（`mid` 琥珀色）和 `card.prep.level`（`low` 红色）与详情页徽章语义一致。

## 写作与内容规范

- 全中文，专有名词保留英文（如 Picanha、Gai Yang、Shawarma）。
- 步骤分阶段，每阶段一句 `note` 点出关键，关键动作 / 温度用 `<b>` 或 `<span class="temp">` 高亮。
- 温度同时给摄氏和华氏。
- 「厨房备忘」`tips` 收原作者的实用提示。
- 页脚务必保留**原始出处链接**，不要去掉署名。

## 公共步骤维护

- 公共步骤页在 `src/pages/techniques/`，入口为 `/techniques/index.html`，不添加食材导出按钮或菜谱专属双视角模块。
- 公共页供编写菜谱参考，不在菜谱步骤中要求读者跳转。共同操作的维护源为 `src/techniques/steps.json`；菜谱步骤写 `- prep: 方法名` 和 `params`，构建时展开成完整的 `<li>`。参数和模板里的 `{占位符}` 必须一一对应，否则构建失败。
- 新菜谱复用已有方法和本菜参数，不重新手写共同操作。添加、省略、替换材料、等待时间与操作顺序差异写进参数；参数是普通文字，生成时自动转义。不得把某道菜的比例或熟度升级成通用默认值。
- 牛肉的加油版与小苏打版、猪肉的肉丝版与肉末版分别维护。数量未知写「适量」，不编造比例、腌制时间或来源信息。虾仁清淡家常腌法注明家庭补充，不冒充原视频或原讨论配方。
- 完整食材和用量保留在各菜谱的 `ingredients`，食材导出仍读取本页；各菜谱原始出处保持不变。公共页注明适用菜谱并链接回去。
- 新增公共页时更新公共步骤索引（`src/pages/techniques/index.astro` 的 `<ul class="technique-list">`），每条 `<li>` 一句话说明该公共页整理了哪些版本 / 方法、供哪些菜谱使用；公共步骤页不加菜谱卡片、不计入菜谱数量。
- **首页入口**：首页 `.bar` 内的 `.techniques-link`（「厨房技巧 / 公共步骤 →」）链接到 `techniques/index.html`，不计入 `#visible-count`，也不参与标签筛选。

## 离线 Web App

- `src/layouts/Base.astro` 给每页加上 manifest、图标、`pwa.css`、带 `defer` 的 `pwa.js`、`theme-color`；菜谱页另加 `reminders.js`。资源都用相对路径。
- 分享卡片和搜索摘要（description、canonical、Open Graph）在 `Base.astro` 里统一输出；菜谱的摘要取 `subtitle`，不用另写。`robots.txt` 和 `sitemap.xml` 不进离线清单：Cloudflare 会改写 robots.txt，校验会失败。
- `dist/sw.js` 在构建结束时生成：预缓存 `dist/` 里的全部文件，版本号取内容哈希。逻辑在 `src/integrations/sw-template.js`；每版自动保存整个合集，全部成功后才切换，不依赖用户逐页访问。清单带每个文件的 SHA-256，安装时逐个核对：线上返回的文件必须和 `dist/` 逐字节一致，所以不要在 Cloudflare 开启会改写页面的功能（邮箱混淆、自动注入统计脚本等），否则新版装不上。
- 离线 / 安装 UI 的样式在 `public/pwa.css`，保留中文提示、打印隐藏和真实缓存完成状态。面板平时隐藏，只在保存失败、离线未保存、刷新出错或不支持时出现（`pwa.js` 的 `render()`）。离线功能测试用 `npm run preview`（localhost）或 HTTPS。

## 开发与验证

```bash
npm install
npm run dev       # 开发服务器
npm test          # astro build + 全部测试（离线、刷新、提醒事项、公共步骤、链接）
npm run check     # astro check（类型检查）
npm run preview   # wrangler 本地按 Cloudflare 方式提供 dist/
```

推送到 `main` 后由 Cloudflare Workers Builds 构建并部署（`wrangler.jsonc`）。

修改后自查：
- [ ] `npm test` 和 `npm run check` 通过
- [ ] 健身 + 备餐双模块都在，措辞落在「日常 vs 偶尔 / 能否备餐」维度
- [ ] 页脚保留原始出处链接
- [ ] 没有引入外部依赖；新资源放在 `public/` 并用相对路径
- [ ] 没有改已有菜谱的文件名（网址）
