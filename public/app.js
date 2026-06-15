const evidenceItems = ["山地丘陵", "坡地分布", "温暖湿润", "云雾较多", "植被覆盖较好", "生态环境优良"];
const matchPairs = {
  "山地丘陵地形": "适合发展山地茶园",
  "坡地分布": "有利于茶园排水，不易积水",
  "温暖湿润气候": "满足茶树喜温喜湿需求",
  "云雾较多": "有利于形成适宜小气候，促进茶叶品质形成",
  "植被覆盖较好": "有助于保持水土、改善生态环境",
  "生态环境优良": "有利于茶树健康生长和茶叶品质提升"
};
const multiItems = ["山地丘陵较多", "交通运输便利", "气候温暖湿润", "山地云雾较多", "城市市场广阔", "植被覆盖较好"];

const state = {
  role: "student",
  evidence: new Set(),
  multi: new Set(),
  matches: {},
  selectedInfluence: null
};

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

function createButton(className, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}

function setLoginRole(role) {
  state.role = role;
  $$(".role-btn").forEach(button => button.classList.toggle("active", button.dataset.role === role));
  $("#studentLoginFields").classList.toggle("hidden", role !== "student");
  $("#teacherLoginFields").classList.toggle("hidden", role !== "teacher");
}

async function login() {
  if (state.role === "teacher") {
    try {
      const response = await fetch("/api/teacher-login", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ password: $("#teacherPassword").value.trim() })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "教师登录失败");
      localStorage.setItem("yanzikeSession", JSON.stringify({ role: "teacher", token: result.token }));
      openApp("teacher");
    } catch (error) {
      alert(error.message);
    }
    return;
  }

  const name = $("#loginName").value.trim();
  const group = $("#loginGroup").value.trim();
  if (!name || !group) {
    alert("请填写姓名和小组后进入课堂。");
    return;
  }
  localStorage.setItem("yanzikeSession", JSON.stringify({ role: "student", name, group }));
  $("#studentName").value = name;
  $("#studentGroup").value = group;
  openApp("student");
}

function openApp(role) {
  $("#loginScreen").classList.add("hidden");
  $("#appShell").classList.remove("hidden");
  const isTeacher = role === "teacher";
  $(".mode-tabs").classList.toggle("teacher-only", isTeacher);
  switchView(isTeacher ? "teacher" : "student");
}

function restoreSession() {
  try {
    const session = JSON.parse(localStorage.getItem("yanzikeSession") || "null");
    if (!session) return;
    if (session.role === "teacher" && session.token) {
      openApp("teacher");
    } else {
      $("#studentName").value = session.name || "";
      $("#studentGroup").value = session.group || "";
      $("#loginName").value = session.name || "";
      $("#loginGroup").value = session.group || "";
      openApp("student");
    }
  } catch {
    localStorage.removeItem("yanzikeSession");
  }
}

function logout() {
  localStorage.removeItem("yanzikeSession");
  $("#appShell").classList.add("hidden");
  $("#loginScreen").classList.remove("hidden");
  $("#teacherPassword").value = "";
}

async function loadNetworkInfo() {
  const box = $("#networkLinks");
  try {
    const response = await fetch("/api/network-info");
    const info = await response.json();
    const urls = info.publicMode
      ? [{ label: "公网", url: info.currentUrl }]
      : [
          { label: "本机", url: info.localUrl },
          ...(info.addresses || []).map(item => ({ label: item.name, url: item.url }))
        ];
    const unique = urls.filter((item, index, arr) => arr.findIndex(other => other.url === item.url) === index);
    box.innerHTML = unique.map(item => `
      <div class="network-link">
        <span>${escapeHtml(item.label)}</span>
        <code>${escapeHtml(item.url)}</code>
        <button type="button" class="copy-link" data-url="${escapeHtml(item.url)}">复制</button>
      </div>
    `).join("");
    $$(".copy-link").forEach(button => {
      button.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(button.dataset.url);
          button.textContent = "已复制";
        } catch {
          alert(button.dataset.url);
        }
      });
    });
  } catch {
    box.textContent = "课堂地址读取失败，请在教师电脑上运行 ipconfig 查看 IPv4 地址。";
  }
}

