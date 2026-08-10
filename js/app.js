// ===== 日记本应用 - 阶段2：写日记功能 =====

(function () {
  "use strict";

  // 预设心情
  const MOODS = [
    { id: "happy",   emoji: "😄", label: "开心" },
    { id: "calm",    emoji: "😌", label: "平静" },
    { id: "sad",     emoji: "😢", label: "难过" },
    { id: "excited", emoji: "🤩", label: "兴奋" },
    { id: "angry",   emoji: "😠", label: "生气" },
    { id: "tired",   emoji: "😴", label: "疲惫" }
  ];

  // 图片数量上限（每天最多 5 张）
  const MAX_IMAGES = 5;

  // ---------- 状态 ----------
  let currentDate = null; // 当前正在查看/编辑的日期（init时初始化为今天）
  let selectedHour = null;   // 当前正在编辑的小时
  let selectedMood = null;   // 当前选中的心情
  let uploadedImages = [];   // 上传的图片(fileList)

  // ---------- 工具：格式化日期 ----------
  function todayString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // ============ 本地存储 (localStorage) ============
  const STORAGE_KEY = "diaryBookRecords";

  // 读取全部日记（对象：{ "date-hour": record }）
  function loadAllRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      console.error("读取日记失败", e);
      return {};
    }
  }

  // 保存全部日记到本地
  function persistRecords(records) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (e) {
      if (e.name === "QuotaExceededError") {
        alert("⚠️ 本地存储空间已满，无法保存更多内容。建议尝试删除部分旧日记或减少图片。");
      } else {
        console.error("保存日记失败", e);
      }
      return false;
    }
  }

  // 按 日期+小时 获取某篇日记
  function getRecord(date, hour) {
    const records = loadAllRecords();
    return records[`${date}-${hour}`] || null;
  }

  // 某个日期下已有日记的小时列表
  function getRecordHours(date) {
    const records = loadAllRecords();
    const prefix = `${date}-`;
    return Object.keys(records)
      .filter((k) => k.startsWith(prefix))
      .map((k) => Number(k.replace(prefix, "")));
  }

  // ---------- 图片压缩 ----------
  function compressImage(file, maxSize = 800, quality = 0.7) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          const scale = Math.min(1, maxSize / Math.max(width, height));
          width = Math.round(width * scale);
          height = Math.round(height * scale);

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve({ dataUrl, fileName: file.name });
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ---------- 生成 24 小时时间轴 ----------
  function buildTimeline() {
    const timeline = document.getElementById("timeline");
    timeline.innerHTML = "";

    // 当前日期已有记录的小时
    const today = currentDate;

    for (let hour = 0; hour < 24; hour++) {
      const node = document.createElement("div");
      node.className = "time-node";
      node.dataset.hour = hour;
      node.id = `time-${today}-${hour}`;

      const hourLabel = String(hour).padStart(2, "0");
      node.innerHTML = `
        <div class="hour">${hourLabel}:00</div>
        <span class="mood-dot"></span>
      `;

      // 若当天该小时已有日记，颜色标记
      const existing = getRecord(today, hour);
      if (existing && existing.mood) {
        node.querySelector(".mood-dot").style.background = moodColor(existing.mood);
      }

      node.addEventListener("click", () => openDiaryModal(hour));
      timeline.appendChild(node);
    }
  }

  // ---------- 打开写日记弹窗 ----------
  function openDiaryModal(hour) {
    const date = currentDate;

    // 若该日期该小时已有日记，则回显
    const existing = getRecord(date, hour);

    selectedHour = hour;
    selectedMood = existing ? existing.mood : null;
    uploadedImages = existing && existing.images ? [...existing.images] : [];

    // 设置顶部信息
    document.getElementById("recordDate").textContent = `📅 ${date}`;
    document.getElementById("recordHour").textContent = `🕐 ${String(hour).padStart(2, "0")}:00`;

    // 回显文字
    document.getElementById("diaryText").value = existing ? existing.text : "";

    // 渲染图片预览
    renderImagePreview();

    // 清空文件输入
    document.getElementById("imageInput").value = "";

    renderMoodOptions();
    showModal(true);
  }

  // ---------- 渲染心情选项 ----------
  function renderMoodOptions() {
    const container = document.getElementById("moodOptions");
    container.innerHTML = "";

    MOODS.forEach((mood) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mood-option";
      // 若已有选中心情，则高亮对应选项
      if (selectedMood === mood.id) btn.classList.add("selected");
      btn.dataset.moodId = mood.id;
      btn.title = mood.label;
      btn.textContent = mood.emoji;

      btn.addEventListener("click", () => {
        selectedMood = mood.id;
        // 更新选中态
        document.querySelectorAll(".mood-option").forEach((b) =>
          b.classList.remove("selected")
        );
        btn.classList.add("selected");
      });

      container.appendChild(btn);
    });
  }

  // ---------- 图片上传 + 预览 ----------
  function bindImageUpload() {
    const input = document.getElementById("imageInput");
    const addBtn = document.getElementById("btnAddImage");

    addBtn.addEventListener("click", () => {
      const remaining = MAX_IMAGES - uploadedImages.length;
      if (remaining <= 0) {
        alert(`最多只能上传 ${MAX_IMAGES} 张图片哦！`);
        return;
      }
      input.click();
    });

    input.addEventListener("change", async () => {
      const files = Array.from(input.files);
      input.value = "";

      for (const file of files) {
        if (uploadedImages.length >= MAX_IMAGES) {
          alert(`最多只能上传 ${MAX_IMAGES} 张图片，已自动截断。`);
          break;
        }
        const compressed = await compressImage(file);
        uploadedImages.push(compressed);
      }
      renderImagePreview();
    });
  }

  function renderImagePreview() {
    const preview = document.getElementById("imagePreview");
    preview.innerHTML = "";
    document.getElementById("imageCount").textContent = `${uploadedImages.length} / ${MAX_IMAGES}`;

    uploadedImages.forEach((img, idx) => {
      const item = document.createElement("div");
      item.className = "preview-item";

      const pImg = document.createElement("img");
      pImg.src = img.dataUrl;
      pImg.alt = img.fileName;

      const rmBtn = document.createElement("button");
      rmBtn.className = "preview-remove";
      rmBtn.textContent = "✕";
      rmBtn.addEventListener("click", () => {
        uploadedImages.splice(idx, 1);
        renderImagePreview();
      });

      item.appendChild(pImg);
      item.appendChild(rmBtn);
      preview.appendChild(item);
    });
  }

  // ---------- 日期栏显示 ----------
  function renderDateDisplay() {
    document.getElementById("currentDate").textContent = `📅 ${currentDate}`;
  }

  // ---------- 切换日期（offset 为 +1 或 -1） ----------
  function shiftDay(offset) {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + offset);
    currentDate = formatDate(d);
    renderDateDisplay();
    buildTimeline();
  }

  // 把 Date 对象格式化为 YYYY-MM-DD
  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // ---------- 弹窗开关 ----------
  function showModal(show) {
    const overlay = document.getElementById("diaryModal");
    overlay.classList.toggle("show", show);
  }

  // ---------- 保存日记 ----------
  function saveDiary() {
    const text = document.getElementById("diaryText").value.trim();

    // 校验：至少要有文字、心情或图片之一
    if (!text && !selectedMood && uploadedImages.length === 0) {
      alert("还没记录任何内容哦～至少写点什么或选择心情吧！");
      return;
    }

    const date = currentDate;
    const record = {
      date: date,
      hour: selectedHour,
      text: text,
      mood: selectedMood,
      images: uploadedImages
    };

    // 写入本地存储
    const records = loadAllRecords();
    records[`${date}-${selectedHour}`] = record;
    persistRecords(records);

    alert("✅ 日记已保存！");

    // 更新时间轴上对应时间点的圆点颜色
    applyMoodDot(date, selectedHour, selectedMood);

    showModal(false);
  }

  // 用心情颜色更新时间轴圆点
  function moodColor(moodId) {
    const map = {
      happy:   "#f4d03f",
      calm:    "#85c1e9",
      sad:     "#5d6d7e",
      excited: "#f1948a",
      angry:   "#e74c3c",
      tired:   "#bb8fce"
    };
    return map[moodId] || "#8a5a33";
  }

  function applyMoodDot(date, hour, moodId) {
    const node = document.getElementById(`time-${date}-${hour}`);
    if (!node) return;
    const dot = node.querySelector(".mood-dot");
    if (dot) {
      dot.style.background = moodColor(moodId);
    }
  }

  // ---------- 绑定弹窗按钮 ----------
  function bindModalActions() {
    document.getElementById("modalClose").addEventListener("click", () => showModal(false));
    document.getElementById("btnCancel").addEventListener("click", () => showModal(false));
    document.getElementById("btnSave").addEventListener("click", saveDiary);

    // 点击遮罩空白处关闭
    document.getElementById("diaryModal").addEventListener("click", (e) => {
      if (e.target.id === "diaryModal") showModal(false);
    });
  }

  // ---------- 打开日记本（封面 → 主书页） ----------
  function bindOpenBook() {
    document.getElementById("openBookBtn").addEventListener("click", () => {
      const pages = document.querySelectorAll(".pages-container");
      for (let i = 0; i < pages.length; i++) {
        pages[i].classList.remove("active-page");
      }
      document.querySelector(".page-1").classList.add("active-page");
    });
  }

  // ---------- 书签切换功能页 ----------
  function bindBookmarks() {
    const bookmarks = document.querySelectorAll(".bookmark");
    bookmarks.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.target;
        bookmarks.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(".sheet").forEach((s) => s.classList.remove("active"));
        document.getElementById(target).classList.add("active");

        // 切到情绪日历页时重新渲染，确保最新数据
        if (target === "calendar" && typeof renderCalendar === "function") {
          renderCalendar();
        }
      });
    });
  }

  // ---------- 启动 ----------
  function init() {
    currentDate = todayString(); // 默认显示今天
    renderDateDisplay();
    buildTimeline();
    bindDateNav();
    bindModalActions();
    bindImageUpload();
    bindOpenBook();
    bindBookmarks();
    initCalendar();
    initSummary();
    initSearch();
    initBackup();
  }

  // ---------- 绑定日期切换箭头 ----------
  function bindDateNav() {
    document.getElementById("prevDay").addEventListener("click", () => shiftDay(-1));
    document.getElementById("nextDay").addEventListener("click", () => shiftDay(1));
  }

  // =========================================================
  // 情绪日历
  // =========================================================
  let calView = "week";                 // "week" | "month"
  let calAnchor = null;                 // Date 对象：周视图=该周内某天；月视图=该月内某天

  // 获取某天的心情：优先用"每日总体心情"(总结)，否则取当天最早有心情那条
  function getDayMood(date) {
    // 1) 优先取该日期总结里的总体心情
    const sum = getSummary(date);
    if (sum && sum.mood) return sum.mood;

    // 2) 回退：取当天最早有心情的日记
    const records = loadAllRecords();
    const prefix = `${date}-`;
    const hours = Object.keys(records)
      .filter((k) => k.startsWith(prefix) && records[k].mood)
      .sort();
    if (hours.length === 0) return null;
    return records[hours[0]].mood;
  }

  // 根据 mood id 取 emoji
  function moodEmoji(moodId) {
    const m = MOODS.find((x) => x.id === moodId);
    return m ? m.emoji : "";
  }

  // 渲染图例
  function renderCalendarLegend() {
    const legend = document.getElementById("calLegend");
    legend.innerHTML = "";
    MOODS.forEach((mood) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      item.innerHTML =
        `<span class="legend-swatch" style="background:${moodColor(mood.id)}"></span>` +
        `${mood.emoji} ${mood.label}`;
      legend.appendChild(item);
    });
  }

  // 星期表头
  const WEEK_HEAD = ["一", "二", "三", "四", "五", "六", "日"];

  // ---------- 渲染周视图 ----------
  function renderWeekView() {
    const weekEl = document.getElementById("calWeek");
    weekEl.style.display = "grid";
    document.getElementById("calMonth").style.display = "none";
    weekEl.innerHTML = "";

    // 锚点所在周的周一
    const monday = new Date(calAnchor);
    const dow = (monday.getDay() + 6) % 7; // 0=周一...6=周日
    monday.setDate(monday.getDate() - dow);

    // 表头
    WEEK_HEAD.forEach((name) => {
      const h = document.createElement("div");
      h.className = "cal-day-head";
      h.textContent = name;
      weekEl.appendChild(h);
    });

    // 7 天
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dateStr = formatDate(d);
      const mood = getDayMood(dateStr);

      const cell = document.createElement("div");
      cell.className = "cal-cell";
      cell.innerHTML = `
        <div class="cal-day-num">${d.getDate()}</div>
        <div class="cal-day-mood">${mood ? moodEmoji(mood) : ""}</div>
      `;
      if (mood) cell.style.background = moodColor(mood);
      weekEl.appendChild(cell);
    }

    document.getElementById("calTitle").textContent =
      `${monday.getMonth() + 1}月`;
  }

  // ---------- 渲染月视图 ----------
  function renderMonthView() {
    const monthEl = document.getElementById("calMonth");
    monthEl.style.display = "grid";
    document.getElementById("calWeek").style.display = "none";
    monthEl.innerHTML = "";

    const y = calAnchor.getFullYear();
    const m = calAnchor.getMonth();
    const firstDay = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    // 1号前面空的格子（周一为首列）
    const lead = (firstDay.getDay() + 6) % 7;

    // 表头
    WEEK_HEAD.forEach((name) => {
      const h = document.createElement("div");
      h.className = "cal-day-head";
      h.textContent = name;
      monthEl.appendChild(h);
    });

    // 月初空位
    for (let i = 0; i < lead; i++) {
      const empty = document.createElement("div");
      empty.className = "cal-cell empty";
      monthEl.appendChild(empty);
    }

    // 当月每天
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(y, m, day);
      const dateStr = formatDate(d);
      const mood = getDayMood(dateStr);

      const cell = document.createElement("div");
      cell.className = "cal-cell";
      cell.innerHTML = `
        <div class="cal-day-num">${day}</div>
        <div class="cal-day-mood">${mood ? moodEmoji(mood) : ""}</div>
      `;
      if (mood) cell.style.background = moodColor(mood);
      monthEl.appendChild(cell);
    }

    document.getElementById("calTitle").textContent = `${y}年 ${m + 1}月`;
  }

  // ---------- 渲染当前视图 ----------
  function renderCalendar() {
    if (calView === "week") renderWeekView();
    else renderMonthView();
  }

  // ---------- 翻页（offset = -1 或 +1） ----------
  function shiftCalendar(offset) {
    if (calView === "week") {
      calAnchor.setDate(calAnchor.getDate() + offset * 7);
    } else {
      calAnchor.setMonth(calAnchor.getMonth() + offset);
    }
    renderCalendar();
  }

  // ---------- 初始化情绪日历 ----------
  function initCalendar() {
    calAnchor = new Date(); // 从本周/本月开始
    renderCalendarLegend();
    renderCalendar();

    // 周/月 切换
    document.querySelectorAll(".cal-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".cal-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        calView = tab.dataset.view;
        calAnchor = new Date();
        renderCalendar();
      });
    });

    // 翻页
    document.getElementById("calPrev").addEventListener("click", () => shiftCalendar(-1));
    document.getElementById("calNext").addEventListener("click", () => shiftCalendar(1));
  }

  // =========================================================
  // 每日总结拼贴 + 每日总体情绪
  // =========================================================
  const SUMMARY_KEY = "diaryBookSummaries";
  let sumDate = null;     // 总结页当前查看的日期
  let sumMood = null;     // 总结页选中的总体心情

  // --- 总结存储 ---
  function loadSummaries() {
    try {
      const raw = localStorage.getItem(SUMMARY_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }
  function persistSummaries(data) {
    try {
      localStorage.setItem(SUMMARY_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      if (e.name === "QuotaExceededError") {
        alert("⚠️ 本地存储空间已满，无法保存总结。");
      }
      return false;
    }
  }
  function getSummary(date) {
    return loadSummaries()[date] || null;
  }

  // --- 收集当天所有日记里的图片 ---
  function collectDayImages(date) {
    const records = loadAllRecords();
    const prefix = `${date}-`;
    const images = [];
    Object.keys(records)
      .filter((k) => k.startsWith(prefix))
      .sort()
      .forEach((k) => {
        const rec = records[k];
        if (rec.images && rec.images.length) {
          rec.images.forEach((img) => images.push(img));
        }
      });
    return images;
  }

  // --- 渲染总结页的总心情选择器 ---
  function renderSumMoodOptions() {
    const container = document.getElementById("sumMoodOptions");
    container.innerHTML = "";
    MOODS.forEach((mood) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mood-option";
      if (sumMood === mood.id) btn.classList.add("selected");
      btn.dataset.moodId = mood.id;
      btn.title = mood.label;
      btn.textContent = mood.emoji;
      btn.addEventListener("click", () => {
        sumMood = mood.id;
        document.querySelectorAll("#sumMoodOptions .mood-option").forEach((b) =>
          b.classList.remove("selected")
        );
        btn.classList.add("selected");
      });
      container.appendChild(btn);
    });
  }

  // --- 总结页日期显示 ---
  function renderSumDateDisplay() {
    document.getElementById("sumDate").textContent = `📅 ${sumDate}`;
  }

  // --- 切换总结页日期，并回显当天已存的总结 ---
  function shiftSumDate(offset) {
    const d = new Date(sumDate);
    d.setDate(d.getDate() + offset);
    sumDate = formatDate(d);
    loadSummaryInput();
  }

  // --- 根据当前 sumDate 回显已存总结/清空 ---
  function loadSummaryInput() {
    renderSumDateDisplay();
    const existing = getSummary(sumDate);
    sumMood = existing ? existing.mood : null;
    document.getElementById("sumSummary").value = existing ? existing.summary : "";
    renderSumMoodOptions();
    renderCollageForCurrentDate();
  }

  // --- 渲染该日期已生成的拼贴卡片（若有） ---
  function renderCollageForCurrentDate() {
    const existing = getSummary(sumDate);
    renderCollage(existing);
  }

  // --- 生成并保存拼贴 ---
  function generateCollage() {
    const summary = document.getElementById("sumSummary").value.trim();
    if (!sumMood && !summary) {
      alert("请先选择总体心情或填写摘要哦～");
      return;
    }

    const record = {
      date: sumDate,
      mood: sumMood,
      summary: summary,
      images: collectDayImages(sumDate) // 自动收集当天日记图片
    };

    const all = loadSummaries();
    all[sumDate] = record;
    persistSummaries(all);

    alert("✅ 每日总结拼贴已生成！");
    renderCollage(record);
  }

  // --- 渲染拼贴卡片 ---
  function renderCollage(record) {
    const area = document.getElementById("collageArea");
    if (!record) {
      area.innerHTML = `
        <div class="collage-empty">📭 这一天还没有生成总结拼贴</div>`;
      return;
    }

    // 图片网格（按数量自适应排版，最多展示 5 张）
    let gridHtml = "";
    const imgs = (record.images || []).slice(0, 5);
    if (imgs.length) {
      let countClass = `count-${imgs.length}`;
      if (imgs.length > 5) countClass = "count-more"; // 理论上 5 张封顶
      let items = "";
      imgs.forEach((img) => {
        items += `<img src="${img.dataUrl}" alt="${img.fileName || "图片"}">`;
      });
      gridHtml = `<div class="collage-grid ${countClass}">${items}</div>`;
    }

    // 心情
    const moodEmojiHtml = record.mood ? moodEmoji(record.mood) : "";
    const moodLabelHtml = record.mood ? (MOODS.find(m => m.id === record.mood) || {}).label || "" : "";

    area.innerHTML = `
      <div class="collage-card">
        <div class="collage-date">🎀 ${record.date}</div>
        ${
          record.mood
            ? `<div class="collage-mood-row">
                 <span class="collage-mood-emoji">${moodEmojiHtml}</span>
                 <span class="collage-mood-label">${moodLabelHtml}</span>
               </div>`
            : ""
        }
        ${gridHtml}
        ${record.summary ? `<div class="collage-summary">💬 ${record.summary}</div>` : ""}
      </div>
      <div class="collage-actions">
        <button class="btn-export" id="btnExportCollage">💾 导出为图片</button>
      </div>`;

    // 绑定导出按钮
    const exportBtn = area.querySelector("#btnExportCollage");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => exportCollageImage(record));
    }
  }

  // 加载一张图片（用 dataUrl）
  function loadImg(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // 把文字按宽度换行
  function wrapText(ctx, text, maxWidth) {
    const lines = [];
    let line = "";
    for (let ch of String(text)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  // 导出拼贴卡片为 PNG 图片
  async function exportCollageImage(record) {
    if (!record) return;

    const btn = document.getElementById("btnExportCollage");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ 生成中…";
    }

    try {
      const W = 800;
      const PAD = 40;
      const gap = 16;
      const contentW = W - PAD * 2;

      const mo = record.mood ? (MOODS.find((m) => m.id === record.mood) || null) : null;
      const imgs = (record.images || []).slice(0, 5);
      const n = imgs.length;

      // ---- 排版参数 ----
      const dateH = 80;                                  // 日期标题区高度
      const moodH = mo ? 110 : 0;                        // 心情区高度
      const cols = n === 0 ? 1 : (n === 1 ? 1 : (n === 3 ? 3 : 2));
      const colW = (contentW - gap * (cols - 1)) / cols;
      const baseH = n === 1 ? contentW * 0.5625 : colW * 0.75; // 每格高（4:3）
      const wideH = contentW * 0.375;                           // 5张时最后一张通栏高
      const rowsCount = n === 0 ? 0 : Math.ceil(n / cols);

      // 图片区起始位置
      const imgStartY = PAD + dateH + moodH + gap;
      // 图片区总高
      let imgTotalH = 0;
      for (let r = 0; r < rowsCount; r++) {
        imgTotalH += ((n === 5 && r === rowsCount - 1) ? wideH : baseH) + gap;
      }
      const summaryTop = imgStartY + imgTotalH;

      // ---- 摘要换行测量 ----
      const canvas = document.createElement("canvas");
      canvas.width = W;
      const ctx = canvas.getContext("2d");
      const bodyFont = "28px 'Courier New', 'PingFang SC', 'Microsoft YaHei', monospace";
      const titleFont = "bold 26px 'Courier New', 'PingFang SC', 'Microsoft YaHei', monospace";
      ctx.font = bodyFont;
      const summaryLines = record.summary ? wrapText(ctx, record.summary, contentW - 40) : [];
      const summaryBoxH = summaryLines.length ? (summaryLines.length * 36 + 72) : 0;

      // 总高
      const H = summaryTop + summaryBoxH + PAD;
      canvas.height = H;

      // ---- 绘制：背景 ----
      ctx.fillStyle = "#f1e2c0";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#34200f";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);

      // ---- 日期标题 ----
      ctx.textAlign = "center";
      ctx.fillStyle = "#34200f";
      ctx.font = titleFont;
      ctx.fillText(`🎀 ${record.date}`, W / 2, PAD + 42);
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PAD + 10, PAD + 60);
      ctx.lineTo(W - PAD - 10, PAD + 60);
      ctx.stroke();
      ctx.setLineDash([]);

      // ---- 心情 ----
      if (mo) {
        ctx.font = "58px 'Courier New', 'PingFang SC', 'Microsoft YaHei', monospace";
        ctx.fillText(mo.emoji, W / 2, PAD + dateH + 46);
        ctx.font = "bold 30px 'Courier New', 'PingFang SC', 'Microsoft YaHei', monospace";
        ctx.fillText(`今日心情 · ${mo.label}`, W / 2, PAD + dateH + 92);
      }

      // ---- 图片网格（cover 绘制） ----
      if (n > 0) {
        const imgObjs = await Promise.all(imgs.map((im) => loadImg(im.dataUrl)));
        let yy = imgStartY;
        for (let r = 0; r < rowsCount; r++) {
          const isWideRow = (n === 5 && r === rowsCount - 1);
          const rowH = isWideRow ? wideH : baseH;
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            if (idx >= n) break;
            const isWide = (n === 5 && idx === n - 1);
            const w = isWide ? contentW : colW;
            const h = isWide ? wideH : rowH;
            const x = PAD + c * (colW + gap);
            const img = imgObjs[idx];
            ctx.strokeStyle = "#34200f";
            ctx.lineWidth = 4;
            if (img) {
              const ir = img.width / img.height;
              const cr = w / h;
              let sx, sy, sw, sh;
              if (ir > cr) {
                sh = img.height; sw = img.height * cr; sx = (img.width - sw) / 2; sy = 0;
              } else {
                sw = img.width; sh = img.width / cr; sy = (img.height - sh) / 2; sx = 0;
              }
              ctx.drawImage(img, sx, sy, sw, sh, x, yy, w, h);
            } else {
              ctx.fillStyle = "#8a5a33";
              ctx.fillRect(x, yy, w, h);
            }
            ctx.strokeRect(x, yy, w, h);
          }
          yy += rowH + gap;
        }
      }

      // ---- 摘要 ----
      if (summaryLines.length) {
        ctx.fillStyle = "#fffdf4";
        ctx.fillRect(PAD, summaryTop, contentW, summaryBoxH);
        ctx.strokeStyle = "#34200f";
        ctx.lineWidth = 3;
        ctx.strokeRect(PAD, summaryTop, contentW, summaryBoxH);
        ctx.textAlign = "left";
        ctx.fillStyle = "#34200f";
        ctx.font = "bold 24px 'Courier New', 'PingFang SC', 'Microsoft YaHei', monospace";
        ctx.fillText("💬 今日总结", PAD + 16, summaryTop + 34);
        ctx.font = bodyFont;
        summaryLines.forEach((line, i) => {
          ctx.fillText(line, PAD + 16, summaryTop + 80 + i * 36);
        });
      }

      // ---- 导出 PNG ----
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `拼贴-${record.date}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      alert("✅ 拼贴图片已导出！");
    } catch (err) {
      console.error(err);
      alert("❌ 导出失败");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "💾 导出为图片";
      }
    }
  }

  // --- 初始化总结页 ---
  function initSummary() {
    sumDate = todayString();
    renderSumDateDisplay();
    loadSummaryInput();

    document.getElementById("sumPrev").addEventListener("click", () => shiftSumDate(-1));
    document.getElementById("sumNext").addEventListener("click", () => shiftSumDate(1));
    document.getElementById("btnGenSummary").addEventListener("click", generateCollage);
  }

  // =========================================================
  // 搜索日记
  // =========================================================
  let searchMood = null; // 当前搜索的心情筛选

  // 渲染心情筛选按钮
  function renderSearchMoods() {
    const container = document.getElementById("searchMoods");
    container.innerHTML = "";
    MOODS.forEach((mood) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mood-option";
      if (searchMood === mood.id) btn.classList.add("selected");
      btn.dataset.moodId = mood.id;
      btn.title = mood.label;
      btn.textContent = mood.emoji;
      btn.addEventListener("click", () => {
        // 再次点击同一心情则取消筛选
        searchMood = searchMood === mood.id ? null : mood.id;
        renderSearchMoods();
        searchDiary();
      });
      container.appendChild(btn);
    });
  }

  // 执行搜索并渲染结果
  function searchDiary() {
    const keyword = document.getElementById("searchInput").value.trim().toLowerCase();
    const records = loadAllRecords();

    // 收集所有日记
    const items = Object.keys(records)
      .map((key) => {
        const rec = records[key];
        return { date: rec.date, hour: rec.hour, rec };
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.hour - b.hour;
      });

    // 筛选：关键字（支持时间） + 心情
    let results = items;

    // 若含 "X点" 形式，则按小时搜索（如 "5点"→05:00，"15点"→15:00）
    const hourMatch = keyword.match(/(\d{1,2})\s*点/);
    if (hourMatch) {
      const h = parseInt(hourMatch[1], 10);
      if (h >= 0 && h <= 23) {
        results = results.filter((it) => it.rec.hour === h);
      }
    } else if (keyword) {
      // 否则按文字内容搜索
      results = results.filter((it) =>
        (it.rec.text || "").toLowerCase().includes(keyword)
      );
    }

    if (searchMood) {
      results = results.filter((it) => it.rec.mood === searchMood);
    }

    const countEl = document.getElementById("searchCount");
    const listEl = document.getElementById("searchResults");

    if (results.length === 0) {
      countEl.textContent = "";
      listEl.innerHTML = `<div class="search-empty">🔍 没有找到匹配的日记</div>`;
      return;
    }

    countEl.textContent = `共找到 ${results.length} 篇日记`;

    listEl.innerHTML = "";
    results.forEach((it) => {
      const rec = it.rec;
      const moodEmojiEl = rec.mood ? moodEmoji(rec.mood) : "";

      // 图片缩略
      let thumbsHtml = "";
      if (rec.images && rec.images.length) {
        let imgs = "";
        rec.images.slice(0, 5).forEach((img) => {
          imgs += `<img src="${img.dataUrl}" alt="">`;
        });
        thumbsHtml = `<div class="search-result-thumbs">${imgs}</div>`;
      }

      const item = document.createElement("div");
      item.className = "search-result-item";
      item.innerHTML = `
        <div class="search-result-head">
          <span class="search-result-time">📅 ${rec.date} ${String(rec.hour).padStart(2, "0")}:00</span>
          <span class="search-result-mood">${moodEmojiEl}</span>
        </div>
        <div class="search-result-text">${rec.text || "(无文字)"}</div>
        ${thumbsHtml}
      `;

      item.addEventListener("click", () => {
        // 打开该日记：把日记页的日期切到记录日期并打开弹窗
        openDiaryFor(it.date, it.hour);
      });

      listEl.appendChild(item);
    });
  }

  // 打开指定日期+小时的日记（回显到写日记弹窗）
  function openDiaryFor(date, hour) {
    currentDate = date;
    renderDateDisplay();
    buildTimeline();
    openDiaryModal(hour);
  }

  // 初始化搜索页
  function initSearch() {
    renderSearchMoods();

    const btn = document.getElementById("btnSearch");
    const input = document.getElementById("searchInput");

    btn.addEventListener("click", searchDiary);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") searchDiary();
    });

    document.getElementById("btnClearMood").addEventListener("click", () => {
      searchMood = null;
      renderSearchMoods();
      searchDiary();
    });
  }

  // =========================================================
  // 数据备份（导出 / 导入）
  // =========================================================

  // 导出：把日记与总结打包成 JSON 文件下载
  function exportBackup() {
    const data = {
      app: "diaryBook",
      version: 1,
      exportedAt: new Date().toISOString(),
      records: loadAllRecords(),
      summaries: loadSummaries()
    };

    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `日记本备份-${todayString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert("✅ 已导出备份文件！");
  }

  // 导入：读取备份 JSON 并覆盖写入
  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.app !== "diaryBook") {
          alert("⚠️ 这不是一个有效的日记本备份文件。");
          return;
        }
        if (!confirm("导入将覆盖当前全部日记和总结，确定继续吗？")) {
          return;
        }
        // 写入
        if (data.records && typeof data.records === "object") {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data.records));
        }
        if (data.summaries && typeof data.summaries === "object") {
          localStorage.setItem(SUMMARY_KEY, JSON.stringify(data.summaries));
        }
        alert("✅ 数据恢复成功！正在刷新…");
        // 刷新界面
        location.reload();
      } catch (err) {
        alert("❌ 导入失败：文件格式不正确。");
        console.error(err);
      }
    };
    reader.readAsText(file);
  }

  // 初始化备份区
  function initBackup() {
    document.getElementById("btnExport").addEventListener("click", exportBackup);
    document.getElementById("importFile").addEventListener("change", (e) => {
      importBackup(e.target.files[0]);
      e.target.value = ""; // 允许重复选择同一文件
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
