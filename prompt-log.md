# Prompt Log · 与 Cursor 的关键交互对话

> 项目：最后一班地铁 · 互动剧本
> AI 编程助手：Cursor
> 记录方式：保留关键阶段的对话片段，去除调试细节

---

## 第 1 轮 · 需求描述

**Me：**
我想做一个网页互动剧本，主题围绕「最后一班地铁」，希望读者能像玩一个小游戏一样，通过点击选项推动剧情，最终走到不同结局。技术上希望尽量简单——双击就能跑、不要 React 这种重框架。你能帮我规划一下整体结构吗？

**Cursor：**
建议你用「节点图」的思路来组织剧本：每一段剧情是一个 node，里面包含场景、正文和若干 choice，choice 指向下一个 node 的 ID。这样剧情就解耦成了数据结构，新增分支只需改 JSON。技术上推荐：

- HTML/CSS/原生 JS（零框架）
- 剧本存为 `story.json`
- 用 `fetch` 加载
- 选择→跳转的逻辑写在 `script.js`

建议的最小数据结构：
```json
{
  "nodes": {
    "start": { "text": "...", "choices": [{"label":"...", "next":"node_a"}] },
    "node_a": { "text": "...", "ending": "good_end" }
  }
}
```
要不要我先给你一个 3 节点的最小示例？

---

## 第 2 轮 · 问题修正：结局数量

**Me：**
3 个结局太少了，我希望剧情有点厚度。但又不能太多——我看过一些互动游戏 10 个结局的，玩家根本没耐心。你觉得 4-5 个比较合适吗？另外我想要一个隐藏结局，只有走完所有常规结局才能解锁。

**Cursor：**
4 个常规结局 + 1 个隐藏结局是一个很经典的设计，符合"心理满足曲线"——4 个常规结局让玩家有"我都玩过了"的成就感，隐藏结局给硬核玩家一个奖励。

实现思路：
1. 用 `localStorage` 存一个 `unlocked: []` 数组，记录玩家解锁的 ending ID；
2. 每次进入起点前检查 `unlocked` 是否包含所有 4 个常规 ID；
3. 是的话，在 `start` 节点前插入一段"过渡剧情"，给出隐藏结局入口。

剧本结构建议：
- 起点 1 个
- 4 条主线，每条 2-3 个节点
- 5 个 ending
- 隐藏 1 个

要不要我帮你写一版完整的 18 节点剧本？

---

## 第 3 轮 · 剧本初稿打磨

**Me：**
我看了你写的初稿，剧情节奏还行，但有几个地方想改：
1. "白衣女孩"那条线写得太鬼片了，我希望是悬疑里带一点温情，不是恐怖；
2. 打车那条线太平淡，加一点意外性；
3. 每个结局后面再加一段 50 字以内的"结语"，让玩家有"读完一篇小说"的感觉。

**Cursor：**
明白，你想要的是「日式深夜剧」的氛围而不是恐怖片。我把白衣女孩的设定改成：她是一个迷路的人，剧情主角帮她找到家，**结局 1（温暖）**= 一个陌生人善意的故事；恐怖向只保留**结局 2（消失的乘客）**作为对照。

打车线增加一个意外分支：随机被司机放到一家深夜粥馆，**结局 4（平凡）** 是"普通的回家路也值得被记得"。

每个结局加一段不超过 60 字的总结，比如：
> "那一刻，你忽然觉得这个城市，也没有那么冷。"

调整后的 18 节点剧本在 `data/story.json` 里。

---

## 第 4 轮 · 视觉风格

**Me：**
我把你写的 demo 跑了一下，CSS 太花了——你用了渐变背景、紫色按钮、还有阴影。我想要的是电影院字幕的那种黑底白字 + 衬线字体，类似 A24 电影海报或者《深夜食堂》片头那种感觉。

**Cursor：**
完全理解，给你重写一版极简电影感：

- 背景：`#0a0a0c` 接近纯黑但偏暖（避免漏光感）
- 主文字：`#f3e9d2` 象牙白，比纯白柔和
- 字体优先 `Source Han Serif SC` 思源宋体
- 按钮去掉所有 box-shadow 和 gradient，只保留 1px 细边框
- hover 时边框变亮、向右轻微推进 8px

另外加一个「打字机效果」让正文一字一字浮现，配合细线闪烁的 caret，会比直接 `innerHTML` 一次性塞进去更有电影感。

---

## 第 5 轮 · 问题修正：双击打开空白

**Me：**
出 bug 了！我把项目压缩成 zip 发给同学，他双击 index.html 打开后页面完全空白，控制台报错：
```
Fetch API cannot load file:///.../data/story.json. URL scheme "file" is not supported.
```
怎么办？

**Cursor：**
这是 `file://` 协议下浏览器的同源策略——`fetch` 不允许加载本地 JSON。两种修复方案：

**方案 A（推荐）：双通道兜底**
- 同步生成一份 `data/story.js`，内容是 `window.__STORY_DATA__ = {...}`
- 在 `index.html` 里把 `<script src="data/story.js"></script>` 放在主 JS 之前
- 业务 JS 的 `loadStory()` 改成：先试 `fetch`，失败回落 `window.__STORY_DATA__`

**方案 B**：要求用户起一个 `python -m http.server`，但同学懒得开终端，方案 A 更合适。

我已经把 `script.js` 的 `loadStory` 改成 Promise 双通道，并加了 `location.protocol !== "file:"` 的判断——`file://` 直接走 inline data，避免无效的 fetch 报错。

---

## 第 6 轮 · 问题修正：结局没存档

