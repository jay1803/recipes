# Design.md — 菜谱合集设计规范

写给需要修改或新建本项目文件的 AI / 开发者。本文件讲视觉原则；结构与代码规范见 [AGENTS.md](AGENTS.md)。

核心一句话：**菜谱合集是 maxOS 家族（maxoxo.me、work.maxoxo.me、read.maxoxo.me）的一个分站。** 它用博客的同一套 token、字体、顶栏和浅色 / 深色，读起来像博客里的一个栏目，而不是另一个网站。几个站的设计稿（含本站）都在私有仓库 [ContinuumDesignScreens](https://github.com/jay1803/ContinuumDesignScreens)，共用的颜色和导航以 [Continuum](https://github.com/jay1803/astro-reading-theme) 的 `family.mjs` 为准。

---

## 一、家族共用的部分（不要单独改）

- **顶栏**：`maxOS` 字标 + 家族导航（首页 / 产品 / 读书 / 片段 / 关于 ｜ MaxAI / 阅读 / 菜谱，竖线前是主站条目）+ 外观按钮。在 `src/components/Topbar.astro`，尺寸与博客、阅读站一致。导航列表改动要几站同步。
- **外观**：`public/theme.js` 读写 `.maxoxo.me` 上的 `maxos-theme` Cookie（light | dark | system），按钮三态顺序与博客相同：跟随系统 → 浅色 → 深色。
- **中性色 token**：`--bg`、`--surface`、`--ink`、`--text`、`--ink-2`、`--ink-3`、`--rule`、`--rule-strong`、`--deco`、`--num`、`--mark`，名字和浅 / 深两套值与博客一致。不要硬编码颜色。
- **字体**：拉丁字母用自托管的 Geist（`public/fonts/`，`font-display: optional`），中文用系统字体（苹方 → Noto Sans SC → 雅黑）。不加载外部字体或 CDN。

## 二、菜谱自己的语义色

博客是纯灰阶；菜谱多了「健身 / 备餐」两个视角，需要一点颜色区分。规则：**颜色只出现在 7px 小圆点、徽章圆点和少量数值上，不铺底色、不染文字。**

| 变量 | 含义 |
|---|---|
| `--fit` | 健身视角、很友好（`.lean`、`.r-tag.fit`、离线已保存） |
| `--prep` | 备餐视角（`section.prep` 徽章、`.r-tag.prep`） |
| `--mid` | 中性 / 偏中等（默认健身徽章、`.r-tag.fit.mid`、变体标记 `+`） |
| `--warn` | 偏丰盛、不宜备餐（`.rich`、`.low`） |

深色模式下四个色各有更亮的一档，已在 `:root` 里定义。

## 三、排版

- 正文 16px、行高 1.7–1.8，颜色 `--text`；次要说明 `--ink-2`；日期、标签、注释 `--ink-3`。
- 标题用无衬线粗体、负字距：菜名 `h1.title` 2–2.75rem，阶段 `h2` 24px，卡片标题 16–17px。`.accent` 是菜名的副标题，换行显示，用 `--ink-3` 常规字重。
- 数字（用量、温度、时长、宏量）用 `font-variant-numeric: tabular-nums`，加粗到 500–600，颜色 `--ink`。
- 有序步骤用「1. 2.」，不用圆圈数字（与博客一致）；阶段前缀是 `01`、`02` 的序号。
- 小标签不做全大写和大字距，用 13px `--ink-3` 即可。

## 四、结构与间距

- 内容宽度跟博客一致：`--container` 1120px，左右 `--gutter`。正文栏 `max-width: 680px`。
- 分隔一律 1px `--rule`；卡片用 `--surface` 底 + 10px 圆角（食材栏、厨房备忘、变体说明、离线提示），或 1px `--rule` 描边 + 10px 圆角（双视角卡片）。不用阴影、不用双线、不用点线。
- 详情页：左 `aside.ingredients` 是一张 `--surface` 备料卡（sticky，距顶栏 24px；比屏幕高时卡片内部滚动），顶上「食材」，清单 14px，末尾是提醒事项按钮；右 `main.steps` 顶上「做法」加一条线。两栏靠底色一眼分开。窄屏改单栏。
- 离线面板平时不显示，离线保存在后台自动完成；只有保存失败、离线且还没保存好、刷新出错或浏览器不支持时才出现。
- 首页：一行一道菜（emoji 方块 | 标题、说明、标签 | 时长），行之间 1px 分隔线；筛选标签是胶囊按钮，选中后反色（`--ink` 底）。
- 按钮：主要动作用 `--ink` 实心胶囊（「加入 Apple 提醒事项」）；次要动作用 `--rule-strong` 描边胶囊。

## 五、组件速查

页面结构由 `src/pages/[category]/[slug].astro` 生成，class 名固定，样式都在 `public/styles.css`：

- `header.hero`：`.eyebrow` → `h1.title`（含 `.accent`）→ `.subtitle` → `.meta-strip` → `.credit`
- `.body-grid`：`aside.ingredients`（`h2.col-label` + `.ing-block` > `.ing-head` + `ul.ing-list`，`.reminder-tools` 由脚本加在末尾）+ `main.steps`（`h2.col-label` + `.phase` > `.phase-tag` + `h2` + `.note` + `ol.step-list`）
- `section.tips`：`h2` + `.lead` + `.tip-grid` > `.tip`
- `.lens-row`：`section.fitness` + `section.prep`，**每道菜必备双视角**
- `footer.foot`：出处链接

## 六、双视角与写作语气（不变）

- 不贴「能吃 / 不能吃」的二元标签：健身讲「日常 vs 偶尔」，备餐讲「能否一次做、冷藏 / 冷冻、分批吃」。
- 没有营养数据就说没有，别编；`.micro` 注明「仅供参考」。
- 全中文，专有名词保留英文；页脚必须保留原始出处链接。

## 七、不要做的事

- ❌ 引入外部字体 / CDN / JS 库 / 图标库。
- ❌ 硬编码颜色；或把语义色用作大面积底色、正文颜色。
- ❌ 在组件里写 `<style>`（个别页专用样式写进 `public/styles.css` 并注释用途，如 `.alt*` / `.bonus*` 仅勃艮第炖牛肉用）。
- ❌ 省掉底部双视角模块或页脚出处。

## 八、自查清单

- [ ] 浅色、深色都看过一遍，没有看不清的文字
- [ ] 只用了 `:root` 里的变量
- [ ] 语义色只在小圆点 / 徽章上
- [ ] 顶栏与博客顶栏对齐（`Topbar.astro`）
- [ ] 桌面 1280px 和手机 390px 都检查过
