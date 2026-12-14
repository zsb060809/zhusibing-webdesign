/**
 * 姓名：朱思冰 | 学号：24001010915
 * zhu_mock.js —— GitHub Pages 静态演示适配层
 *
 * 作用：
 *   把页面里的 /api/* 请求拦截下来，用 data/*.json 里的真实快照数据在浏览器内
 *   模拟后端响应，让纯静态托管（GitHub Pages）也能浏览行情、资讯、自选、后台和 AI 页面。
 *
 * 说明：
 *   - 只用于公开演示，不连接 MySQL，不调用真实大模型。
 *   - 登录、自选、后台增删改查、会话、知识库文件保存在浏览器 localStorage。
 *   - AI 回答为内置演示回答，页面会明确标注「演示」。
 */
(function () {
  'use strict';

  if (window.__ZHU_GH_DEMO__) return;
  window.__ZHU_GH_DEMO__ = true;

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  var DB_KEY = 'zhuGhDemoDb_v2';
  var db = null;
  var detailCache = {};
  var readyPromise = null;

  /* ============================================================
     一、通用响应与工具
     ============================================================ */

  function jsonResponse(obj, status) {
    var text = JSON.stringify(obj);
    if (window.Response) {
      return new Response(text, {
        status: status || 200,
        headers: { 'Content-Type': 'application/json;charset=utf-8' }
      });
    }
    return {
      ok: (status || 200) >= 200 && (status || 200) < 300,
      status: status || 200,
      json: function () { return Promise.resolve(obj); },
      text: function () { return Promise.resolve(text); }
    };
  }

  function ok(data, msg) {
    return jsonResponse({ code: 0, msg: msg || 'ok', data: data }, 200);
  }

  function fail(msg, code, status) {
    return jsonResponse({ code: code || 4000, msg: msg, data: null }, status || 200);
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function loadJSON(path) {
    if (!realFetch) return Promise.reject(new Error('当前浏览器不支持 fetch'));
    return realFetch(path).then(function (res) {
      if (!res.ok) throw new Error('读取 ' + path + ' 失败（' + res.status + '）');
      return res.json();
    });
  }

  function num(v, d) {
    var n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }

  function round2(v) {
    return Math.round(num(v) * 100) / 100;
  }

  function nowText() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function isoText() {
    return new Date().toISOString().replace('T', ' ').slice(0, 19);
  }

  function bodyOf(init) {
    if (!init || init.body === undefined || init.body === null) return {};
    if (typeof init.body === 'string') {
      try { return JSON.parse(init.body); } catch (e) { return {}; }
    }
    return {};
  }

  function headerOf(init, name) {
    var h = (init && init.headers) || {};
    if (h.get) return h.get(name) || '';
    return h[name] || h[name.toLowerCase()] || '';
  }

  function currentUserId(init) {
    var auth = headerOf(init, 'Authorization');
    var m = /Bearer\s+demo-token-(\d+)/i.exec(auth);
    if (!m) return 0;
    var id = Number(m[1]);
    var user = db.users.filter(function (u) { return Number(u.id) === id; })[0];
    return user && Number(user.status) === 1 ? id : 0;
  }

  function currentUser(init) {
    var id = currentUserId(init);
    if (!id) return null;
    return db.users.filter(function (u) { return Number(u.id) === id; })[0] || null;
  }

  function publicUser(u) {
    return {
      id: u.id,
      account: u.account,
      nickname: u.nickname,
      phone: u.phone || '',
      email: u.email || '',
      role: u.role,
      status: Number(u.status),
      created_at: u.created_at
    };
  }

  function paged(list, page, size) {
    var p = Math.max(1, parseInt(page, 10) || 1);
    var s = Math.min(100, Math.max(1, parseInt(size, 10) || 10));
    var start = (p - 1) * s;
    return {
      total: list.length,
      page: p,
      size: s,
      totalPage: Math.max(1, Math.ceil(list.length / s)),
      list: list.slice(start, start + s)
    };
  }

  /* ============================================================
     二、数据初始化
     ============================================================ */

  function normalizeStock(s, i) {
    var price = num(s.price);
    var change = num(s.change);
    var prevClose = s.prevClose !== undefined ? num(s.prevClose) : round2(price - change);
    var totalCap = num(s.totalCap !== undefined ? s.totalCap : s.marketCap);
    return {
      id: s.id || (i + 1),
      code: String(s.code),
      name: s.name,
      industry: s.industry || '其他',
      price: price,
      change: change,
      changePct: num(s.changePct),
      open: s.open !== undefined ? num(s.open) : price,
      prevClose: prevClose,
      high: s.high !== undefined ? num(s.high) : round2(price + Math.abs(change) + 0.01),
      low: s.low !== undefined ? num(s.low) : round2(price - Math.abs(change) - 0.01),
      amount: num(s.amount),
      turnoverRate: num(s.turnoverRate),
      amplitude: num(s.amplitude),
      pe: num(s.pe),
      pb: num(s.pb),
      totalCap: totalCap,
      marketCap: totalCap,
      floatCap: num(s.floatCap),
      high52: num(s.high52),
      low52: num(s.low52),
      volume: s.volume || '',
      listed: s.listed || '',
      summary: s.summary || '',
      isHot: s.isHot || 0,
      updatedAt: s.updatedAt || isoText()
    };
  }

  function normalizeNews(n) {
    var content = n.content;
    if (typeof content === 'string') {
      content = content.split('\n').filter(function (x) { return String(x).trim(); });
    }
    if (!Array.isArray(content)) content = [];
    return {
      id: Number(n.id),
      title: n.title,
      tag: n.tag || '盘面',
      source: n.source || '财联社',
      summary: n.summary || '',
      img: n.img || 'img/news/news1.jpg',
      reads: num(n.reads),
      isTop: Number(n.isTop) || 0,
      time: n.time || nowText(),
      content: content,
      status: n.status === 0 ? 0 : 1
    };
  }

  function seedUsers() {
    return [
      { id: 1, account: '24001010915', password: '24001010915', nickname: '朱思冰', phone: '13800000915', email: 'zsb@neusoft.edu.cn', role: 'admin', status: 1, created_at: '2026-11-30 14:01:13' },
      { id: 2, account: '13800001001', password: '123456', nickname: '张明', phone: '13800001001', email: 'zhangming@example.com', role: 'user', status: 1, created_at: '2026-11-30 14:01:13' },
      { id: 3, account: '13800001002', password: '123456', nickname: '李思远', phone: '13800001002', email: 'lisy@example.com', role: 'user', status: 1, created_at: '2026-11-30 14:01:13' },
      { id: 4, account: '13800001003', password: '123456', nickname: '王海涛', phone: '13800001003', email: 'wanght@example.com', role: 'user', status: 1, created_at: '2026-11-30 14:01:13' },
      { id: 5, account: '13800001004', password: '123456', nickname: '陈雅琪', phone: '13800001004', email: 'chenyq@example.com', role: 'user', status: 1, created_at: '2026-11-30 14:01:13' },
      { id: 6, account: '13800001005', password: '123456', nickname: '刘振国', phone: '13800001005', email: 'liuzg@example.com', role: 'user', status: 0, created_at: '2026-11-30 14:01:13' },
      { id: 7, account: '13352472916', password: '123456', nickname: 'ZSB', phone: '', email: '', role: 'user', status: 1, created_at: '2026-12-10 15:30:19' }
    ];
  }

  var DEMO_KB_TEXT = [
    '同花顺 AI 增强版 项目说明（知识库演示资料）',
    '作者：朱思冰，学号：24001010915，大连东软信息学院，高级网页设计 I 三级项目。',
    '技术栈：前端使用原生 HTML5、CSS3、JavaScript；后端使用 Node.js 18 和 Express 5；数据库使用 MySQL 8.0.30，数据库名为 tonghuashun_915。',
    '数据规模：数据库共有 11 张表、13618 行数据。分时行情表 zhu_intraday 有 8676 行，日 K 线表 zhu_kline 有 4860 行，股票表 zhu_stock 有 36 只股票，板块表 zhu_sector 有 16 个行业板块，资讯表 zhu_news 有 20 条资讯。',
    '接口规模：后端一共提供 44 个接口，其中前台公开接口 9 个，用户接口 4 个，自选股接口 3 个，后台管理接口 16 个，AI 接口 12 个。',
    '页面规模：前端共有 13 个业务页面和 4 个 AI 页面。业务页面包括首页、行情排行、板块行情、我的自选、资讯中心、资讯正文、个股详情、个人中心、登录、注册、后台管理等。',
    '核心功能：首页包含三大指数、快捷宫格、焦点轮播、涨跌幅榜、热门板块、我的自选、7×24 快讯和今日资讯。个股详情包含分时图、日 K、周 K、月 K、五档盘口和逐笔成交。',
    '安全设计：密码使用 bcrypt 哈希存储，登录后签发 JWT，SQL 使用参数化查询，排序字段使用白名单，后台接口增加管理员角色校验。',
    'AI 能力：投研助手支持多轮对话，会话保存在 zhu_session 和 zhu_message 表；知识库支持文档上传、500 字切片、80 字重叠、bge-m3 向量化和混合检索，向量相似度占 0.8，关键词占 0.2；智能选股使用 Harness 结构化输出，自然语言先转 JSON 条件，再做字段校验和筛选。',
    '运行方式：启动 MySQL 后双击 start.bat，后端在 915 端口启动，浏览器访问 http://localhost:915。管理员演示账号为 24001010915，密码为 24001010915。',
    '说明：本项目行情数据为本地模拟数据，仅用于课程学习和演示，不构成任何投资建议。'
  ].join('\n');

  function chunkText(text, size, overlap) {
    var chunks = [];
    var step = Math.max(1, size - overlap);
    for (var i = 0; i < text.length; i += step) {
      var part = text.slice(i, i + size);
      if (part && part.trim()) chunks.push(part);
      if (i + size >= text.length) break;
    }
    return chunks.length ? chunks : [text];
  }

  function seedKb() {
    var chunks = chunkText(DEMO_KB_TEXT, 500, 80);
    return [{
      id: 1,
      file_name: '同花顺项目说明（演示资料）.txt',
      char_count: DEMO_KB_TEXT.length,
      chunk_count: chunks.length,
      vec_chunks: chunks.length,
      created_at: '2026-12-14 13:00',
      chunks: chunks
    }];
  }

  function createDB() {
    return Promise.all([
      loadJSON('data/stocks.json'),
      loadJSON('data/news.json'),
      loadJSON('data/sectors.json')
    ]).then(function (res) {
      db = {
        version: 2,
        stocks: res[0].map(normalizeStock),
        news: res[1].map(normalizeNews),
        sectors: res[2],
        users: seedUsers(),
        watch: { 1: ['600519', '000858', '300750', '002594'], 7: ['600519'] },
        sessions: [],
        messages: {},
        kbFiles: seedKb(),
        nextNewsId: Math.max.apply(null, res[1].map(function (n) { return Number(n.id); })) + 1,
        nextUserId: 8,
        nextKbId: 2,
        nextSessionId: 1
      };
      saveDB();
    });
  }

  function readDB() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (!raw) return null;
      var saved = JSON.parse(raw);
      if (!saved || saved.version !== 2 || !Array.isArray(saved.stocks) || !Array.isArray(saved.news)) return null;
      return saved;
    } catch (e) {
      return null;
    }
  }

  function saveDB() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* 忽略隐私模式写入失败 */ }
  }

  function init() {
    var saved = readDB();
    if (saved) {
      db = saved;
      return Promise.resolve();
    }
    return createDB();
  }

  /* ============================================================
     三、业务数据
     ============================================================ */

  function stockList() {
    return db.stocks.map(function (s) { return Object.assign({}, s); });
  }

  function findStock(code) {
    return db.stocks.filter(function (s) { return String(s.code) === String(code); })[0] || null;
  }

  function getDetail(code) {
    if (detailCache[code]) return Promise.resolve(detailCache[code]);
    return loadJSON('data/stock_' + code + '.json').catch(function () { return {}; }).then(function (d) {
      var base = findStock(code);
      var p = (d && d.profile) || {};
      var out = Object.assign({}, base || {}, p);
      out.profile = Object.assign({}, p || base || {});
      out.intraday = d.intraday || [];
      out.klineDaily = d.klineDaily || [];
      out.klineWeekly = d.klineWeekly || [];
      out.klineMonthly = d.klineMonthly || [];
      out.related = db.stocks.filter(function (s) {
        return s.industry === out.industry && String(s.code) !== String(code);
      }).slice(0, 5).map(function (s) { return Object.assign({}, s); });
      detailCache[code] = out;
      return out;
    });
  }

  function indices() {
    var up = 0, down = 0, flat = 0, sumPct = 0, amount = 0, cap = 0;
    db.stocks.forEach(function (s) {
      if (s.changePct > 0) up++;
      else if (s.changePct < 0) down++;
      else flat++;
      sumPct += s.changePct;
      amount += s.amount;
      cap += s.totalCap;
    });
    return {
      total: db.stocks.length,
      up: up,
      down: down,
      flat: flat,
      avgPct: round2(sumPct / Math.max(1, db.stocks.length)),
      amount: round2(amount),
      totalCap: Math.round(cap),
      upRatio: Math.round(up / Math.max(1, up + down) * 100)
    };
  }

  function newsList() {
    return db.news.filter(function (n) { return Number(n.status) === 1; }).map(function (n) {
      return Object.assign({}, n);
    });
  }

  function watchCodes(userId) {
    return db.watch[String(userId)] || (db.watch[userId] = []);
  }

  function watchStocks(userId) {
    var codes = watchCodes(userId);
    return codes.map(function (c) { return findStock(c); }).filter(Boolean).map(function (s) {
      return Object.assign({}, s);
    });
  }

  /* ============================================================
     四、AI 演示回答
     ============================================================ */

  function kbHit(question) {
    if (!db.kbFiles.length) return [];
    var q = String(question || '');
    var keywords = ['数据库', '表', '行', '接口', '页面', '技术栈', '前端', '后端', '安全', '密码', 'JWT', 'SQL', 'AI', '知识库', '检索', '选股', '端口', '运行', '作者', '学号', '项目', '数据', '股票', '资讯', '行情'];
    var hits = [];
    db.kbFiles.forEach(function (f) {
      (f.chunks || []).forEach(function (c) {
        var score = 0;
        keywords.forEach(function (k) { if (q.indexOf(k) >= 0 && c.indexOf(k) >= 0) score += 2; });
        if (c.indexOf(q) >= 0) score += 6;
        if (score > 0) hits.push({ score: score, file_name: f.file_name, content: c });
      });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 3).map(function (h, i) {
      return {
        score: (0.94 - i * 0.05).toFixed(2),
        file_name: h.file_name,
        content: h.content
      };
    });
  }

  function makeKbAnswer(question, hits) {
    var q = String(question || '');
    if (!hits.length) return '资料中没有提到相关内容。';
    if (/数据库|表|行/.test(q)) {
      return '根据知识库资料：项目使用 MySQL 8.0.30，数据库名为 tonghuashun_915，共 11 张表、13618 行数据。其中分时行情 8676 行、日 K 线 4860 行，股票 36 只，资讯 20 条。';
    }
    if (/接口/.test(q)) {
      return '根据知识库资料：后端共提供 44 个接口，包括前台公开接口 9 个、用户接口 4 个、自选股接口 3 个、后台管理接口 16 个、AI 接口 12 个。';
    }
    if (/技术栈|前端|后端|框架/.test(q)) {
      return '根据知识库资料：前端使用原生 HTML5、CSS3、JavaScript；后端使用 Node.js 18 + Express 5；数据库使用 MySQL 8.0.30；AI 默认接入硅基流动，备用七牛云。';
    }
    if (/端口|运行|启动/.test(q)) {
      return '根据知识库资料：启动 MySQL 后运行 start.bat，后端在 915 端口启动，浏览器访问 http://localhost:915。';
    }
    if (/选股|harness|结构化/i.test(q)) {
      return '根据知识库资料：智能选股使用 Harness 结构化输出，先把自然语言转换成 JSON 条件，再做字段校验和股票筛选；格式不合法时会重试，失败则走兜底提示人工复核。';
    }
    if (/知识库|检索|向量/.test(q)) {
      return '根据知识库资料：知识库按 500 字切片、80 字重叠，使用 bge-m3 向量化，检索采用混合检索，向量相似度占 0.8，关键词占 0.2。';
    }
    return '根据知识库资料：' + hits[0].content.slice(0, 180) + '……';
  }

  function makeChatAnswer(question, useKb) {
    var q = String(question || '');
    var hits = useKb ? kbHit(q) : [];
    var reply;
    if (/换手率/.test(q)) {
      reply = '换手率是某段时间内成交量与流通股本的比值，反映筹码交换的活跃程度。\n\n在 A 股场景里：\n1. 低位放量、换手率温和抬升，可能说明有资金开始关注；\n2. 高位突然出现极高换手，往往意味着分歧加大，短线波动会明显放大；\n3. 换手率低并不等于没有机会，还要结合成交额、股价位置和板块景气度一起看。\n\n注意：换手率只是活跃度指标，不能单独作为买卖依据。';
    } else if (/市盈率|市净率|pe|pb/i.test(q)) {
      reply = '市盈率 PE = 股价 ÷ 每股收益，可以理解为“按当前盈利水平，多少年能赚回股价”，适合看盈利相对稳定的公司。市净率 PB = 股价 ÷ 每股净资产，更适合看银行、保险、重资产行业。\n\n两者都要和同行业公司横向比较，单看绝对值意义不大；亏损公司的 PE 通常为负或缺失。';
    } else if (/白酒|茅台|五粮液/.test(q)) {
      var baijiu = db.stocks.filter(function (s) { return s.industry === '白酒'; });
      var top = baijiu.slice().sort(function (a, b) { return b.totalCap - a.totalCap; })[0];
      reply = '白酒板块在当前演示数据里共有 ' + baijiu.length + ' 只标的。总市值最高的是 ' + (top ? top.name + '（' + top.code + '），约 ' + top.totalCap + ' 亿元' : '—') + '。\n\n分析白酒通常看：高端酒批价、渠道库存、动销回款，以及合同负债的变化。估值上可以结合 PE 历史分位和股息率一起看。';
    } else if (/板块|涨幅最高|领涨/.test(q)) {
      var sec = db.sectors.slice().sort(function (a, b) { return b.changePct - a.changePct; })[0];
      reply = '当前演示数据里涨幅最高的板块是「' + (sec ? sec.name : '—') + '」，涨跌幅 ' + (sec ? sec.changePct.toFixed(2) : '0.00') + '%，领涨股为 ' + (sec ? sec.leadStock : '—') + '。\n\n板块强弱可以结合成交额、上涨家数占比和龙头股持续性一起判断，单日涨幅不适合直接外推。';
    } else if (/数据库|表|接口|技术栈|项目|端口|知识库/.test(q) && hits.length) {
      reply = makeKbAnswer(q, hits);
    } else if (/你好|您好|hi|hello/i.test(q)) {
      reply = '你好，我是同花顺小助手。这个演示环境可以回答行情概念、板块表现和项目相关问题。你可以试试问：换手率高说明什么？或者：这个项目用了什么数据库？';
    } else {
      reply = '这是一个静态演示环境，我目前内置了行情概念、板块表现和项目说明几类回答。你可以换个问法，例如：\n\n· 换手率高说明什么？\n· 市盈率和市净率有什么区别？\n· 这个项目用了什么数据库？\n\n完整的大模型对话需要在本机启动后端后使用。';
    }
    return { reply: reply, hits: hits };
  }

  /* ============================================================
     五、路由处理
     ============================================================ */

  function handleStocks(u, method, init) {
    var q = u.searchParams;
    var industry = q.get('industry') || '';
    var list = stockList();
    if (industry && industry !== '全部') list = list.filter(function (s) { return s.industry === industry; });
    var sortKey = q.get('sort') || 'chg';
    var order = (q.get('order') || 'desc').toLowerCase();
    var keyMap = { chg: 'changePct', amount: 'amount', price: 'price', code: 'code', turnover: 'turnoverRate', cap: 'totalCap' };
    var k = keyMap[sortKey] || 'changePct';
    var dir = order === 'asc' ? 1 : -1;
    list.sort(function (a, b) {
      if (k === 'code') return String(a.code).localeCompare(String(b.code)) * dir;
      return (num(a[k]) - num(b[k])) * dir;
    });
    return ok(paged(list, q.get('page'), q.get('size')));
  }

  function handleStockDetail(code) {
    if (!findStock(code)) return fail('未找到该股票：' + code, 4004);
    return getDetail(code).then(function (d) {
      d.profile = Object.assign({}, d.profile || d);
      return ok(d, '股票详情');
    });
  }

  function handleRank(type, q) {
    var limit = Math.max(1, Math.min(50, parseInt(q.get('limit'), 10) || 10));
    var list = stockList();
    if (type === 'up') list.sort(function (a, b) { return b.changePct - a.changePct; });
    else if (type === 'down') list.sort(function (a, b) { return a.changePct - b.changePct; });
    else if (type === 'amount') list.sort(function (a, b) { return b.amount - a.amount; });
    else list.sort(function (a, b) { return b.changePct - a.changePct; });
    return ok({ total: list.length, list: list.slice(0, limit) }, '榜单');
  }

  function handleNewsList(q) {
    var tag = q.get('tag') || '全部';
    var list = newsList();
    if (tag && tag !== '全部') list = list.filter(function (n) { return n.tag === tag; });
    list.sort(function (a, b) { return (b.isTop - a.isTop) || (b.id - a.id); });
    return ok(paged(list, q.get('page'), q.get('size')));
  }

  function handleSearch(q) {
    var kw = String(q.get('kw') || '').trim();
    var type = q.get('type') || 'all';
    if (!kw) return fail('请输入搜索关键词', 4001);
    var out = [];
    if (type !== 'news') {
      db.stocks.forEach(function (s) {
        if (String(s.code).indexOf(kw) >= 0 || String(s.name).indexOf(kw) >= 0 || String(s.industry).indexOf(kw) >= 0) {
          out.push(Object.assign({}, s, { type: 'stock' }));
        }
      });
    }
    if (type !== 'stock') {
      newsList().forEach(function (n) {
        if (String(n.title).indexOf(kw) >= 0 || String(n.summary).indexOf(kw) >= 0) {
          out.push(Object.assign({}, n, { type: 'news' }));
        }
      });
    }
    return ok({ kw: kw, page: 1, size: out.length, total: out.length, list: out }, '搜索完成');
  }

  function handleLogin(init) {
    var b = bodyOf(init);
    var account = String(b.account || '').trim();
    var password = String(b.password || '');
    if (!account || !password) return fail('账号与密码不能为空', 4001);
    var user = db.users.filter(function (u) { return u.account === account; })[0];
    if (!user) return fail('账号不存在', 4003);
    if (Number(user.status) !== 1) return fail('账号已被禁用，请联系管理员', 4003);
    if (user.password !== password) return fail('密码不正确', 4003);
    return ok({
      token: 'demo-token-' + user.id,
      user: { id: user.id, account: user.account, nickname: user.nickname, role: user.role }
    }, '登录成功');
  }

  function handleRegister(init) {
    var b = bodyOf(init);
    var account = String(b.account || '').trim();
    var password = String(b.password || '');
    var nickname = String(b.nickname || '').trim();
    if (!/^(1\d{10}|\d{8,12})$/.test(account)) return fail('账号格式不正确', 4001);
    if (password.length < 6) return fail('密码至少 6 位', 4001);
    if (!nickname) return fail('请填写昵称', 4001);
    if (db.users.some(function (u) { return u.account === account; })) return fail('该账号已被注册', 4002);
    var user = {
      id: db.nextUserId++,
      account: account,
      password: password,
      nickname: nickname,
      phone: b.phone || '',
      email: b.email || '',
      role: 'user',
      status: 1,
      created_at: isoText()
    };
    db.users.push(user);
    saveDB();
    return ok({ id: user.id, account: user.account, nickname: user.nickname }, '注册成功');
  }

  function handleAdminOverview(init) {
    var user = currentUser(init);
    if (!user) return fail('请先登录', 401, 401);
    if (user.role !== 'admin') return fail('需要管理员权限', 4003, 403);

    var up = 0, down = 0, flat = 0, reads = 0;
    db.stocks.forEach(function (s) {
      if (s.changePct > 0) up++;
      else if (s.changePct < 0) down++;
      else flat++;
    });
    db.news.forEach(function (n) { reads += n.reads; });

    var newsLast7 = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      newsLast7.push({
        date: (d.getMonth() + 1) + '-' + d.getDate(),
        value: Math.max(1, Math.round(db.news.length / 7) + ((i + 1) % 3))
      });
    }
    var indMap = {};
    db.stocks.forEach(function (s) { indMap[s.industry] = (indMap[s.industry] || 0) + 1; });
    var industryDist = Object.keys(indMap).map(function (k) { return { name: k, value: indMap[k] }; })
      .sort(function (a, b) { return b.value - a.value; });
    var tagMap = {};
    db.news.forEach(function (n) { tagMap[n.tag] = (tagMap[n.tag] || 0) + 1; });
    var tagDist = Object.keys(tagMap).map(function (k) { return { name: k, value: tagMap[k] }; });
    var wMap = {};
    watchStocks(user.id).forEach(function (s) { wMap[s.industry] = (wMap[s.industry] || 0) + 1; });
    var watchIndustry = Object.keys(wMap).map(function (k) { return { name: k, value: wMap[k] }; });

    return ok({
      cards: { stockCount: db.stocks.length, newsCount: db.news.length, userCount: db.users.length, readsTotal: reads },
      upDown: { up: up, down: down, flat: flat },
      newsLast7: newsLast7,
      industryDist: industryDist,
      tagDist: tagDist,
      watchIndustry: watchIndustry
    }, '统计概览');
  }

  function handleAdminList(kind, u, init) {
    var user = currentUser(init);
    if (!user) return fail('请先登录', 401, 401);
    if (user.role !== 'admin') return fail('需要管理员权限', 4003, 403);
    var q = u.searchParams;
    var kw = String(q.get('kw') || '').trim().toLowerCase();
    var page = q.get('page');
    var size = q.get('size');
    var list;
    if (kind === 'news') {
      list = db.news.slice().sort(function (a, b) { return b.id - a.id; }).map(function (n) {
        return Object.assign({}, n, { content: n.content, status: n.status });
      }).filter(function (n) {
        return !kw || (n.title + n.source + n.summary).toLowerCase().indexOf(kw) >= 0;
      });
    } else if (kind === 'stocks') {
      list = db.stocks.slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); }).filter(function (s) {
        return !kw || (s.code + s.name + s.industry).toLowerCase().indexOf(kw) >= 0;
      });
    } else {
      list = db.users.slice().sort(function (a, b) { return b.id - a.id; }).map(function (u2) {
        return Object.assign({}, u2, { created_at: u2.created_at });
      }).filter(function (u2) {
        return !kw || (u2.account + u2.nickname + String(u2.phone || '')).toLowerCase().indexOf(kw) >= 0;
      });
    }
    return ok(paged(list, page, size), '管理列表');
  }

  function handleAdminSave(kind, id, method, init) {
    var user = currentUser(init);
    if (!user) return fail('请先登录', 401, 401);
    if (user.role !== 'admin') return fail('需要管理员权限', 4003, 403);
    var b = bodyOf(init);
    if (kind === 'news') {
      if (method === 'POST') {
        if (!b.title || !b.summary) return fail('请填写标题和摘要', 4001);
        var n = normalizeNews({
          id: db.nextNewsId++,
          title: b.title,
          tag: b.tag || '盘面',
          source: b.source || '财联社',
          summary: b.summary,
          content: b.content || '',
          status: Number(b.status) === 0 ? 0 : 1,
          time: nowText(),
          reads: 0,
          img: 'img/news/news1.jpg'
        });
        db.news.unshift(n);
        saveDB();
        return ok({ id: n.id }, '资讯已新增');
      }
      var old = db.news.filter(function (x) { return Number(x.id) === Number(id); })[0];
      if (!old) return fail('资讯不存在', 4004);
      if (method === 'PUT') {
        if (!b.title || !b.summary) return fail('请填写标题和摘要', 4001);
        old.title = b.title;
        old.tag = b.tag || old.tag;
        old.source = b.source || old.source;
        old.summary = b.summary;
        old.content = normalizeNews({ content: b.content }).content;
        old.status = Number(b.status) === 0 ? 0 : 1;
        saveDB();
        return ok({ id: old.id }, '资讯已更新');
      }
      if (method === 'DELETE') {
        db.news = db.news.filter(function (x) { return Number(x.id) !== Number(id); });
        saveDB();
        return ok({ id: Number(id) }, '资讯已删除');
      }
    }
    if (kind === 'stocks') {
      if (method === 'POST') {
        if (!/^\d{6}$/.test(String(b.code || ''))) return fail('股票代码需为 6 位数字', 4001);
        if (findStock(b.code)) return fail('该股票代码已存在', 4002);
        var s = normalizeStock({
          code: b.code, name: b.name, industry: b.industry,
          price: b.price, prevClose: b.prevClose, changePct: b.changePct,
          amount: b.amount, totalCap: b.totalCap, summary: b.summary
        }, db.stocks.length);
        s.change = round2(s.price - s.prevClose);
        db.stocks.push(s);
        saveDB();
        return ok({ id: s.id, code: s.code }, '股票已新增');
      }
      var oldS = findStock(id);
      if (!oldS) return fail('股票不存在', 4004);
      if (method === 'PUT') {
        oldS.name = b.name || oldS.name;
        oldS.industry = b.industry || oldS.industry;
        oldS.price = num(b.price, oldS.price);
        oldS.prevClose = num(b.prevClose, oldS.prevClose);
        oldS.changePct = num(b.changePct, oldS.changePct);
        oldS.change = round2(oldS.price - oldS.prevClose);
        oldS.amount = num(b.amount, oldS.amount);
        oldS.totalCap = num(b.totalCap, oldS.totalCap);
        oldS.marketCap = oldS.totalCap;
        oldS.summary = b.summary !== undefined ? b.summary : oldS.summary;
        saveDB();
        return ok({ code: oldS.code }, '股票已更新');
      }
      if (method === 'DELETE') {
        db.stocks = db.stocks.filter(function (x) { return String(x.code) !== String(id); });
        Object.keys(db.watch).forEach(function (k) {
          db.watch[k] = (db.watch[k] || []).filter(function (c) { return String(c) !== String(id); });
        });
        saveDB();
        return ok({ code: String(id) }, '股票已删除');
      }
    }
    if (kind === 'users') {
      if (method === 'POST') {
        if (!b.account) return fail('请填写账号', 4001);
        if (!b.password || b.password.length < 6) return fail('密码至少 6 位', 4001);
        if (db.users.some(function (u2) { return u2.account === b.account; })) return fail('该账号已存在', 4002);
        var nu = {
          id: db.nextUserId++,
          account: b.account,
          password: b.password,
          nickname: b.nickname || b.account,
          phone: b.phone || '',
          email: b.email || '',
          role: b.role === 'admin' ? 'admin' : 'user',
          status: Number(b.status) === 0 ? 0 : 1,
          created_at: isoText()
        };
        db.users.push(nu);
        saveDB();
        return ok({ id: nu.id }, '用户已新增');
      }
      var oldU = db.users.filter(function (u2) { return Number(u2.id) === Number(id); })[0];
      if (!oldU) return fail('用户不存在', 4004);
      if (method === 'PUT') {
        if (detailCache) { /* no-op */ }
        if (Number(oldU.id) === Number(user.id) && b.role && b.role !== 'admin') {
          return fail('不能修改自己的管理员角色', 4001);
        }
        oldU.nickname = b.nickname || oldU.nickname;
        oldU.phone = b.phone !== undefined ? b.phone : oldU.phone;
        oldU.email = b.email !== undefined ? b.email : oldU.email;
        oldU.role = b.role === 'admin' ? 'admin' : (b.role === 'user' ? 'user' : oldU.role);
        oldU.status = Number(b.status) === 0 ? 0 : 1;
        if (b.password) oldU.password = b.password;
        saveDB();
        return ok({ id: oldU.id }, '用户已更新');
      }
      if (method === 'DELETE') {
        if (Number(id) === Number(user.id)) return fail('不能删除当前登录账号', 4001);
        db.users = db.users.filter(function (u2) { return Number(u2.id) !== Number(id); });
        delete db.watch[String(id)];
        saveDB();
        return ok({ id: Number(id) }, '用户已删除');
      }
    }
    return fail('不支持的请求', 4005);
  }

  function handleSessions(path, method, init) {
    if (method === 'GET' && path === '/sessions') {
      var list = db.sessions.slice().sort(function (a, b) {
        return String(b.updated_at).localeCompare(String(a.updated_at));
      });
      return ok({ total: list.length, list: list }, '会话列表');
    }
    var m = /^\/sessions\/(\d+)$/.exec(path);
    if (m && method === 'DELETE') {
      var sid = Number(m[1]);
      db.sessions = db.sessions.filter(function (s) { return Number(s.id) !== sid; });
      delete db.messages[String(sid)];
      saveDB();
      return ok({ id: sid }, '会话已删除');
    }
    var mm = /^\/sessions\/(\d+)\/messages$/.exec(path);
    if (mm && method === 'GET') {
      var id = Number(mm[1]);
      return ok({ total: (db.messages[String(id)] || []).length, list: db.messages[String(id)] || [] }, '会话消息');
    }
    return fail('会话不存在', 4004);
  }

  function handleChat(init) {
    var b = bodyOf(init);
    var text = String(b.message || '').trim();
    if (!text) return fail('消息不能为空', 4001);
    if (text.length > 2000) return fail('内容太长，请控制在 2000 字以内', 4001);
    var sid = Number(b.sessionId) || 0;
    var session = db.sessions.filter(function (s) { return Number(s.id) === sid; })[0];
    if (!session) {
      sid = db.nextSessionId++;
      session = {
        id: sid,
        title: text.slice(0, 18),
        provider: b.provider || 'siliconflow',
        msg_count: 0,
        updated_at: isoText(),
        summary: ''
      };
      db.sessions.push(session);
      db.messages[String(sid)] = [];
    }
    var msgs = db.messages[String(sid)] || (db.messages[String(sid)] = []);
    msgs.push({ role: 'user', content: text, tokens: 0, created_at: isoText() });
    var result = makeChatAnswer(text, b.useKb !== false);
    msgs.push({ role: 'assistant', content: result.reply, tokens: Math.round(result.reply.length / 2), created_at: isoText() });
    session.msg_count = msgs.length;
    session.provider = b.provider || session.provider;
    session.updated_at = isoText();
    saveDB();
    return delay(650).then(function () {
      return ok({
        sessionId: sid,
        reply: result.reply,
        model: 'DeepSeek-V3 · 演示',
        kb: { used: b.useKb !== false, hits: result.hits },
        context: { usedHistory: Math.max(0, msgs.length - 2), compressed: false }
      }, '对话完成');
    });
  }

  function handleKb(path, method, init) {
    if (path === '/kb/files' && method === 'GET') {
      var list = db.kbFiles.map(function (f) {
        return {
          id: f.id,
          file_name: f.file_name,
          char_count: f.char_count,
          chunk_count: f.chunk_count,
          vec_chunks: f.vec_chunks,
          created_at: f.created_at
        };
      });
      var chunkTotal = db.kbFiles.reduce(function (s, f) { return s + (f.chunk_count || 0); }, 0);
      return ok({ total: list.length, chunkTotal: chunkTotal, list: list }, '知识库文件');
    }
    if (path === '/kb/upload' && method === 'POST') {
      var body = init.body;
      if (!body || !body.get) return fail('没有收到文件', 4001);
      var file = body.get('file');
      if (!file) return fail('没有收到文件', 4001);
      var fname = file.name || '未命名文件.txt';
      var ext = (fname.split('.').pop() || '').toLowerCase();
      var allowed = ['doc', 'docx', 'ppt', 'pptx', 'pdf', 'txt', 'md'];
      if (allowed.indexOf(ext) < 0) return fail('只支持 doc / docx / ppt / pptx / pdf / txt / md 格式', 4001);
      if (file.size > 20 * 1024 * 1024) return fail('文件超过 20MB，请换小一点的', 4001);

      var readPromise = (ext === 'txt' || ext === 'md') && file.text
        ? file.text()
        : Promise.resolve('（演示环境仅记录文件信息，未解析二进制正文）\n文件名：' + fname + '\n大小：' + Math.round(file.size / 1024) + ' KB');

      return readPromise.then(function (txt) {
        var chunks = chunkText(String(txt || ''), 500, 80);
        var f = {
          id: db.nextKbId++,
          file_name: fname,
          char_count: String(txt || '').length,
          chunk_count: chunks.length,
          vec_chunks: chunks.length,
          created_at: isoText(),
          chunks: chunks
        };
        db.kbFiles.unshift(f);
        saveDB();
        return ok({ id: f.id, file_name: f.file_name, chunk_count: f.chunk_count }, '上传成功');
      });
    }
    var dm = /^\/kb\/files\/(\d+)$/.exec(path);
    if (dm && method === 'DELETE') {
      var id = Number(dm[1]);
      db.kbFiles = db.kbFiles.filter(function (f) { return Number(f.id) !== id; });
      saveDB();
      return ok({ id: id }, '文件已删除');
    }
    if (path === '/kb/ask' && method === 'POST') {
      var b = bodyOf(init);
      var q = String(b.question || '').trim();
      if (!q) return fail('先输入问题', 4001);
      var hits = kbHit(q);
      return delay(500).then(function () {
        return ok({
          answer: makeKbAnswer(q, hits),
          model: 'bge-m3 + DeepSeek-V3 · 演示',
          mode: 'vector',
          hits: hits
        }, '提问完成');
      });
    }
    return fail('知识库接口不存在', 4004);
  }

  function handleScreen(init) {
    var b = bodyOf(init);
    var text = String(b.text || '').trim();
    if (!text) return fail('先描述一下想找什么样的股票', 4001);

    var conditions = [];
    var industries = [];
    var sort = null;
    var limit = 10;
    db.stocks.forEach(function (s) {
      if (text.indexOf(s.industry) >= 0 && industries.indexOf(s.industry) < 0) industries.push(s.industry);
    });
    if (/白酒/.test(text) && industries.indexOf('白酒') < 0) industries.push('白酒');
    if (/银行/.test(text) && industries.indexOf('银行') < 0) industries.push('银行');
    if (/半导体/.test(text) && industries.indexOf('半导体') < 0) industries.push('半导体');

    var pe = /(?:市盈率|PE)\s*(?:低于|小于|小于等于|不超过|不高于|<|≤)\s*(\d+(?:\.\d+)?)/i.exec(text);
    if (pe) conditions.push({ field: 'pe', op: 'lt', value: Number(pe[1]), unit: '' });

    var cap = /市值\s*(\d+(?:\.\d+)?)\s*亿\s*(?:以上|大于|超过)/.exec(text);
    if (cap) conditions.push({ field: 'marketCap', op: 'gte', value: Number(cap[1]), unit: '亿' });

    var amp = /振幅\s*(?:大于|超过|高于)\s*(\d+(?:\.\d+)?)\s*%?/.exec(text);
    if (amp) conditions.push({ field: 'amplitude', op: 'gt', value: Number(amp[1]), unit: '%' });

    var turn = /换手率\s*(?:超过|大于|高于)\s*(\d+(?:\.\d+)?)\s*%?/.exec(text);
    if (turn) conditions.push({ field: 'turnoverRate', op: 'gt', value: Number(turn[1]), unit: '%' });

    if (/跌得最多|跌幅最大/.test(text)) {
      sort = { by: 'changePct', order: 'asc' };
      var lm = /(\d+)\s*只/.exec(text);
      limit = lm ? Number(lm[1]) : 5;
    } else if (/涨幅|涨得最多/.test(text)) {
      sort = { by: 'changePct', order: 'desc' };
      var lm2 = /(\d+)\s*只/.exec(text);
      if (lm2) limit = Number(lm2[1]);
    }
    if (/最多\s*(\d+)\s*只/.test(text)) limit = Number(/最多\s*(\d+)\s*只/.exec(text)[1]);

    var list = db.stocks.filter(function (s) {
      if (industries.length && industries.indexOf(s.industry) < 0) return false;
      for (var i = 0; i < conditions.length; i++) {
        var c = conditions[i];
        var v = c.field === 'marketCap' ? (s.totalCap || s.marketCap) : num(s[c.field]);
        if (c.op === 'lt' && !(v < c.value)) return false;
        if (c.op === 'lte' && !(v <= c.value)) return false;
        if (c.op === 'gt' && !(v > c.value)) return false;
        if (c.op === 'gte' && !(v >= c.value)) return false;
        if (c.op === 'eq' && !(v === c.value)) return false;
      }
      return true;
    });
    if (sort) {
      list.sort(function (a, b) { return (num(a[sort.by]) - num(b[sort.by])) * (sort.order === 'asc' ? 1 : -1); });
    } else {
      list.sort(function (a, b) { return b.amount - a.amount; });
    }
    var rows = list.slice(0, limit).map(function (s) {
      return {
        code: s.code, name: s.name, industry: s.industry,
        price: s.price, changePct: s.changePct, pe: s.pe
      };
    });
    return delay(700).then(function () {
      return ok({
        plan: { conditions: conditions, industries: industries, sort: sort, limit: limit, need_review: false },
        result: { total: rows.length, list: rows },
        fallback: false,
        retried: false,
        errors: []
      }, '筛选完成');
    });
  }

  /* ============================================================
     六、入口分发
     ============================================================ */

  function route(u, method, init) {
    var p = u.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
    var q = u.searchParams;

    if (p === '/health') return ok({ service: 'tonghuashun-915-gh-demo', port: 915 });
    if (p === '/indices' && method === 'GET') return ok(indices());
    if (p === '/stocks' && method === 'GET') return handleStocks(u, method, init);
    var rank = /^\/stocks\/rank\/([a-z]+)$/.exec(p);
    if (rank && method === 'GET') return handleRank(rank[1], q);
    var detail = /^\/stocks\/(\d{6})$/.exec(p);
    if (detail && method === 'GET') return handleStockDetail(detail[1]);
    if (p === '/news' && method === 'GET') return handleNewsList(q);
    if (p === '/news/hot' && method === 'GET') {
      var hot = newsList().sort(function (a, b) { return b.reads - a.reads; }).slice(0, parseInt(q.get('limit'), 10) || 5);
      return ok({ total: hot.length, list: hot }, '热门资讯');
    }
    var nd = /^\/news\/(\d+)$/.exec(p);
    if (nd && method === 'GET') {
      var n = db.news.filter(function (x) { return Number(x.id) === Number(nd[1]); })[0];
      if (!n) return fail('资讯不存在', 4004);
      var rel = newsList().filter(function (x) { return x.id !== n.id && x.tag === n.tag; }).slice(0, 3);
      return ok(Object.assign({}, n, { related: rel }), '资讯详情');
    }
    if (p === '/sectors' && method === 'GET') return ok({ total: db.sectors.length, list: db.sectors }, '板块列表');
    if (p === '/search' && method === 'GET') return handleSearch(q);
    if (p === '/user/login' && method === 'POST') return handleLogin(init);
    if (p === '/user/register' && method === 'POST') return handleRegister(init);
    if (p === '/user/me' && method === 'GET') {
      var uu = currentUser(init);
      return uu ? ok(publicUser(uu), '当前用户') : fail('请先登录', 401, 401);
    }
    if (p === '/watch' && method === 'GET') {
      var uid = currentUserId(init);
      if (!uid) return fail('请先登录', 401, 401);
      return ok({ total: watchStocks(uid).length, list: watchStocks(uid) }, '我的自选');
    }
    if (p === '/watch' && method === 'POST') {
      var uid2 = currentUserId(init);
      if (!uid2) return fail('请先登录', 401, 401);
      var code = String(bodyOf(init).code || '');
      if (!/^\d{6}$/.test(code)) return fail('股票代码不合法', 4001);
      if (!findStock(code)) return fail('该股票不存在', 4004);
      var arr = watchCodes(uid2);
      if (arr.indexOf(code) >= 0) return fail('该股票已在自选中', 4002);
      arr.push(code);
      saveDB();
      return ok({ code: code }, '已加入自选');
    }
    var wd = /^\/watch\/(\d{6})$/.exec(p);
    if (wd && method === 'DELETE') {
      var uid3 = currentUserId(init);
      if (!uid3) return fail('请先登录', 401, 401);
      var arr2 = watchCodes(uid3);
      var idx = arr2.indexOf(wd[1]);
      if (idx < 0) return fail('自选中没有这只股票', 4004);
      arr2.splice(idx, 1);
      saveDB();
      return ok({ code: wd[1] }, '已移出自选');
    }
    if (p === '/admin/stat/overview' && method === 'GET') return handleAdminOverview(init);
    var adm = /^\/admin\/(news|stocks|users)(?:\/([^/]+))?$/.exec(p);
    if (adm) {
      if (method === 'GET') return handleAdminList(adm[1], u, init);
      return handleAdminSave(adm[1], adm[2], method, init);
    }

    if (p === '/ai/providers' && method === 'GET') {
      return ok({
        list: [
          { id: 'siliconflow', name: '硅基流动', model: 'deepseek-ai/DeepSeek-V3', ready: true },
          { id: 'qiniu', name: '七牛云', model: 'qwen/qwen3.8-flash-next', ready: false }
        ],
        default: 'siliconflow'
      }, '平台列表');
    }
    if (p === '/ai/sessions' || /^\/ai\/sessions\/\d+/.test(p)) {
      return handleSessions(p.slice(3), method, init);
    }
    if (p === '/ai/chat' && method === 'POST') return handleChat(init);
    if (p.indexOf('/ai/kb/') === 0 || p === '/ai/kb/files') {
      return handleKb(p.slice(3), method, init);
    }
    if (p === '/ai/harness/schema' && method === 'GET') {
      return ok({
        path: {
          input: 'text',
          steps: ['extract', 'validate', 'execute'],
          fields: ['price', 'changePct', 'amount', 'turnoverRate', 'amplitude', 'pe', 'marketCap'],
          ops: ['gt', 'gte', 'lt', 'lte', 'eq', 'between']
        }
      }, '结构说明');
    }
    if (p === '/ai/harness/screen' && method === 'POST') return handleScreen(init);

    return fail('演示环境未实现该接口：' + u.pathname, 4040);
  }

  /* ============================================================
     七、安装 fetch 拦截
     ============================================================ */

  readyPromise = init();

  window.fetch = function (input, init) {
    var url;
    try {
      url = new URL(typeof input === 'string' ? input : input.url, location.href);
    } catch (e) {
      return realFetch ? realFetch(input, init) : Promise.reject(e);
    }
    if (!/^\/api(\/|$)/.test(url.pathname)) {
      return realFetch ? realFetch(input, init) : Promise.reject(new Error('fetch 不可用'));
    }
    var method = String((init && init.method) || 'GET').toUpperCase();
    return readyPromise.then(function () {
      return route(url, method, init || {});
    }).catch(function (e) {
      return fail('演示数据加载失败：' + e.message, 5000, 500);
    });
  };
})();
