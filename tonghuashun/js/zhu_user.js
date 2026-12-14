/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_user.js —— 登录页 / 注册页 / 个人中心 三页脚本
 *
 * 登录：表单正则校验 → canvas 图形验证码比对 → 调 /api/user/login 拿 token
 * 注册：多字段正则校验 → 调 /api/user/register → 自动回登录页
 * 个人中心：读取 /api/user/me 展示信息，自选股走 /api/watch
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;
  var toast = window.zhuCommon.toast;

  /* ================= 公共：canvas 图形验证码 ================= */
  var zhuCaptchaText = '';

  function zhuMakeCaptcha(cvsId) {
    var cvs = document.getElementById(cvsId);
    if (!cvs) return null;
    var ctx = cvs.getContext('2d');
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    zhuCaptchaText = '';
    for (var i = 0; i < 4; i++) {
      zhuCaptchaText += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    var w = cvs.width, h = cvs.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f7f8fa';
    ctx.fillRect(0, 0, w, h);
    /* 干扰线：4 条半透明红线 */
    for (var l = 0; l < 4; l++) {
      ctx.strokeStyle = 'rgba(226,53,47,' + (0.15 + Math.random() * 0.2) + ')';
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }
    /* 字符：随机字号 + 随机角度 */
    for (var c = 0; c < 4; c++) {
      ctx.save();
      ctx.font = 'bold ' + (18 + Math.random() * 4) + 'px Georgia';
      ctx.fillStyle = ['#e2352f', '#4a90d9', '#0da35e', '#9b59b6'][c];
      ctx.translate(14 + c * (w / 4.4), h - 10);
      ctx.rotate((Math.random() - 0.5) * 0.5);
      ctx.fillText(zhuCaptchaText.charAt(c), 0, 0);
      ctx.restore();
    }
    return cvs;
  }

  /* 显示/清除某字段的错误提示 */
  function zhuSetErr(id, msg) {
    var el = document.getElementById(id);
    if (el) el.textContent = msg || '';
    return !msg;
  }

  /* ================= 登录页 ================= */
  function zhuInitLogin() {
    var form = document.getElementById('zhuLoginForm');
    if (!form) return;

    zhuMakeCaptcha('zhuCaptchaCvs');
    document.getElementById('zhuCaptchaCvs').addEventListener('click', function () {
      zhuMakeCaptcha('zhuCaptchaCvs');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var acc = document.getElementById('zhuLoginAccount').value.trim();
      var pwd = document.getElementById('zhuLoginPwd').value;
      var cap = document.getElementById('zhuLoginCaptcha').value.trim();
      var ok = true;

      /* 正则校验：账号 11 位手机号或 8-12 位学号 */
      ok = zhuSetErr('zhuErrAccount', /^1\d{10}$|^\d{8,12}$/.test(acc) ? '' : '请输入 11 位手机号或 8-12 位学号') && ok;
      ok = zhuSetErr('zhuErrPwd', pwd.length >= 6 && pwd.length <= 16 ? '' : '密码长度需为 6-16 位') && ok;
      ok = zhuSetErr('zhuErrCaptcha', cap.toUpperCase() === zhuCaptchaText ? '' : '图形验证码不正确') && ok;
      if (!ok) { zhuMakeCaptcha('zhuCaptchaCvs'); return; }

      var btn = document.getElementById('zhuLoginBtn');
      btn.disabled = true;
      btn.textContent = '登录中...';

      zhuApi.login(acc, pwd).then(function (d) {
        zhuApi.saveLogin(d);
        toast('登录成功，欢迎回来，' + d.user.nickname);
        var back = new URLSearchParams(location.search).get('redirect');
        setTimeout(function () {
          location.href = back ? decodeURIComponent(back) : 'index.html';
        }, 700);
      }).catch(function (err) {
        toast(err.message || '登录失败');
        zhuSetErr('zhuErrPwd', err.message || '');
        zhuMakeCaptcha('zhuCaptchaCvs');
        btn.disabled = false;
        btn.textContent = '登 录';
      });
    });
  }

  /* ================= 注册页 ================= */
  function zhuInitRegister() {
    var form = document.getElementById('zhuRegForm');
    if (!form) return;

    zhuMakeCaptcha('zhuRegCaptchaCvs');
    document.getElementById('zhuRegCaptchaCvs').addEventListener('click', function () {
      zhuMakeCaptcha('zhuRegCaptchaCvs');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var acc = document.getElementById('zhuRegAccount').value.trim();
      var nick = document.getElementById('zhuRegNick').value.trim();
      var pwd = document.getElementById('zhuRegPwd').value;
      var pwd2 = document.getElementById('zhuRegPwd2').value;
      var phone = document.getElementById('zhuRegPhone').value.trim();
      var email = document.getElementById('zhuRegEmail').value.trim();
      var cap = document.getElementById('zhuRegCaptcha').value.trim();
      var ok = true;

      ok = zhuSetErr('zhuRegErrAccount', /^1\d{10}$|^\d{8,12}$/.test(acc) ? '' : '账号需为 11 位手机号或 8-12 位学号') && ok;
      ok = zhuSetErr('zhuRegErrPwd', /^(?=.*[A-Za-z0-9]).{6,16}$/.test(pwd) ? '' : '密码需 6-16 位，至少含字母或数字') && ok;
      ok = zhuSetErr('zhuRegErrPwd2', pwd2 === pwd && pwd2 ? '' : '两次输入的密码不一致') && ok;
      ok = zhuSetErr('zhuRegErrPhone', !phone || /^1\d{10}$/.test(phone) ? '' : '手机号格式不正确') && ok;
      ok = zhuSetErr('zhuRegErrEmail', !email || /^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(email) ? '' : '邮箱格式不正确') && ok;
      ok = zhuSetErr('zhuRegErrCaptcha', cap.toUpperCase() === zhuCaptchaText ? '' : '图形验证码不正确') && ok;
      if (!ok) { zhuMakeCaptcha('zhuRegCaptchaCvs'); return; }

      var btn = document.getElementById('zhuRegBtn');
      btn.disabled = true;
      btn.textContent = '提交中...';

      zhuApi.register({
        account: acc, nickname: nick, password: pwd, phone: phone, email: email
      }).then(function () {
        toast('注册成功，请登录');
        setTimeout(function () { location.href = 'login.html'; }, 900);
      }).catch(function (err) {
        toast(err.message || '注册失败');
        zhuSetErr('zhuRegErrAccount', err.message || '');
        zhuMakeCaptcha('zhuRegCaptchaCvs');
        btn.disabled = false;
        btn.textContent = '注 册';
      });
    });
  }

  /* ================= 个人中心 ================= */
  function zhuInitUserCenter() {
    var body = document.getElementById('zhuMyWatchBody');
    if (!body) return;

    /* —— 用户信息：走 /api/user/me，token 有效才拿得到 —— */
    var u = zhuApi.user();
    var nameEl = document.getElementById('zhuMyName');
    var subEl = document.getElementById('zhuMySub');
    if (u && nameEl) {
      nameEl.textContent = u.nickname || u.account;
      zhuApi.me().then(function (d) {
        if (subEl) {
          subEl.textContent = '账号 ' + d.account + ' · ' +
            (d.role === 'admin' ? '管理员' : '普通用户') +
            (d.last_login ? ' · 上次登录 ' + d.last_login : '');
        }
      }).catch(function () {});
    } else if (nameEl) {
      nameEl.textContent = '未登录';
      if (subEl) subEl.innerHTML = '<a href="login.html" style="color:#fff;text-decoration:underline">点击登录</a>';
    }

    /* —— 涨跌配色单选（本地存储持久化） —— */
    var mode = localStorage.getItem('zhuColorMode') || 'std';
    document.querySelectorAll('input[name="zhuColor"]').forEach(function (r) {
      r.checked = (r.value === mode);
      r.addEventListener('change', function () {
        localStorage.setItem('zhuColorMode', r.value);
        document.body.classList.toggle('zhu-swap', r.value === 'swap');
        toast(r.value === 'swap' ? '已切换为绿涨红跌' : '已恢复红涨绿跌');
      });
    });

    /* —— 刷新频率 —— */
    var sel = document.getElementById('zhuRefreshSel');
    if (sel) {
      sel.value = localStorage.getItem('zhuRefresh') || '3000';
      sel.addEventListener('change', function () {
        localStorage.setItem('zhuRefresh', sel.value);
        toast('刷新频率已保存：' + sel.value / 1000 + ' 秒');
      });
    }

    /* —— 浏览历史 —— */
    function zhuRenderHistory() {
      var arr = [];
      try { arr = JSON.parse(localStorage.getItem('zhuHistory') || '[]'); } catch (e) {}
      var ul = document.getElementById('zhuHistoryList');
      if (!ul) return;
      ul.innerHTML = arr.length ? arr.slice(0, 8).map(function (h) {
        return '<li><span>' + h.title + '</span><span class="zhu-h-time">' + h.time + '</span></li>';
      }).join('') : '<li><span style="color:#999">暂无浏览记录</span></li>';
    }
    zhuRenderHistory();
    var clearHis = document.getElementById('zhuClearHistory');
    if (clearHis) {
      clearHis.addEventListener('click', function () {
        localStorage.removeItem('zhuHistory');
        zhuRenderHistory();
        toast('浏览历史已清空');
      });
    }
    var clearAll = document.getElementById('zhuClearAll');
    if (clearAll) {
      clearAll.addEventListener('click', function () {
        if (!confirm('将清除浏览历史与本地设置（不影响服务器账号），确定吗？')) return;
        ['zhuHistory', 'zhuColorMode', 'zhuRefresh'].forEach(function (k) {
          localStorage.removeItem(k);
        });
        toast('本地设置已清除，即将刷新');
        setTimeout(function () { location.reload(); }, 800);
      });
    }

    /* —— 退出登录 —— */
    var lo = document.getElementById('zhuLogoutBtn');
    if (lo) {
      lo.addEventListener('click', function () {
        zhuApi.clearLogin();
        toast('已退出登录');
        setTimeout(function () { location.href = 'index.html'; }, 700);
      });
    }

    /* —— 我的自选：走 /api/watch，需要 token —— */
    if (!zhuApi.isLogin()) {
      body.innerHTML = '<div class="zhu-empty">登录后可同步自选股，<a href="login.html">去登录</a></div>';
      return;
    }
    zhuApi.watchList().then(function (d) {
      var rows = d.list.slice(0, 6);
      body.innerHTML = rows.length ? rows.map(function (s) {
        return '<a class="zhu-row" href="gupiao.html?code=' + s.code + '">' +
          '<span class="zhu-row-main"><span class="zhu-row-name">' + s.name + '</span>' +
          '<span class="zhu-row-sub">' + s.code + '</span></span>' +
          '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
          '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></a>';
      }).join('') : '<div class="zhu-empty">暂无自选，<a href="hangqing.html">去添加</a></div>';
    }).catch(function () {
      body.innerHTML = '<div class="zhu-empty">读取自选失败，请重新登录</div>';
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    zhuInitLogin();
    zhuInitRegister();
    zhuInitUserCenter();
  });
})();
