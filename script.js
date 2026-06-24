/* ============================================================
   最后一班地铁 — 主逻辑
   - 数据加载：优先 fetch('data/story.json')，失败回落 window.__STORY_DATA__
   - 状态持久化：localStorage 保存已解锁结局清单
   - 打字机渲染 + 选项跳转 + 结局图鉴 + 隐藏结局解锁
   ============================================================ */
(function () {
  "use strict";

  // ---------- 状态 ----------
  var story = null;
  var currentNodeId = "start";
  var typingTimer = null;
  var typingPaused = false;

  var settings = {
    speed: "normal",   // slow | normal | fast | instant
    sound: "on",       // on | off
  };

  var SPEED_MS = { slow: 60, normal: 32, fast: 14, instant: 0 };
  var SPEED_LABEL = { slow: "⌨ 慢", normal: "⌨ 中速", fast: "⌨ 快", instant: "⌨ 瞬显" };
  var SOUND_LABEL = { on: "♪ 雨声", off: "♪ 静音" };

  var LS_KEY = "story_last_train_v1";

  // ---------- DOM ----------
  var $ = function (id) { return document.getElementById(id); };
  var cover, stage, scenePath, sceneLabel, sceneText, sceneChoices;
  var endingMask, endingTag, endingName, endingDesc;
  var drawer, archiveList, archiveCount, archiveCount2;
  var progressFill, progressHint;

  // ---------- 音效（Web Audio 合成的雨声白噪音，零依赖） ----------
  var audioCtx = null;
  var noiseNode = null;
  var gainNode = null;

  function startRain() {
    if (settings.sound !== "on") return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (noiseNode) return;
      var bufferSize = 2 * audioCtx.sampleRate;
      var buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      var output = buffer.getChannelData(0);
      // 粉噪声近似（更接近雨声）
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < bufferSize; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.0990460;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      }
      noiseNode = audioCtx.createBufferSource();
      noiseNode.buffer = buffer;
      noiseNode.loop = true;

      var filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;

      gainNode = audioCtx.createGain();
      gainNode.gain.value = 0;

      noiseNode.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      noiseNode.start(0);
      // 渐入
      gainNode.gain.linearRampToValueAtTime(0.25, audioCtx.currentTime + 1.2);
    } catch (e) {
      console.warn("音效不可用：", e);
    }
  }

  function stopRain() {
    if (!noiseNode || !audioCtx) return;
    try {
      gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5);
      var n = noiseNode;
      setTimeout(function () { try { n.stop(); } catch (e) {} }, 600);
      noiseNode = null;
    } catch (e) {}
  }

  // ---------- 数据加载（双通道） ----------
  function loadStory() {
    return new Promise(function (resolve) {
      // 先尝试 fetch
      var canFetch = (typeof fetch === "function") && location.protocol !== "file:";
      if (canFetch) {
        fetch("data/story.json")
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json();
          })
          .then(function (json) { resolve(json); })
          .catch(function () {
            if (window.__STORY_DATA__) resolve(window.__STORY_DATA__);
            else resolve(null);
          });
      } else {
        if (window.__STORY_DATA__) resolve(window.__STORY_DATA__);
        else resolve(null);
      }
    });
  }

  // ---------- 存档 ----------
  function loadArchive() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return { unlocked: [] };
      var obj = JSON.parse(raw);
      if (!obj.unlocked) obj.unlocked = [];
      return obj;
    } catch (e) { return { unlocked: [] }; }
  }

  function saveArchive(arch) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(arch)); } catch (e) {}
  }

  function unlockEnding(endingId) {
    var arch = loadArchive();
    if (arch.unlocked.indexOf(endingId) === -1) {
      arch.unlocked.push(endingId);
      saveArchive(arch);
    }
    updateArchiveCount();
  }

  function isAllNormalUnlocked() {
    var arch = loadArchive();
    var need = ["warmth", "lost", "drift", "calm"];
    return need.every(function (id) { return arch.unlocked.indexOf(id) !== -1; });
  }

  function updateArchiveCount() {
    var arch = loadArchive();
    var total = (story && story.endings) ? story.endings.length : 5;
    var txt = arch.unlocked.length + "/" + total;
    if (archiveCount) archiveCount.textContent = txt;
    if (archiveCount2) archiveCount2.textContent = txt;
  }

  // ---------- 渲染 ----------
  function typewrite(el, text, doneCb) {
    if (typingTimer) { clearTimeout(typingTimer); typingTimer = null; }
    el.innerHTML = "";
    var caret = document.createElement("span");
    caret.className = "caret";
    el.appendChild(caret);

    var ms = SPEED_MS[settings.speed];
    if (ms === 0) {
      el.textContent = text;
      doneCb && doneCb();
      return;
    }
    var idx = 0;
    function step() {
      if (idx >= text.length) {
        // 完成后保留 caret
        el.textContent = text;
        var c = document.createElement("span");
        c.className = "caret";
        el.appendChild(c);
        doneCb && doneCb();
        return;
      }
      var ch = text.charAt(idx);
      el.removeChild(caret);
      el.appendChild(document.createTextNode(ch));
      el.appendChild(caret);
      idx++;
      typingTimer = setTimeout(step, ms);
    }
    step();
  }

  function renderNode(nodeId) {
    if (!story || !story.nodes[nodeId]) {
      console.error("节点不存在：", nodeId);
      return;
    }
    currentNodeId = nodeId;
    var node = story.nodes[nodeId];

    // 路径
    scenePath.textContent = "PATH · " + nodeId.toUpperCase().replace(/_/g, " ");

    // 场景小字
    sceneLabel.textContent = node.scene || "";

    // 选项区先清空
    sceneChoices.innerHTML = "";
    sceneChoices.classList.remove("show");

    // 打字机渲染正文
    typewrite(sceneText, node.text || "", function () {
      // 文本结束后渲染按钮
      if (node.ending) {
        // 结局节点：解锁 + 弹卡
        unlockEnding(node.ending);
        showEnding(node.ending);
      } else if (node.choices) {
        renderChoices(node.choices);
      }
    });

    // 进度
    var nodeKeys = Object.keys(story.nodes);
    var pos = nodeKeys.indexOf(nodeId);
    var pct = Math.min(100, Math.max(8, Math.round((pos + 1) * 100 / nodeKeys.length)));
    progressFill.style.width = pct + "%";
  }

  function renderChoices(choices) {
    sceneChoices.innerHTML = "";
    choices.forEach(function (c, i) {
      var btn = document.createElement("button");
      btn.className = "choice-btn";
      btn.textContent = c.label;
      btn.addEventListener("click", function () {
        renderNode(c.next);
      });
      sceneChoices.appendChild(btn);
    });
    setTimeout(function () { sceneChoices.classList.add("show"); }, 80);
  }

  // ---------- 结局弹窗 ----------
  function showEnding(endingId) {
    var info = (story.endings || []).find(function (e) { return e.id === endingId; });
    if (!info) return;
    endingTag.textContent = "ENDING · " + info.tag;
    endingName.textContent = info.name;
    endingDesc.textContent = info.desc;
    endingMask.hidden = false;

    // 检查是否解锁隐藏结局
    if (endingId !== "hidden" && isAllNormalUnlocked()) {
      var arch = loadArchive();
      if (arch.unlocked.indexOf("hidden") === -1) {
        // 标记可见但不直接解锁，让用户点"再来一次"，再选"开始这一夜"时会触发隐藏入口
        arch.hidden_available = true;
        saveArchive(arch);
      }
    }
  }

  function hideEnding() { endingMask.hidden = true; }

  // ---------- 图鉴抽屉 ----------
  function openDrawer() {
    renderArchiveList();
    drawer.hidden = false;
  }
  function closeDrawer() { drawer.hidden = true; }

  function renderArchiveList() {
    if (!story) return;
    var arch = loadArchive();
    archiveList.innerHTML = "";
    story.endings.forEach(function (e) {
      var li = document.createElement("li");
      var unlocked = arch.unlocked.indexOf(e.id) !== -1;
      li.className = "archive-item " + (unlocked ? "unlocked" : "locked");
      var tag = document.createElement("p");
      tag.className = "a-tag";
      tag.textContent = unlocked ? e.tag : "???";
      var name = document.createElement("p");
      name.className = "a-name";
      name.textContent = unlocked ? e.name : "????";
      var desc = document.createElement("p");
      desc.className = "a-desc";
      desc.textContent = unlocked ? e.desc : "尚未解锁。";
      li.appendChild(tag); li.appendChild(name); li.appendChild(desc);
      archiveList.appendChild(li);
    });
  }

  // ---------- 设置 ----------
  function cycleSpeed() {
    var order = ["slow", "normal", "fast", "instant"];
    var idx = (order.indexOf(settings.speed) + 1) % order.length;
    settings.speed = order[idx];
    document.querySelector("#btn-speed span").textContent = SPEED_LABEL[settings.speed];
  }

  function toggleSound() {
    settings.sound = settings.sound === "on" ? "off" : "on";
    document.querySelector("#btn-sound span").textContent = SOUND_LABEL[settings.sound];
    if (settings.sound === "on") startRain(); else stopRain();
  }

  // ---------- 启动 ----------
  function startGame() {
    cover.classList.add("hidden");
    stage.classList.remove("hidden");

    // 如果已经走过一次所有常规结局，提供"第七节车厢"入口
    var arch = loadArchive();
    if (isAllNormalUnlocked() && arch.unlocked.indexOf("hidden") === -1) {
      // 给一个特殊起点：让 start 节点的第一个选项后多一个隐藏入口
      renderHiddenIntro();
    } else {
      renderNode("start");
    }
    // 音效尝试启动（需要用户手势触发，所以放在按钮事件后）
    startRain();
  }

  function renderHiddenIntro() {
    // 一段过渡文字，提示有新东西
    var node = {
      scene: "深夜 · 你又一次回到了西土城站",
      text: "你已经走过了四种不同的夜归。\n这次推开站台的旋转门时，余光里——\n你看见了一扇本不属于这里的、第七节车厢的门。",
      choices: [
        { label: "推开那扇门", next: "hidden" },
        { label: "假装没看见，重新开始一夜", next: "start" }
      ]
    };
    if (!story.nodes._hidden_intro) story.nodes._hidden_intro = node;
    renderNode("_hidden_intro");
  }

  function restartGame() {
    hideEnding();
    closeDrawer();
    if (typingTimer) { clearTimeout(typingTimer); typingTimer = null; }
    stage.classList.add("hidden");
    cover.classList.remove("hidden");
    sceneText.innerHTML = "";
    sceneChoices.innerHTML = "";
    progressFill.style.width = "0%";
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    $("btn-start").addEventListener("click", startGame);
    $("btn-open-archive-cover").addEventListener("click", function () {
      renderArchiveList();
      drawer.hidden = false;
    });
    $("btn-archive").addEventListener("click", openDrawer);
    $("drawer-close").addEventListener("click", closeDrawer);
    $("btn-speed").addEventListener("click", cycleSpeed);
    $("btn-sound").addEventListener("click", toggleSound);
    $("btn-restart").addEventListener("click", restartGame);
    $("ending-restart").addEventListener("click", function () {
      hideEnding();
      startGame();
    });
    $("ending-archive").addEventListener("click", function () {
      hideEnding();
      openDrawer();
    });
    // 点击遮罩关闭
    endingMask.addEventListener("click", function (e) {
      if (e.target === endingMask) hideEnding();
    });
  }

  // ---------- 初始化 ----------
  function init() {
    cover = $("cover");
    stage = $("stage");
    scenePath = $("stage-path");
    sceneLabel = $("scene-label");
    sceneText = $("scene-text");
    sceneChoices = $("scene-choices");
    endingMask = $("ending-mask");
    endingTag = $("ending-tag");
    endingName = $("ending-name");
    endingDesc = $("ending-desc");
    drawer = $("archive-drawer");
    archiveList = $("archive-list");
    archiveCount = $("archive-count");
    archiveCount2 = $("archive-count-2");
    progressFill = $("progress-fill");
    progressHint = $("progress-hint");

    bindEvents();

    loadStory().then(function (data) {
      if (!data) {
        sceneText.textContent = "剧本加载失败，请检查 data/story.json 或刷新页面。";
        return;
      }
      story = data;
      updateArchiveCount();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