function renderEvidence() {
  const box = $("#evidenceOptions");
  box.innerHTML = "";
  evidenceItems.forEach(item => {
    const button = createButton("chip", item);
    button.addEventListener("click", () => {
      if (state.evidence.has(item)) state.evidence.delete(item);
      else state.evidence.add(item);
      button.classList.toggle("selected", state.evidence.has(item));
      updateProgress();
    });
    box.appendChild(button);
  });
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function renderMatching() {
  const conditionList = $("#conditionList");
  const pool = $("#influencePool");
  conditionList.innerHTML = "";
  pool.innerHTML = "";

  Object.keys(matchPairs).forEach(condition => {
    const row = document.createElement("div");
    row.className = "drop-row";
    row.dataset.condition = condition;

    const name = document.createElement("div");
    name.className = "condition-name";
    name.textContent = condition;

    const zone = document.createElement("div");
    zone.className = "drop-zone";
    zone.textContent = "放到这里";
    zone.addEventListener("dragover", event => {
      event.preventDefault();
      row.classList.add("active");
    });
    zone.addEventListener("dragleave", () => row.classList.remove("active"));
    zone.addEventListener("drop", event => {
      event.preventDefault();
      row.classList.remove("active");
      placeInfluence(condition, event.dataTransfer.getData("text/plain"));
    });
    zone.addEventListener("click", () => {
      if (state.selectedInfluence) placeInfluence(condition, state.selectedInfluence);
    });

    row.append(name, zone);
    conditionList.appendChild(row);
  });

  shuffle(Object.values(matchPairs)).forEach(text => pool.appendChild(makeInfluence(text)));
}

function makeInfluence(text) {
  const button = createButton("influence", text);
  button.draggable = true;
  button.dataset.value = text;
  button.addEventListener("dragstart", event => {
    event.dataTransfer.setData("text/plain", text);
  });
  button.addEventListener("click", () => {
    state.selectedInfluence = state.selectedInfluence === text ? null : text;
    $$(".influence").forEach(item => item.classList.toggle("selected", item.dataset.value === state.selectedInfluence));
  });
  return button;
}

function placeInfluence(condition, influence) {
  if (!influence) return;
  Object.entries(state.matches).forEach(([key, value]) => {
    if (value === influence) delete state.matches[key];
  });
  state.matches[condition] = influence;
  state.selectedInfluence = null;
  redrawPlacedInfluences();
  updateProgress();
}

function redrawPlacedInfluences() {
  $$(".drop-zone").forEach(zone => {
    zone.innerHTML = "";
    zone.textContent = "放到这里";
  });
  $("#influencePool").innerHTML = "";

  const used = new Set(Object.values(state.matches));
  Object.entries(state.matches).forEach(([condition, influence]) => {
    const zone = document.querySelector(`[data-condition="${condition}"] .drop-zone`);
    if (zone) {
      zone.textContent = "";
      zone.appendChild(makeInfluence(influence));
    }
  });

  Object.values(matchPairs).forEach(influence => {
    if (!used.has(influence)) $("#influencePool").appendChild(makeInfluence(influence));
  });
  $$(".influence").forEach(item => item.classList.remove("selected"));
}

function renderMulti() {
  const box = $("#multiOptions");
  box.innerHTML = "";
  multiItems.forEach(item => {
    const button = createButton("choice", item);
    button.addEventListener("click", () => {
      if (state.multi.has(item)) state.multi.delete(item);
      else state.multi.add(item);
      button.classList.toggle("selected", state.multi.has(item));
      updateProgress();
    });
    box.appendChild(button);
  });
}

function updateProgress() {
  const tasks = [
    state.evidence.size > 0,
    Object.keys(state.matches).length === Object.keys(matchPairs).length,
    state.multi.size > 0,
    $("#openAnswer").value.trim().length >= 20
  ];
  const done = tasks.filter(Boolean).length;
  $("#progressText").textContent = `${done}/4`;
  $("#progressBar").style.width = `${(done / 4) * 100}%`;
}

function payload() {
  return {
    name: $("#studentName").value.trim(),
    group: $("#studentGroup").value.trim(),
    evidence: [...state.evidence],
    matches: state.matches,
    multi: [...state.multi],
    openAnswer: $("#openAnswer").value.trim()
  };
}

async function submitWork() {
  const data = payload();
  if (!data.name || !data.group) {
    alert("请先填写姓名和小组。");
    return;
  }
  if (data.openAnswer.length < 20) {
    alert("开放题请至少写一段较完整的话。");
    return;
  }
  $("#submitBtn").disabled = true;
  $("#submitBtn").textContent = "正在评价...";
  try {
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "提交失败");
    renderFeedback(result.record);
  } catch (error) {
    alert(error.message);
  } finally {
    $("#submitBtn").disabled = false;
    $("#submitBtn").textContent = "提交作业";
  }
}

