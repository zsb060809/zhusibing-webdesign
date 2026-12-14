/**
 * zhu_cloud.js —— 云端会话存档（直接调 Supabase REST 接口取数）
 * 学号：24001010915  姓名：朱思冰
 *
 * 和之前几个 AI 页面的区别：
 *   ai-chat.js 走 /api/ai/*，那是本机 Express 后端；
 *   这个页面不走后端，浏览器直接请求 Supabase 的 REST 接口。
 *   接口是在建表时 Supabase 自动生成的，表结构什么样，接口就什么样。
 *
 * 用到的三个接口：
 *   GET /rest/v1/zhu_cloud_session?select=*&order=updated_at.desc
 *   GET /rest/v1/zhu_cloud_message?select=*&session_id=in.(...)
 *   GET /rest/v1/zhu_cloud_doc?select=id
 *
 * 配置说明：
 *   URL 与 anon key 写在下面 ZHU_CL_CFG 里。anon key 是公开可用的
 *   匿名密钥，权限由数据库的 RLS 策略决定，不等于数据库密码。
 *   数据库密码任何时候都不进前端代码。
 */
(function () {
  'use strict';

  /* ---------- 云端配置 ---------- */
  var ZHU_CL_CFG = {
    url: 'https://immeywiprlawqnkkquby.supabase.co',
    /* publishable key（新界面叫法，等同 anon public）：
       它是给浏览器用的公开密钥，权限完全由数据库的 RLS 策略决定，
       与数据库密码是两回事，密码任何时候都不进前端。 */
    key: 'sb_publishable_7Mhe5wBujfumOF8PEv_Ylg_JtlctQYZ'
  };

  var ZHU_CL_API = ZHU_CL_CFG.url ? ZHU_CL_CFG.url + '/rest/v1' : '';

  /* ---------- 全局状态 ---------- */
  var zhuClState = {
    sessions: [],     // 会话列表
    messages: [],     // 所有消息（按 session_id 分组后使用）
    filter: 'all',    // 当前筛选的平台
    loading: false
  };

  /* ---------- 元素引用 ---------- */
  var zhuClEl = {
    list: document.getElementById('zhuClList'),
    dot: document.getElementById('zhuClDot'),
    status: document.getElementById('zhuClStatus'),
    title: document.getElementById('zhuClTitle'),
    sub: document.getElementById('zhuClSub'),
    stat: document.getElementById('zhuClStat'),
    tabs: document.getElementById('zhuClTabs'),
    numSess: document.getElementById('zhuClNumSess'),
    numMsg: document.getElementById('zhuClNumMsg'),
    numDoc: document.getElementById('zhuClNumDoc'),
    refresh: document.getElementById('zhuClRefresh')
  };

  /* ==================== 工具函数 ==================== */

  /* 转义 HTML：消息正文来自用户输入，直接拼进 innerHTML 会有 XSS 风险 */
  function zhuClEsc(zhuS) {
    return String(zhuS == null ? '' : zhuS)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* 时间格式化：今天显示时分，其余显示月日 */
  function zhuClTime(zhuIso) {
    if (!zhuIso) return '';
    var zhuD = new Date(zhuIso);
    if (isNaN(zhuD.getTime())) return '';
    var zhuNow = new Date();
    var zhuPad = function (n) { return n < 10 ? '0' + n : '' + n; };
    if (zhuD.toDateString() === zhuNow.toDateString()) {
      return zhuPad(zhuD.getHours()) + ':' + zhuPad(zhuD.getMinutes());
    }
    return (zhuD.getMonth() + 1) + '月' + zhuD.getDate() + '日';
  }

  /* 统一的 REST 请求封装：自动带 apikey 与 Authorization 头 */
  function zhuClFetch(zhuPath) {
    if (!ZHU_CL_API) {
      return Promise.reject(new Error('尚未填写 Supabase 项目地址与 anon key'));
    }
    return fetch(ZHU_CL_API + zhuPath, {
      headers: {
        /* apikey 是 Supabase 识别项目的凭据，两个头缺一不可 */
        'apikey': ZHU_CL_CFG.key,
        'Authorization': 'Bearer ' + ZHU_CL_CFG.key,
        'Accept': 'application/json'
      }
    }).then(function (zhuR) {
      if (!zhuR.ok) {
        /* REST 出错时会返回 JSON 说明原因，尽量把它带出来而不是只报状态码 */
        return zhuR.text().then(function (zhuTxt) {
          var zhuMsg = 'HTTP ' + zhuR.status;
          try {
            var zhuJ = JSON.parse(zhuTxt);
            if (zhuJ && (zhuJ.message || zhuJ.hint)) {
              zhuMsg += '：' + (zhuJ.message || zhuJ.hint);
            }
          } catch (zhuE) { /* 不是 JSON 就只报状态码 */ }
          throw new Error(zhuMsg);
        });
      }
      return zhuR.json();
    });
  }

  /* ==================== 状态显示 ==================== */

  function zhuClSetStatus(zhuOk, zhuTitle, zhuSub) {
    zhuClEl.dot.className = 'zhu-cl-dot ' + (zhuOk === null ? '' : (zhuOk ? 'zhu-ok' : 'zhu-bad'));
    zhuClEl.status.className = 'zhu-cl-status' + (zhuOk === false ? ' zhu-bad' : '');
    zhuClEl.title.textContent = zhuTitle;
    zhuClEl.sub.textContent = zhuSub;
  }

  /* 从项目 URL 里取出 project-ref，只显示前 4 位，其余打码 */
  function zhuClMaskedRef() {
    var zhuM = /https:\/\/([a-z0-9]+)\.supabase\.co/.exec(ZHU_CL_CFG.url || '');
    if (!zhuM) return 'XXXX';
    var zhuRef = zhuM[1];
    /* 提交作业要求敏感信息打码，这里前 4 位可见、后面全星号 */
    return zhuRef.slice(0, 4) + new Array(Math.max(1, zhuRef.length - 3)).join('*');
  }

  /* ==================== 渲染 ==================== */

  /* 按会话 id 把消息分组，避免每条卡片都去数组里 find 一遍 */
  function zhuClGroup() {
    var zhuMap = {};
    zhuClState.messages.forEach(function (zhuM) {
      if (!zhuMap[zhuM.session_id]) zhuMap[zhuM.session_id] = [];
      zhuMap[zhuM.session_id].push(zhuM);
    });
    return zhuMap;
  }

  function zhuClBadge(zhuProvider) {
    var zhuCls = zhuProvider === '七牛' ? 'zhu-b-qn' : 'zhu-b-sf';
    return '<span class="zhu-cl-badge ' + zhuCls + '">' + zhuClEsc(zhuProvider) + '</span>';
  }

  /* 单条消息行的 HTML */
  function zhuClMsgHtml(zhuM) {
    var zhuA = zhuM.role === 'assistant';
    return '<div class="zhu-cl-msg' + (zhuA ? ' zhu-a' : '') + '">' +
      '<span class="zhu-cl-msg-role">' + (zhuA ? 'AI' : '我') + '</span>' +
      '<span class="zhu-cl-msg-txt">' + zhuClEsc(zhuM.content) + '</span>' +
    '</div>';
  }

  function zhuClRender() {
    var zhuMap = zhuClGroup();

    /* 按平台筛选；all 表示不过滤 */
    var zhuList = zhuClState.sessions.filter(function (zhuS) {
      return zhuClState.filter === 'all' || zhuS.provider === zhuClState.filter;
    });

    if (!zhuList.length) {
      zhuClEl.list.innerHTML =
        '<div class="zhu-cl-empty"><strong>这个筛选下没有会话</strong>' +
        '换一个平台标签看看，或者先到 Supabase 的 Table Editor 插几条数据。</div>';
      return;
    }

    zhuClEl.list.innerHTML = zhuList.map(function (zhuS) {
      var zhuMsgs = zhuMap[zhuS.id] || [];
      /* 卡片里最多展示 3 条消息，剩下的用一行文字带过，不撑高页面 */
      var zhuShow = zhuMsgs.slice(0, 3);
      var zhuRest = zhuMsgs.length - zhuShow.length;

      return '<article class="zhu-cl-card">' +
        '<div class="zhu-cl-card-hd">' +
          '<div class="zhu-cl-card-title">' + zhuClEsc(zhuS.title) + '</div>' +
          zhuClBadge(zhuS.provider) +
        '</div>' +
        '<div class="zhu-cl-meta">' +
          '<span>' + zhuClTime(zhuS.updated_at) + '</span>' +
          '<span>' + (zhuS.msg_count || 0) + ' 条消息</span>' +
        '</div>' +
        (zhuShow.length
          ? '<div class="zhu-cl-msgs">' + zhuShow.map(zhuClMsgHtml).join('') + '</div>'
          : '') +
        (zhuRest > 0 ? '<div class="zhu-cl-more">另有 ' + zhuRest + ' 条消息</div>' : '') +
      '</article>';
    }).join('');
  }

  /* ==================== 数据加载 ==================== */

  function zhuClLoad() {
    if (zhuClState.loading) return;
    zhuClState.loading = true;
    zhuClEl.refresh.disabled = true;

    /* GitHub Pages 静态演示：不请求已下线的 Supabase 项目，展示本地快照 */
    if (window.__ZHU_GH_DEMO__) {
      zhuClState.sessions = [
        { id: 1, title: '换手率高说明什么', provider: '硅基流动', msg_count: 4, updated_at: new Date().toISOString() },
        { id: 2, title: '白酒板块最近怎么看', provider: '七牛', msg_count: 2, updated_at: new Date(Date.now() - 86400000).toISOString() }
      ];
      zhuClState.messages = [
        { id: 1, session_id: 1, role: 'user', content: '换手率高说明什么？' },
        { id: 2, session_id: 1, role: 'assistant', content: '换手率反映筹码交换的活跃程度，要结合股价位置和成交额一起看。' },
        { id: 3, session_id: 1, role: 'user', content: '那低位高换手呢？' },
        { id: 4, session_id: 1, role: 'assistant', content: '低位温和放量可能是资金关注，但需要后续量价配合确认。' },
        { id: 5, session_id: 2, role: 'user', content: '白酒板块最近怎么看？' },
        { id: 6, session_id: 2, role: 'assistant', content: '可以关注批价、渠道库存和合同负债变化，单看日涨跌意义不大。' }
      ];
      zhuClSetStatus(true, '演示数据（Supabase 快照）', 'GitHub Pages 静态演示 · 不发起外部请求');
      zhuClEl.numSess.textContent = zhuClState.sessions.length;
      zhuClEl.numMsg.textContent = zhuClState.messages.length;
      zhuClEl.numDoc.textContent = '1';
      zhuClEl.stat.hidden = false;
      zhuClEl.tabs.hidden = false;
      zhuClRender();
      zhuClState.loading = false;
      zhuClEl.refresh.disabled = false;
      return;
    }

    zhuClSetStatus(null, '正在连接 Supabase…', '数据来自云端数据库，不经过本地后端');
    zhuClEl.list.innerHTML = '<div class="zhu-cl-loading">读取中…</div>';

    /* 三个请求互不依赖，一起发出去，谁先回来算谁的 */
    Promise.all([
      zhuClFetch('/zhu_cloud_session?select=*&order=updated_at.desc'),
      zhuClFetch('/zhu_cloud_message?select=*&order=id.asc'),
      zhuClFetch('/zhu_cloud_doc?select=id')
    ]).then(function (zhuRes) {
      zhuClState.sessions = zhuRes[0] || [];
      zhuClState.messages = zhuRes[1] || [];

      zhuClSetStatus(
        true,
        '已连接 Supabase（项目 ' + zhuClMaskedRef() + '）',
        '三张表读取成功 · ' + zhuClTime(new Date().toISOString()) + ' 更新'
      );

      zhuClEl.numSess.textContent = zhuClState.sessions.length;
      zhuClEl.numMsg.textContent = zhuClState.messages.length;
      zhuClEl.numDoc.textContent = (zhuRes[2] || []).length;
      zhuClEl.stat.hidden = false;
      zhuClEl.tabs.hidden = false;

      zhuClRender();
    }).catch(function (zhuE) {
      zhuClSetStatus(false, '连接失败', zhuE.message);
      zhuClEl.stat.hidden = true;
      zhuClEl.tabs.hidden = true;
      zhuClEl.list.innerHTML =
        '<div class="zhu-cl-empty"><strong>没能从云端读到数据</strong>' +
        '检查三点：项目是否被暂停、anon key 是否填对、表是否开了匿名读策略。</div>';
    }).then(function () {
      zhuClState.loading = false;
      zhuClEl.refresh.disabled = false;
    });
  }

  /* ==================== 事件绑定 ==================== */

  document.addEventListener('DOMContentLoaded', function () {
    zhuClEl.refresh.addEventListener('click', zhuClLoad);

    /* 平台筛选：用事件委托，标签是动态的也照样能点 */
    zhuClEl.tabs.addEventListener('click', function (zhuEv) {
      var zhuBtn = zhuEv.target.closest('.zhu-cl-tab');
      if (!zhuBtn) return;
      Array.prototype.forEach.call(
        zhuClEl.tabs.querySelectorAll('.zhu-cl-tab'),
        function (zhuB) { zhuB.classList.remove('zhu-on'); }
      );
      zhuBtn.classList.add('zhu-on');
      zhuClState.filter = zhuBtn.getAttribute('data-filter');
      zhuClRender();
    });

    zhuClLoad();
  });
})();
