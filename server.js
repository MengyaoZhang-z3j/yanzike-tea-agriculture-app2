const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const os = require("os");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "submissions.json");
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || "tea123";
const teacherTokens = new Set();

const evidenceAnswers = [
  "山地丘陵",
  "坡地分布",
  "温暖湿润",
  "云雾较多",
  "植被覆盖较好",
  "生态环境优良"
];

const matchAnswers = {
  山地丘陵地形: "适合发展山地茶园",
  坡地分布: "有利于茶园排水，不易积水",
  温暖湿润气候: "满足茶树喜温喜湿需求",
  云雾较多: "有利于形成适宜小气候，促进茶叶品质形成",
  植被覆盖较好: "有助于保持水土、改善生态环境",
  生态环境优良: "有利于茶树健康生长和茶叶品质提升"
};

const multiAnswers = [
  "山地丘陵较多",
  "气候温暖湿润",
  "山地云雾较多",
  "植被覆盖较好"
];

function ensureStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, "[]", "utf8");
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("请求内容过大"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

function readSubmissions() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeSubmissions(submissions) {
  ensureStore();
  fs.writeFileSync(DATA_FILE, JSON.stringify(submissions, null, 2), "utf8");
}

function normalizeList(value) {
  return Array.isArray(value) ? value.map(String) : [];
}

function scoreEvidence(selected) {
  const set = new Set(normalizeList(selected));
  return evidenceAnswers.reduce((sum, item) => sum + (set.has(item) ? 1 : 0), 0);
}

function scoreMatches(matches) {
  if (!matches || typeof matches !== "object") return 0;
  return Object.entries(matchAnswers).reduce((sum, [condition, influence]) => {
    return sum + (matches[condition] === influence ? 1 : 0);
  }, 0);
}

function scoreMulti(selected) {
  const set = new Set(normalizeList(selected));
  const correct = multiAnswers.reduce((sum, item) => sum + (set.has(item) ? 1 : 0), 0);
  const wrong = [...set].filter(item => !multiAnswers.includes(item)).length;
  return Math.max(0, correct - wrong);
}

function hasAny(text, words) {
  return words.some(word => text.includes(word));
}

function evaluateOpenAnswer(text) {
  const answer = String(text || "").trim();
  const conditions = [
    { key: "山地丘陵", words: ["山地", "丘陵", "山地丘陵"], effect: ["山地茶园", "茶园", "种植"] },
    { key: "坡地分布", words: ["坡地", "坡度", "斜坡"], effect: ["排水", "不易积水", "积水"] },
    { key: "温暖湿润", words: ["温暖", "湿润", "温暖湿润", "喜温", "喜湿"], effect: ["喜温", "喜湿", "生长", "水分", "热量"] },
    { key: "云雾较多", words: ["云雾", "雾", "多雾"], effect: ["小气候", "品质", "光照", "茶叶品质"] },
    { key: "植被覆盖较好", words: ["植被", "覆盖", "森林", "林木"], effect: ["保持水土", "水土", "生态", "涵养水源"] },
    { key: "生态环境优良", words: ["生态环境", "生态", "环境优良", "污染少"], effect: ["健康生长", "品质", "病虫害", "茶叶品质"] }
  ];

  const found = conditions.filter(item => hasAny(answer, item.words));
  const conditionScore = Math.min(3, found.length);
  const effectHits = found.filter(item => hasAny(answer, item.effect)).length;
  const analysisScore = Math.min(3, effectHits);
  const causalWords = ["因此", "所以", "有利于", "适合", "促进", "满足", "从而", "因为", "使"];
  const causalScore = Math.min(2, hasAny(answer, causalWords) ? (answer.length >= 35 ? 2 : 1) : 0);
  const expressionScore = Math.min(2, (answer.length >= 70 ? 1 : 0) + (/[，。；、]/.test(answer) ? 1 : 0));
  const score = conditionScore + analysisScore + causalScore + expressionScore;

  let level = "需努力";
  if (score >= 9) level = "优秀";
  else if (score >= 7) level = "良好";
  else if (score >= 5) level = "合格";

  const foundNames = found.map(item => item.key);
  const missing = conditions.map(item => item.key).filter(item => !foundNames.includes(item)).slice(0, 3);
  const strengths = [];
  if (conditionScore >= 3) strengths.push("能提取至少3个关键自然条件");
  if (analysisScore >= 2) strengths.push("能把自然条件和茶树生长、茶叶品质联系起来");
  if (causalScore >= 1) strengths.push("表达中有较清楚的因果关系");

  const suggestions = [];
  if (conditionScore < 3) suggestions.push(`再补充自然条件，如${missing.join("、") || "云雾、坡地、植被"}。`);
  if (analysisScore < 3) suggestions.push("每写一个自然条件后，接着说明它怎样影响排水、喜温喜湿、生态环境或茶叶品质。");
  if (causalScore < 2) suggestions.push("多使用“因为……所以……”“有利于……从而……”等因果表达。");
  if (expressionScore < 2) suggestions.push("把零散要点整理成一段完整的话。");

  const improved = "燕子窠多山地丘陵和坡地，适合发展山地茶园，坡地还有利于排水、不易积水；当地气候温暖湿润，能够满足茶树喜温喜湿的生长需求；山地云雾较多、植被覆盖较好，能形成适宜小气候并保持水土，生态环境优良，因此有利于茶树健康生长和茶叶品质提升。";

  return {
    score,
    level,
    advantages: strengths.length ? strengths : ["已经围绕燕子窠适合种茶进行作答"],
    suggestions: suggestions.length ? suggestions : ["表达较完整，可继续加入更具体的图片证据。"],
    improved,
    rubric: {
      "自然条件提取": conditionScore,
      "影响分析": analysisScore,
      "因果表达": causalScore,
      "综合表达": expressionScore
    },
    foundConditions: foundNames
  };
}

async function evaluateWithRealAI(openAnswer) {
  // 预留真实 AI 接口位置：接入时可在这里调用大模型，并返回与 evaluateOpenAnswer 相同的数据结构。
  // 例如读取 process.env.OPENAI_API_KEY，把题目、评分标准和学生答案发送给模型。
  return evaluateOpenAnswer(openAnswer);
}

function buildResult(payload, aiFeedback) {
  const evidenceScore = scoreEvidence(payload.evidence);
  const matchScore = scoreMatches(payload.matches);
  const multiScore = scoreMulti(payload.multi);
  const objectiveRaw = evidenceScore + matchScore + multiScore;
  const objectiveScore = Math.round((objectiveRaw / 16) * 90) / 10;
  const totalScore = Math.round((objectiveScore + aiFeedback.score) * 10) / 10;
  return {
    evidenceScore,
    matchScore,
    multiScore,
    openScore: aiFeedback.score,
    totalScore,
    aiFeedback
  };
}

function rate(submissions, getter, max) {
  if (!submissions.length) return 0;
  const total = submissions.reduce((sum, item) => sum + getter(item), 0);
  return Math.round((total / (submissions.length * max)) * 100);
}

function commonProblems(submissions) {
  const problems = [];
  if (!submissions.length) return ["暂无提交数据"];
  if (rate(submissions, s => s.result.matchScore, 6) < 70) problems.push("自然条件与影响之间的对应关系还不够稳定，尤其要关注“云雾较多”和“植被覆盖较好”的作用。");
  if (rate(submissions, s => s.result.multiScore, 4) < 75) problems.push("多选题存在漏选或误选，学生需要区分自然证据和非自然因素。");
  const avgOpen = submissions.reduce((sum, s) => sum + s.result.openScore, 0) / submissions.length;
  if (avgOpen < 7) problems.push("开放题中“条件很多，但影响分析不足”的情况较明显，应训练因果链表达。");
  const shortAnswers = submissions.filter(s => String(s.openAnswer || "").length < 50).length;
  if (shortAnswers / submissions.length >= 0.3) problems.push("部分学生开放题作答偏短，需要用完整段落说明至少3个自然条件及其影响。");
  return problems.length ? problems : ["整体掌握较好，可引导学生用更准确的地理语言提升表达。"];
}

function buildStats() {
  const submissions = readSubmissions();
  const count = submissions.length;
  const avgTotal = count ? Math.round((submissions.reduce((sum, s) => sum + s.result.totalScore, 0) / count) * 10) / 10 : 0;
  const avgOpen = count ? Math.round((submissions.reduce((sum, s) => sum + s.result.openScore, 0) / count) * 10) / 10 : 0;
  return {
    count,
    avgTotal,
    avgOpen,
    accuracy: {
      evidence: rate(submissions, s => s.result.evidenceScore, 6),
      matching: rate(submissions, s => s.result.matchScore, 6),
      multi: rate(submissions, s => s.result.multiScore, 4)
    },
    commonProblems: commonProblems(submissions),
    students: submissions.map(s => ({
      id: s.id,
      name: s.name,
      group: s.group,
      submittedAt: s.submittedAt,
      totalScore: s.result.totalScore,
      evidenceScore: s.result.evidenceScore,
      matchScore: s.result.matchScore,
      multiScore: s.result.multiScore,
      openScore: s.result.openScore,
      level: s.result.aiFeedback.level,
      foundConditions: s.result.aiFeedback.foundConditions
    })).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
  };
}

function csvEscape(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsv() {
  const headers = ["姓名", "小组", "提交时间", "总分", "看图找证据", "匹配题", "多选题", "开放题", "等级", "识别条件", "开放题答案", "优点", "修改建议"];
  const rows = readSubmissions().map(s => [
    s.name,
    s.group,
    s.submittedAt,
    s.result.totalScore,
    s.result.evidenceScore,
    s.result.matchScore,
    s.result.multiScore,
    s.result.openScore,
    s.result.aiFeedback.level,
    s.result.aiFeedback.foundConditions.join("、"),
    s.openAnswer,
    s.result.aiFeedback.advantages.join("；"),
    s.result.aiFeedback.suggestions.join("；")
  ]);
  return [headers, ...rows].map(row => row.map(csvEscape).join(",")).join("\r\n");
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function makeToken() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

function isTeacherRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return teacherTokens.has(token);
}

function getNetworkInfo(req) {
  const requestHost = req.headers.host || `localhost:${PORT}`;
  const host = requestHost.split(":")[0];
  const isLocalHost = host === "localhost" || host === "127.0.0.1" || host === "::1";
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const currentUrl = `${protocol}://${requestHost}`;
  if (!isLocalHost) {
    return {
      publicMode: true,
      currentUrl,
      localUrl: `http://localhost:${PORT}`,
      currentHost: host,
      addresses: []
    };
  }

  const interfaces = os.networkInterfaces();
  const addresses = [];
  const fallbackAddresses = [];
  const virtualPattern = /(tun|virtual|vmware|hyper|docker|vEthernet|bluetooth|wsl|loopback|singbox)/i;
  Object.entries(interfaces).forEach(([name, entries]) => {
    (entries || []).forEach(entry => {
      if (entry.family === "IPv4" && !entry.internal) {
        const item = {
          name,
          ip: entry.address,
          url: `http://${entry.address}:${PORT}`
        };
        fallbackAddresses.push(item);
        if (!virtualPattern.test(name)) {
          addresses.push(item);
        }
      }
    });
  });
  return {
    publicMode: false,
    currentUrl,
    localUrl: `http://localhost:${PORT}`,
    currentHost: host,
    addresses: addresses.length ? addresses : fallbackAddresses
  };
}

function serveStatic(req, res) {
  const parsed = url.parse(req.url);
  const safePath = decodeURIComponent(parsed.pathname === "/" ? "/index.html" : parsed.pathname);
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".svg": "image/svg+xml"
    };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  try {
    if (req.method === "POST" && parsed.pathname === "/api/teacher-login") {
      const payload = await readJsonBody(req);
      if (String(payload.password || "") !== TEACHER_PASSWORD) {
        sendJson(res, { error: "教师口令不正确" }, 401);
        return;
      }
      const token = makeToken();
      teacherTokens.add(token);
      sendJson(res, { ok: true, token });
      return;
    }

    if (req.method === "GET" && parsed.pathname === "/api/network-info") {
      sendJson(res, getNetworkInfo(req));
      return;
    }

    if (req.method === "POST" && parsed.pathname === "/api/submit") {
      const payload = await readJsonBody(req);
      const name = String(payload.name || "").trim();
      const group = String(payload.group || "").trim();
      if (!name || !group) {
        sendJson(res, { error: "请填写姓名和小组" }, 400);
        return;
      }
      const aiFeedback = await evaluateWithRealAI(payload.openAnswer);
      const result = buildResult(payload, aiFeedback);
      const record = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        submittedAt: new Date().toISOString(),
        name,
        group,
        evidence: normalizeList(payload.evidence),
        matches: payload.matches || {},
        multi: normalizeList(payload.multi),
        openAnswer: String(payload.openAnswer || ""),
        result
      };
      const submissions = readSubmissions();
      submissions.push(record);
      writeSubmissions(submissions);
      sendJson(res, { ok: true, record });
      return;
    }

    if (req.method === "GET" && parsed.pathname === "/api/stats") {
      if (!isTeacherRequest(req)) {
        sendJson(res, { error: "请先以教师身份登录" }, 401);
        return;
      }
      sendJson(res, buildStats());
      return;
    }

    if (req.method === "GET" && parsed.pathname === "/api/export.csv") {
      if (!isTeacherRequest(req)) {
        sendJson(res, { error: "请先以教师身份登录" }, 401);
        return;
      }
      const csv = "\uFEFF" + buildCsv();
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=yanzike-tea-classroom.csv"
      });
      res.end(csv);
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    sendJson(res, { error: error.message || "服务器错误" }, 500);
  }
});

ensureStore();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`燕子窠地理课堂应用已启动：http://localhost:${PORT}`);
  console.log("同一局域网平板访问：http://本机IP:" + PORT);
});