function renderFeedback(record) {
  const feedback = record.result.aiFeedback;
  const card = $("#feedbackCard");
  card.classList.remove("hidden");
  card.innerHTML = `
    <h2>AI评价反馈</h2>
    <div class="feedback-grid">
      <div class="feedback-item"><strong>得分</strong>${record.result.openScore}/10；总分 ${record.result.totalScore}/20</div>
      <div class="feedback-item"><strong>等级</strong>${escapeHtml(feedback.level)}</div>
      <div class="feedback-item"><strong>优点</strong>${escapeHtml(feedback.advantages.join("；"))}</div>
      <div class="feedback-item"><strong>修改建议</strong>${escapeHtml(feedback.suggestions.join("；"))}</div>
    </div>
    <div class="feedback-item" style="margin-top:12px"><strong>提升表达</strong>${escapeHtml(feedback.improved)}</div>
  `;
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetWork() {
  state.evidence.clear();
  state.multi.clear();
  state.matches = {};
  state.selectedInfluence = null;
  $("#openAnswer").value = "";
  $("#feedbackCard").classList.add("hidden");
  renderEvidence();
  renderMatching();
  renderMulti();
  updateProgress();
}

function switchView(view, load = true) {
  const session = JSON.parse(localStorage.getItem("yanzikeSession") || "null");
  if (view === "teacher" && session?.role !== "teacher") {
    alert("请使用教师口令登录后查看教师端。");
    return;
  }
  $$(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.view === view));
  $("#studentView").classList.toggle("active", view === "student");
  $("#teacherView").classList.toggle("active", view === "teacher");
  if (view === "teacher" && load) loadStats();
}

async function loadStats() {
  const session = JSON.parse(localStorage.getItem("yanzikeSession") || "null");
  if (!session?.token) return;
  const response = await fetch("/api/stats", {
    headers: { Authorization: `Bearer ${session.token}` }
  });
  const result = await response.json();
  if (!response.ok) {
    alert(result.error || "教师端数据读取失败，请重新登录。");
    logout();
    return;
  }
  renderStats(result);
}

async function exportCsv() {
  const session = JSON.parse(localStorage.getItem("yanzikeSession") || "null");
  if (!session?.token) {
    alert("请先以教师身份登录。");
    return;
  }
  const response = await fetch("/api/export.csv", {
    headers: { Authorization: `Bearer ${session.token}` }
  });
  if (!response.ok) {
    const result = await response.json();
    alert(result.error || "导出失败，请重新登录。");
    return;
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "yanzike-tea-classroom.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function renderStats(stats) {
  $("#submitCount").textContent = stats.count;
  $("#avgTotal").textContent = stats.avgTotal;
  $("#avgOpen").textContent = stats.avgOpen;
  $("#multiRate").textContent = `${stats.accuracy.multi}%`;

  const bars = [
    ["看图找证据", stats.accuracy.evidence],
    ["匹配题", stats.accuracy.matching],
    ["多选题", stats.accuracy.multi]
  ];
  $("#accuracyBars").innerHTML = bars.map(([label, value]) => `
    <div class="bar-row">
      <div class="bar-label"><span>${label}</span><strong>${value}%</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${value}%"></div></div>
    </div>
  `).join("");

  $("#commonProblems").innerHTML = stats.commonProblems.map(item => `<li>${escapeHtml(item)}</li>`).join("");
  $("#studentRows").innerHTML = stats.students.length
    ? stats.students.map(student => `
      <tr>
        <td>${escapeHtml(student.name)}</td>
        <td>${escapeHtml(student.group)}</td>
        <td>${student.totalScore}</td>
        <td>${student.evidenceScore}/6</td>
        <td>${student.matchScore}/6</td>
        <td>${student.multiScore}/4</td>
        <td>${student.openScore}/10</td>
        <td>${escapeHtml(student.level)}</td>
        <td>${escapeHtml((student.foundConditions || []).join("、"))}</td>
      </tr>
    `).join("")
    : `<tr><td class="empty-row" colspan="9">暂无学生提交</td></tr>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function init() {
  renderEvidence();
  renderMatching();
  renderMulti();
  updateProgress();
  $$(".role-btn").forEach(button => button.addEventListener("click", () => setLoginRole(button.dataset.role)));
  $("#loginBtn").addEventListener("click", login);
  $("#logoutBtn").addEventListener("click", logout);
  $("#openAnswer").addEventListener("input", updateProgress);
  $("#submitBtn").addEventListener("click", submitWork);
  $("#resetBtn").addEventListener("click", resetWork);
  $("#refreshStats").addEventListener("click", loadStats);
  $("#exportCsv").addEventListener("click", exportCsv);
  $$(".tab").forEach(tab => tab.addEventListener("click", () => switchView(tab.dataset.view)));
  setInterval(() => {
    if ($("#teacherView").classList.contains("active")) loadStats();
  }, 8000);
  restoreSession();
  loadNetworkInfo();
}

init();
