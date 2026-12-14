/**
 * zhu_ai_chat.js —— AI 投研助手（多轮对话）
 * 学号：24001010915  姓名：朱思冰
 * 依赖：zhu_common.js（提示条 zhuCommon.toast）
 * 说明：所有变量与函数名以 zhu_ 开头，事件绑定放在 DOMContentLoaded 之后
 */
(function () {
  'use strict';

  var zhuApi = '/api/ai';

  /* ---------- 全局状态 ---------- */
  var zhuState = {
    sid: 0,           // 当前会话 id，0 表示还没建
    sending: false,   // 是否正在等待回复（防止连点）
    provider: '',     // 当前平台
    useKb: true       // 是否带知识库检索
  };

  /* ---------- 元素引用 ---------- */
  var zhuEl = {
    chat: document.getElementById('zhuChat'),
    input: document.getElementById('zhuInput'),
    send: document.getElementById('zhuSend'),
    provider: document.getElementById('zhuProvider'),
    useKb: document.getElementById('zhuUseKb'),
    dot: document.getElementById('zhuDot'),
    sessBtn: document.getElementById('zhuSessBtn'),
    newBtn: document.getElementById('zhuNewBtn'),
    drawer: document.getElementById('zhuDrawer'),
    drawerMask: document.getElementById('zhuDrawerMask'),
    drawerNew: document.getElementById('zhuDrawerNew'),
    sessList: document.getElementById('zhuSessList')
  };

  /* ============================================================
     一、工具函数
     ============================================================ */

  /* 转义 HTML，防止模型输出里的尖括号被当成标签执行 */
  function zhuEsc(zhuS) {
    return String(zhuS == null ? '' : zhuS)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 把模型回答里的 **加粗** 和 `代码` 简单渲染出来 */
  function zhuRich(zhuS) {
    var zhuOut = zhuEsc(zhuS);
    zhuOut = zhuOut.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    zhuOut = zhuOut.replace(/`([^`]+)`/g, '<code>$1</code>');
    return zhuOut;
  }

  function zhuToast(zhuMsg) {
    if (window.zhuCommon && zhuCommon.toast) zhuCommon.toast(zhuMsg);
  }

  /* 统一请求封装：返回 data 字段，失败抛错
     按项目约定，请求与响应都打印到控制台，便于观察提示词与返回内容 */
  function zhuFetch(zhuUrl, zhuOpts) {
    return fetch(zhuApi + zhuUrl, zhuOpts).then(function (zhuR) {
      return zhuR.json().catch(function () {
        throw new Error('服务返回了非 JSON 内容，请确认后端已启动');
      });
    }).then(function (zhuD) {
      if (zhuD.code !== 0) {
        console.error('[AI 请求失败] ' + zhuUrl + ' →', zhuD);
        var zhuErr = new Error(zhuD.msg || ('请求失败（code ' + zhuD.code + '）'));
        zhuErr.code = zhuD.code;
        throw zhuErr;
      }
      console.log('[AI 响应] ' + zhuUrl + ' →', zhuD.data);
      return zhuD.data;
    });
  }

  /* ============================================================
     二、消息渲染
     ============================================================ */

  /* 追加一条消息气泡
     zhuRole: 'ai' | 'me'
     zhuMeta: 可选的元信息 HTML（只用于 ai） */
  function zhuAddMsg(zhuRole, zhuText, zhuMeta) {
    /* 如果是第一条真实消息，先清掉欢迎页 */
    var zhuHello = zhuEl.chat.querySelector('.zhu-ai-hello');
    if (zhuHello) zhuEl.chat.innerHTML = '';

    var zhuWrap = document.createElement('div');
    zhuWrap.className = 'zhu-msg' + (zhuRole === 'me' ? ' zhu-me' : '');

    var zhuAv = document.createElement('div');
    zhuAv.className = 'zhu-msg-av';
    zhuAv.textContent = zhuRole === 'me' ? '我' : 'AI';

    var zhuBody = document.createElement('div');
    zhuBody.className = 'zhu-msg-body';

    var zhuBubble = document.createElement('div');
    zhuBubble.className = 'zhu-bubble';
    zhuBubble.innerHTML = zhuRole === 'me' ? zhuEsc(zhuText) : zhuRich(zhuText);

    zhuBody.appendChild(zhuBubble);

    if (zhuMeta) {
      var zhuMetaEl = document.createElement('div');
      zhuMetaEl.className = 'zhu-msg-meta';
      zhuMetaEl.innerHTML = zhuMeta;
      zhuBody.appendChild(zhuMetaEl);
    }

    zhuWrap.appendChild(zhuAv);
    zhuWrap.appendChild(zhuBody);
    zhuEl.chat.appendChild(zhuWrap);
    zhuScrollBottom();
    return zhuWrap;
  }

  /* 插入"正在输入"占位，返回句柄用于后续替换 */
  function zhuAddTyping() {
    var zhuWrap = document.createElement('div');
    zhuWrap.className = 'zhu-msg';
    zhuWrap.innerHTML =
      '<div class="zhu-msg-av">AI</div>' +
      '<div class="zhu-msg-body"><div class="zhu-bubble">' +
      '<span class="zhu-typing"><i></i><i></i><i></i></span>' +
      '</div></div>';
    zhuEl.chat.appendChild(zhuWrap);
    zhuScrollBottom();
    return zhuWrap;
  }

  function zhuScrollBottom() {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }

  /* 空对话时的欢迎面板 */
  function zhuRenderHello() {
    zhuEl.chat.innerHTML =
      '<div class="zhu-ai-hello">' +
        '<div class="zhu-ai-hello-ico">◎</div>' +
        '<h3>AI 投研助手</h3>' +
        '<p>基于本站知识库与 36 只模拟行情数据回答，<br>不预测点位、不构成投资建议</p>' +
        '<div class="zhu-ai-chips">' +
          '<button class="zhu-ai-chip" type="button">换手率超过 10% 说明什么？</button>' +
          '<button class="zhu-ai-chip" type="button">市盈率低于 10 倍一般是哪些行业？</button>' +
          '<button class="zhu-ai-chip" type="button">振幅 5% 以上代表什么？</button>' +
          '<button class="zhu-ai-chip" type="button">这个项目的核心功能有哪些？</button>' +
        '</div>' +
      '</div>';

    /* 点推荐问题直接填入输入框并发送 */
    Array.prototype.forEach.call(zhuEl.chat.querySelectorAll('.zhu-ai-chip'), function (zhuBtn) {
      zhuBtn.addEventListener('click', function () {
        zhuEl.input.value = zhuBtn.textContent;
        zhuSendMsg();
      });
    });
  }

  /* ============================================================
     三、平台切换
     ============================================================ */

  function zhuLoadProviders() {
    zhuFetch('/providers').then(function (zhuD) {
      zhuEl.provider.innerHTML = '';
      zhuD.list.forEach(function (zhuP) {
        var zhuOpt = document.createElement('option');
        zhuOpt.value = zhuP.id;
        zhuOpt.textContent = zhuP.name + (zhuP.ready ? '' : '（未配置 Key）');
        zhuEl.provider.appendChild(zhuOpt);
      });

      /* 默认选中后端给的默认平台 */
      var zhuDefault = zhuD.default || (zhuD.list[0] && zhuD.list[0].id) || '';
      zhuEl.provider.value = zhuDefault;
      zhuState.provider = zhuDefault;
      zhuUpdateDot(zhuD.list, zhuDefault);
    }).catch(function (zhuE) {
      zhuEl.provider.innerHTML = '<option value="">平台读取失败</option>';
      zhuEl.dot.className = 'zhu-ai-dot zhu-bad';
      zhuToast('平台列表读取失败：' + zhuE.message);
    });
  }

  function zhuUpdateDot(zhuList, zhuId) {
    var zhuHit = null;
    zhuList.forEach(function (zhuP) { if (zhuP.id === zhuId) zhuHit = zhuP; });
    if (zhuHit && zhuHit.ready) {
      zhuEl.dot.className = 'zhu-ai-dot zhu-ok';
      zhuEl.dot.title = zhuHit.name + '·' + zhuHit.model + ' 可用';
    } else {
      zhuEl.dot.className = 'zhu-ai-dot zhu-bad';
      zhuEl.dot.title = '该平台未配置可用的 Key';
    }
  }

  /* ============================================================
     四、会话管理
     ============================================================ */

  function zhuLoadSessions() {
    zhuFetch('/sessions').then(function (zhuD) {
      var zhuList = zhuD.list || [];
      if (!zhuList.length) {
        zhuEl.sessList.innerHTML =
          '<p style="padding:16px 14px;font-size:12px;color:#999;">还没有会话，发一句话就自动建一个</p>';
        return;
      }
      zhuEl.sessList.innerHTML = '';
      zhuList.forEach(function (zhuS) {
        var zhuItem = document.createElement('div');
        zhuItem.className = 'zhu-ai-sessitem' + (Number(zhuS.id) === zhuState.sid ? ' zhu-on' : '');
        zhuItem.innerHTML =
          '<span>' + zhuEsc(zhuS.title || ('会话 ' + zhuS.id)) + '</span>' +
          '<button class="zhu-ai-sessdel" type="button" title="删除">×</button>';

        /* 点条目切换会话 */
        zhuItem.addEventListener('click', function (zhuEv) {
          if (zhuEv.target.classList.contains('zhu-ai-sessdel')) return;
          zhuOpenSession(zhuS.id);
        });

        /* 点叉删除会话 */
        zhuItem.querySelector('.zhu-ai-sessdel').addEventListener('click', function (zhuEv) {
          zhuEv.stopPropagation();
          if (!confirm('删除这个会话及其全部消息？')) return;
          zhuFetch('/sessions/' + zhuS.id, { method: 'DELETE' }).then(function () {
            zhuToast('会话已删除');
            if (Number(zhuS.id) === zhuState.sid) zhuResetChat();
            zhuLoadSessions();
          }).catch(function (zhuE) {
            zhuToast('删除失败：' + zhuE.message);
          });
        });

        zhuEl.sessList.appendChild(zhuItem);
      });
    }).catch(function (zhuE) {
      zhuEl.sessList.innerHTML =
        '<p style="padding:16px 14px;font-size:12px;color:#c22;">读取失败：' + zhuEsc(zhuE.message) + '</p>';
    });
  }

  /* 打开一个已有会话，把历史消息渲染出来 */
  function zhuOpenSession(zhuId) {
    zhuState.sid = Number(zhuId);
    zhuCloseDrawer();
    zhuEl.chat.innerHTML = '<p style="text-align:center;font-size:12px;color:#999;padding:20px;">加载中…</p>';

    zhuFetch('/sessions/' + zhuId + '/messages').then(function (zhuD) {
      var zhuMsgs = zhuD.list || [];
      if (!zhuMsgs.length) {
        zhuRenderHello();
        return;
      }
      zhuEl.chat.innerHTML = '';
      zhuMsgs.forEach(function (zhuM) {
        var zhuIsMe = zhuM.role === 'user';
        var zhuMeta = '';
        /* 历史消息表里只存正文与 tokens，没有模型名；有 tokens 就显示字数 */
        if (!zhuIsMe && zhuM.tokens) {
          zhuMeta = zhuM.tokens + ' tokens';
        }
        zhuAddMsg(zhuIsMe ? 'me' : 'ai', zhuM.content, zhuMeta);
      });
      zhuLoadSessions();
    }).catch(function (zhuE) {
      zhuEl.chat.innerHTML =
        '<p style="text-align:center;font-size:12px;color:#c22;padding:20px;">加载失败：' + zhuEsc(zhuE.message) + '</p>';
    });
  }

  /* 开始一个全新对话（不立刻建会话，等第一句话再建） */
  function zhuResetChat() {
    zhuState.sid = 0;
    zhuRenderHello();
    zhuEl.input.value = '';
    zhuEl.input.focus();
    zhuLoadSessions();
  }

  /* ============================================================
     五、发送消息
     ============================================================ */

  function zhuSendMsg() {
    if (zhuState.sending) return;

    var zhuText = (zhuEl.input.value || '').trim();
    if (!zhuText) {
      zhuToast('先输入内容');
      zhuEl.input.focus();
      return;
    }

    /* 前端的超长保护：后端限 2000 字，这里提前提示 */
    if (zhuText.length > 2000) {
      zhuToast('内容太长（' + zhuText.length + ' 字），请控制在 2000 字以内');
      return;
    }

    zhuState.sending = true;
    zhuEl.send.disabled = true;
    zhuEl.send.textContent = '…';

    zhuAddMsg('me', zhuText);
    zhuEl.input.value = '';
    zhuEl.input.style.height = 'auto';

    var zhuTyping = zhuAddTyping();
    var zhuStart = Date.now();

    var zhuPayload = {
      sessionId: zhuState.sid || undefined,
      message: zhuText,
      provider: zhuState.provider,
      useKb: zhuState.useKb
    };
    console.log('[发给后端的请求体]', zhuPayload);

    zhuFetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(zhuPayload)
    }).then(function (zhuD) {
      /* 首次对话后端会回传新建的 sessionId */
      if (!zhuState.sid && zhuD.sessionId) zhuState.sid = zhuD.sessionId;

      var zhuMeta = '<em>' + zhuEsc(zhuD.model) + '</em>' +
        '耗时 ' + ((Date.now() - zhuStart) / 1000).toFixed(1) + 's';

      var zhuKb = zhuD.kb || {};
      if (zhuKb.used && zhuKb.hits && zhuKb.hits.length) {
        zhuMeta += ' · 命中知识库 ' + zhuKb.hits.length + ' 片';
      } else if (zhuKb.used) {
        zhuMeta += ' · 知识库无命中';
      }

      var zhuCtx = zhuD.context || {};
      if (zhuCtx.compressed) {
        zhuMeta += ' · 历史已压缩';
      } else if (zhuCtx.usedHistory) {
        zhuMeta += ' · 带 ' + zhuCtx.usedHistory + ' 条历史';
      }

      zhuTyping.querySelector('.zhu-bubble').outerHTML =
        '<div class="zhu-bubble">' + zhuRich(zhuD.reply) + '</div>' +
        '<div class="zhu-msg-meta">' + zhuMeta + '</div>';

      zhuScrollBottom();
      zhuLoadSessions();
    }).catch(function (zhuE) {
      /* 失败时把占位换成错误气泡；若是平台不可用，顺手提示切回默认平台 */
      var zhuMsg = '请求失败：' + zhuEsc(zhuE.message);
      if (zhuState.provider !== 'siliconflow') {
        zhuMsg += '<br><span style="font-size:11.5px;">可以把顶部「模型平台」切回硅基流动继续对话</span>';
      } else {
        zhuMsg += '<br><span style="font-size:11.5px;">确认后端服务已启动、.env 里的 Key 有效</span>';
      }
      zhuTyping.querySelector('.zhu-bubble').outerHTML =
        '<div class="zhu-bubble" style="background:#fff1f0;color:#c22;line-height:1.7;">' +
        zhuMsg + '</div>';
      zhuScrollBottom();
    }).then(function () {
      /* 无论成功失败都解锁输入 */
      zhuState.sending = false;
      zhuEl.send.disabled = false;
      zhuEl.send.textContent = '发送';
      zhuEl.input.focus();
    });
  }

  /* ============================================================
     六、会话抽屉
     ============================================================ */

  function zhuOpenDrawer() {
    zhuEl.drawer.classList.add('zhu-show');
    zhuEl.drawerMask.classList.add('zhu-show');
    zhuLoadSessions();
  }

  function zhuCloseDrawer() {
    zhuEl.drawer.classList.remove('zhu-show');
    zhuEl.drawerMask.classList.remove('zhu-show');
  }

  /* ============================================================
     七、事件绑定与初始化
     ============================================================ */

  document.addEventListener('DOMContentLoaded', function () {
    zhuLoadProviders();
    zhuRenderHello();

    zhuEl.send.addEventListener('click', zhuSendMsg);

    /* Ctrl + Enter 也发送，普通 Enter 换行 */
    zhuEl.input.addEventListener('keydown', function (zhuEv) {
      if (zhuEv.key === 'Enter' && (zhuEv.ctrlKey || zhuEv.metaKey)) {
        zhuEv.preventDefault();
        zhuSendMsg();
      }
    });

    /* 输入框随内容自动增高，最高 96px */
    zhuEl.input.addEventListener('input', function () {
      zhuEl.input.style.height = 'auto';
      zhuEl.input.style.height = Math.min(zhuEl.input.scrollHeight, 96) + 'px';
    });

    /* 平台切换：只改状态，不发请求，下一句对话生效 */
    zhuEl.provider.addEventListener('change', function () {
      zhuState.provider = zhuEl.provider.value;
      zhuFetch('/providers').then(function (zhuD) {
        zhuUpdateDot(zhuD.list, zhuState.provider);
      }).catch(function () { /* 忽略 */ });
      zhuToast('已切换到 ' + (zhuEl.provider.selectedOptions[0] || {}).textContent);
    });

    /* 知识库开关 */
    zhuEl.useKb.addEventListener('change', function () {
      zhuState.useKb = zhuEl.useKb.checked;
    });

    /* 抽屉开合 */
    zhuEl.sessBtn.addEventListener('click', zhuOpenDrawer);
    zhuEl.drawerMask.addEventListener('click', zhuCloseDrawer);
    zhuEl.drawerNew.addEventListener('click', function () {
      zhuCloseDrawer();
      zhuResetChat();
    });
    zhuEl.newBtn.addEventListener('click', zhuResetChat);
  });
})();