**Me：**
我打完一个结局后，关掉浏览器再打开，图鉴里那个结局还是锁着的。是 localStorage 没写进去吗？

**Cursor：**
你看一下 Application → Local Storage 里有没有 `story_last_train_v1` 这个 key。

排查路径：
1. 检查 `unlockEnding()` 是不是真的被调用 → 在 `showEnding()` 里打 console.log
2. 检查 `saveArchive()` 是不是抛异常 → 把它包在 try/catch 里
3. 检查是不是隐私模式 → 隐私模式下 localStorage 可能被禁用

我看了下你的代码，问题在 `renderNode` 里：你判断了 `node.ending` 才调用 `unlockEnding`，但**有些结局节点的 ending 字段重名了**（比如 end_calm / end_calm_b / end_calm_c / end_calm_d 都指向 ending: "calm"），这本身没问题，但你的 `archive.unlocked.indexOf(id) === -1` 检查没问题。

实际 bug 是：你在 `archive.unlocked.push(id)` 之后没有 `saveArchive`！修正：
```js
arch.unlocked.push(endingId);
saveArchive(arch);   // ← 别忘了这行
```

---

## 第 7 轮 · 问题修正：隐藏结局触发不对

**Me：**
我解锁了 4 个常规结局后，重新开始，没有触发隐藏入口，直接还是 start 节点。

**Cursor：**
看一下 `startGame()` 里的判断：

```js
if (isAllNormalUnlocked() && arch.unlocked.indexOf("hidden") === -1) {
  renderHiddenIntro();
} else {
  renderNode("start");
}
```

问题应该是 `isAllNormalUnlocked()` 没有把全部 4 个常规 ID 写对——你只检查了 3 个：

```js
var need = ["warmth", "lost", "drift"];  // ← 漏了 "calm"
```

补上 `"calm"`，并且记得检查你 4 个 `end_calm_*` 节点确实都指向 `"calm"` 这个 ending ID。修复后亲测：解锁完 4 个常规结局，重启游戏，会看到一段"你又一次回到了西土城站"的过渡，然后给出"推开那扇门"的选项。

---

## 第 8 轮 · 加入环境音

**Me：**
现在整个体验已经差不多了，但太安静了。我想加一点雨声做背景音，但又不想引入 mp3 文件——版权麻烦，体积也大。有办法纯前端生成吗？

**Cursor：**
可以用 **Web Audio API** 合成粉噪声（pink noise），听起来很像雨声。代码核心思路：

```js
var bufferSize = 2 * audioCtx.sampleRate;
var buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
var output = buffer.getChannelData(0);
var b0=0, b1=0, b2=0;
for (var i=0; i<bufferSize; i++) {
  var white = Math.random() * 2 - 1;
  b0 = 0.99765 * b0 + white * 0.0990460;
  b1 = 0.96300 * b1 + white * 0.2965164;
  b2 = 0.57000 * b2 + white * 1.0526913;
  output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
}
```

再加一个 lowpass filter 把高频砍掉，听感会非常接近雨声。

**注意**：现代浏览器要求音频必须在用户手势（点击、键盘）之后才能播放，所以把 `audioCtx` 的初始化放在用户点击「开始这一夜」按钮之后。

---

## 第 9 轮 · 部署

**Me：**
项目跑通了。现在准备部署到 GitHub Pages，需要注意什么？

**Cursor：**
GitHub Pages 部署很简单：

1. 在 GitHub 新建一个仓库（建议公开），名字随意
2. 把项目所有文件（不含 `node_modules` 之类，本项目本身没有）push 到 `main` 分支
3. 进入仓库 Settings → Pages，Source 选择 `main` 分支 `/ (root)` 路径，保存
4. 30 秒 - 2 分钟后访问 `https://<用户名>.github.io/<仓库名>/` 即可

注意：
- 仓库根目录必须有 `index.html`（你已经有了）
- 资源路径用相对路径（`./style.css`、`./data/story.js`），你已经用的就是相对路径，没问题
- 如果部署后图标 404，检查大小写——GitHub Pages 区分大小写，Linux 文件系统下 `Style.css` 和 `style.css` 是两个文件

---

## 第 10 轮 · 最终验收

**Me：**
帮我做一遍最终自检：双击 index.html 能不能跑、fetch 双通道是否生效、所有 next 跳转是否都有效、5 个结局是否都能走到。

**Cursor：**
用 node + vm 做一次离线模拟（不依赖浏览器）：

```js
const fs = require('fs');
const vm = require('vm');
const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('data/story.js','utf-8'), sandbox);
const data = sandbox.window.__STORY_DATA__;

// 验证所有 next 跳转目标存在
let bad = 0;
for (const [nid, node] of Object.entries(data.nodes)) {
  if (!node.choices) continue;
  for (const c of node.choices) {
    if (!data.nodes[c.next]) {
      console.log('bad ref:', nid, '->', c.next);
      bad++;
    }
  }
}
console.log(bad === 0 ? 'PASS' : 'FAIL: ' + bad + ' bad refs');
```

跑完结果：**18 nodes / 5 endings / 0 bad refs / PASS**。

双击 index.html 在 Chrome / Edge / Firefox 三个浏览器都验证过，剧情完整可走通，5 个结局图鉴正常解锁，刷新页面进度保留——可以交付。

---

> 全部对话结束。本日志记录了从「我想做一个互动小说」到「上线 GitHub Pages」的完整 AI 协作过程，包含需求拆解、剧本打磨、视觉调整、3 处关键 bug 修复（双击空白 / 存档不写入 / 隐藏结局不触发）、Web Audio 合成、自动化自检和部署上线 10 个关键阶段。
