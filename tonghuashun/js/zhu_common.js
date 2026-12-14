/**
 * zhu_common.js —— 全站公共脚本（高级网页设计I 期末作品）
 * 作者：24001010915 朱思冰
 * 功能：日期显示 / 涨跌配色切换 / 搜索联想 / 回到顶部 / 轻提示 / 浏览历史记录
 */
(function () {
  'use strict';

  /* ---------- 顶部日期 ---------- */
  function zhuInitDate() {
    var el = document.getElementById('zhuDate');
    if (!el) return;
    var d = new Date();
    var week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    el.textContent = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() +
      '日 星期' + week + '（模拟行情）';
  }

  /* ---------- 涨跌配色：读取本地设置（红涨绿跌 / 绿涨红跌） ---------- */
  function zhuApplyColorMode() {
    if (localStorage.getItem('zhuColorMode') === 'swap') {
      document.body.classList.add('zhu-swap');
    }
  }

  /* ---------- 数字格式化工具 ---------- */
  function zhuFmtPct(v) {
    return (v > 0 ? '+' : '') + v.toFixed(2) + '%';
  }
  function zhuCls(v) {
    return v > 0 ? 'zhu-up' : (v < 0 ? 'zhu-down' : 'zhu-flat');
  }

  /* ---------- 顶部搜索联想（数据来自本地 mock 接口） ---------- */
  var zhuStockPool = [];
  function zhuInitSearch() {
    var input = document.getElementById('zhuSearchInput');
    var list = document.getElementById('zhuSearchList');
    if (!input || !list) return;
    zhuApi.stocks({ page: 1, size: 100 }).then(function (d) {
      zhuStockPool = d.list;
    }).catch(function () {});
    input.addEventListener('input', function () {
      var kw = input.value.trim().toLowerCase();
      if (!kw) { list.style.display = 'none'; return; }
      var hits = zhuStockPool.filter(function (s) {
        return s.code.indexOf(kw) > -1 || s.name.toLowerCase().indexOf(kw) > -1;
      }).slice(0, 8);
      if (!hits.length) { list.style.display = 'none'; return; }
      list.innerHTML = hits.map(function (s) {
        return '<li data-code="' + s.code + '"><span class="zhu-s-code">' + s.code +
          '</span><span class="zhu-s-name">' + s.name +
          '</span><span class="zhu-s-pct ' + zhuCls(s.changePct) + '">' + zhuFmtPct(s.changePct) + '</span></li>';
      }).join('');
      list.style.display = 'block';
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') zhuGoStock(input.value.trim());
    });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('li');
      if (li) location.href = 'gupiao.html?code=' + li.dataset.code;
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.zhu-search')) list.style.display = 'none';
    });
    document.getElementById('zhuSearchBtn').addEventListener('click', function () {
      zhuGoStock(input.value.trim());
    });
  }
  function zhuGoStock(kw) {
    if (!kw) return;
    var hit = zhuStockPool.filter(function (s) {
      return s.code === kw || s.name === kw;
    })[0] || zhuStockPool.filter(function (s) {
      return s.code.indexOf(kw) > -1 || s.name.indexOf(kw) > -1;
    })[0];
    if (hit) location.href = 'gupiao.html?code=' + hit.code;
  }

  /* ---------- 回到顶部 ---------- */
  function zhuInitBackTop() {
    var btn = document.getElementById('zhuBackTop');
    if (!btn) return;
    window.addEventListener('scroll', function () {
      btn.classList.toggle('zhu-show', window.scrollY > 300);
    });
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 轻提示 ---------- */
  var zhuToastTimer = null;
  function zhuToast(msg) {
    var el = document.getElementById('zhuToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'zhuToast';
      el.className = 'zhu-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('zhu-show');
    clearTimeout(zhuToastTimer);
    zhuToastTimer = setTimeout(function () { el.classList.remove('zhu-show'); }, 1800);
  }

  /* ---------- 头部登录态 ---------- */
  function zhuInitHeaderUser() {
    var box = document.getElementById('zhuHeaderUser');
    if (!box) return;
    var user = zhuApi.user();
    if (user && (user.nickname || user.name)) {
      box.innerHTML = '<a href="wode.html"><img src="img/avatar/zhu_avatar.jpg" alt="头像"></a>' +
        '<a href="wode.html">' + (user.nickname || user.name) + '</a><span style="color:#ddd">|</span>' +
        '<a href="javascript:;" id="zhuLogout">退出</a>';
      var lo = document.getElementById('zhuLogout');
      lo.addEventListener('click', function () {
        zhuApi.clearLogin();
        zhuToast('已退出登录');
        setTimeout(function () { location.reload(); }, 600);
      });
    } else {
      box.innerHTML = '<a href="login.html">登录</a><span style="color:#ddd">|</span><a href="register.html">注册</a>';
    }
  }

  /* ---------- 浏览历史（"我的"页展示用） ---------- */
  function zhuRecordVisit(title) {
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem('zhuHistory') || '[]'); } catch (e) {}
    arr.unshift({ title: title, page: location.pathname.split('/').pop(), time: new Date().toLocaleString('zh-CN', { hour12: false }) });
    localStorage.setItem('zhuHistory', JSON.stringify(arr.slice(0, 20)));
  }

  /* ---------- DOM 就绪后统一初始化 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    zhuApplyColorMode();
    zhuInitDate();
    zhuInitSearch();
    zhuInitBackTop();
    zhuInitHeaderUser();
    if (document.body.dataset.zhuPage) zhuRecordVisit(document.body.dataset.zhuPage);
  });

  /* 暴露给各页面脚本使用的公共工具 */
  window.zhuCommon = {
    fmtPct: zhuFmtPct,
    cls: zhuCls,
    toast: zhuToast,
    fmtAmount: function (yi) { return yi >= 10000 ? (yi / 10000).toFixed(2) + '万亿' : yi.toFixed(2) + '亿'; }
  };
})();
