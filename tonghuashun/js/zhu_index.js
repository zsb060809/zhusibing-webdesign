/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_index.js —— 行情首页脚本
 *
 * JS 效果：①大盘数据条加载与刷新 ②轮播图（自动/圆点/触摸滑动）
 *          ③快讯列表循环滚动 ④涨跌幅榜 tab 切换
 *          ⑤滚动监听（顶栏收缩）⑥搜索框聚焦
 * 动画：①涨跌比例条 canvas + requestAnimationFrame 补间（easeOutCubic，700ms）
 *       ②轮播图 opacity 过渡 .45s
 *       ③快讯列表 translateY 过渡 .5s ease
 *       ④顶栏滚动时 box-shadow 过渡 .25s ease
 * 数据：全部来自后端接口 /api/indices、/api/stocks、/api/news、/api/sectors
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;

  /* ========== ① 大盘数据条 ========== */
  function zhuRenderTicker(d) {
    var box = document.getElementById('zhuTickerList');
    if (!box || !d) return;
    var zhuCards = [
      { name: 'A股上涨', price: d.up, pct: d.upRatio, sub: '占比 ' + d.upRatio + '%', bar: true },
      { name: 'A股下跌', price: d.down, pct: -d.upRatio, sub: '占比 ' + (100 - d.upRatio) + '%' },
      { name: '平均涨跌', price: d.avgPct, pct: d.avgPct, sub: d.total + ' 只标的' },
      { name: '两市成交', price: d.amount, pct: 0, sub: '亿元' }
    ];
    box.innerHTML = zhuCards.map(function (it, zhuIdx) {
      var zhuVal = it.name === '两市成交' ? it.price.toFixed(0) : it.price.toFixed(2);
      var zhuPctTxt = it.name === '两市成交' ? it.sub : fmtPct(it.pct);
      /* 第一张卡片下方插入 canvas 涨跌比例条 */
      var zhuBar = it.bar ? '<canvas class="zhu-i-bar" id="zhuRatioBar" width="282" height="60"></canvas>' : '';
      return '<div class="zhu-idx-card">' +
        '<p class="zhu-i-name">' + it.name + '</p>' +
        '<b class="zhu-i-price ' + cls(it.pct) + '">' + zhuVal + '</b>' +
        '<span class="zhu-i-pct ' + cls(it.pct) + '">' + zhuPctTxt + '</span>' +
        '<span class="zhu-i-amt">' + (it.name === '两市成交' ? '亿元' : it.sub) + '</span>' +
        zhuBar + '</div>';
    }).join('');
    /* 数据每次刷新都重放一次比例条动画 */
    zhuDrawRatioBar(d.up, d.down, d.flat);
  }

  /* ========== ①-b 涨跌比例条（canvas + requestAnimationFrame 补间） ========== */
  var zhuBarRaf = null;
  function zhuDrawRatioBar(zhuUp, zhuDown, zhuFlat) {
    var cvs = document.getElementById('zhuRatioBar');
    if (!cvs || !cvs.getContext) return;
    var ctx = cvs.getContext('2d');
    var w = cvs.width, h = cvs.height, r = 10;
    var total = zhuUp + zhuDown + zhuFlat || 1;
    var upW = (zhuUp / total) * w;
    var flatW = (zhuFlat / total) * w;
    var downW = w - upW - flatW;
    var start = null, DUR = 700;

    /* easeOutCubic：前快后缓，条形铺开时有"落定"的观感 */
    function ease(t) { return 1 - Math.pow(1 - t, 3); }

    function roundRect(x, y, ww, hh, rr) {
      if (ww <= 0) return;
      rr = Math.min(rr, ww / 2, hh / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + ww - rr, y);
      ctx.arcTo(x + ww, y, x + ww, y + rr, rr);
      ctx.lineTo(x + ww, y + hh - rr);
      ctx.arcTo(x + ww, y + hh, x + ww - rr, y + hh, rr);
      ctx.lineTo(x + rr, y + hh);
      ctx.arcTo(x, y + hh, x, y + hh - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
      ctx.closePath();
      ctx.fill();
    }

    function frame(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / DUR);
      var k = ease(p);
      ctx.clearRect(0, 0, w, h);
      /* 底色（未长满的部分） */
      ctx.fillStyle = '#f0f0f2';
      roundRect(0, 0, w, h, r);
      /* 上涨：红；下跌：绿；平盘：灰 */
      var wide = w * k;
      ctx.fillStyle = '#e2352f';
      roundRect(0, 0, upW * k, h, r);
      ctx.fillStyle = '#e2352f';
      roundRect(upW * k + flatW * k, 0, Math.max(0, wide - (upW + flatW) * k), h, r);
      if (flatW > 0) {
        ctx.fillStyle = '#c8c8cd';
        roundRect(upW * k, 0, flatW * k, h, 0);
      }
      if (p < 1) {
        zhuBarRaf = requestAnimationFrame(frame);
      } else {
        /* 动画结束后在条上标注"涨 N / 跌 M" */
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif';
        ctx.textBaseline = 'middle';
        var zhuTxt = zhuUp + '涨 / ' + zhuDown + '跌';
        ctx.textAlign = 'center';
        ctx.fillText(zhuTxt, w / 2, h / 2 + 1);
      }
    }
    if (zhuBarRaf) cancelAnimationFrame(zhuBarRaf);
    zhuBarRaf = requestAnimationFrame(frame);
  }

  function zhuLoadTicker() {
    zhuApi.indices().then(zhuRenderTicker).catch(function () {
      var box = document.getElementById('zhuTickerList');
      if (box) box.innerHTML = '<div class="zhu-empty">大盘数据加载失败</div>';
    });
  }

  /* 按“我的”页设置的频率轮询接口，模拟行情刷新 */
  function zhuStartTicker() {
    zhuLoadTicker();
    var gap = parseInt(localStorage.getItem('zhuRefresh') || '15000', 10);
    setInterval(zhuLoadTicker, Math.max(5000, gap));
  }

  /* ========== ② 轮播图 ========== */
  function zhuInitCarousel() {
    var box = document.getElementById('zhuCarousel');
    if (!box) return;
    var items = box.querySelectorAll('.zhu-carousel-item');
    var dots = document.getElementById('zhuCarouselDots');
    var cur = 0, timer = null;
    items.forEach(function (_, i) {
      var d = document.createElement('i');
      if (i === 0) d.className = 'zhu-on';
      d.addEventListener('click', function () { zhuGo(i); });
      dots.appendChild(d);
    });
    function zhuGo(n) {
      cur = (n + items.length) % items.length;
      items.forEach(function (it, i) { it.classList.toggle('zhu-on', i === cur); });
      dots.querySelectorAll('i').forEach(function (d, i) { d.classList.toggle('zhu-on', i === cur); });
    }
    function zhuPlay() { timer = setInterval(function () { zhuGo(cur + 1); }, 4000); }
    box.addEventListener('mouseenter', function () { clearInterval(timer); });
    box.addEventListener('mouseleave', zhuPlay);
    /* 手机端左右滑动切换 */
    var startX = 0;
    box.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 36) zhuGo(cur + (dx < 0 ? 1 : -1));
    });
    zhuPlay();
  }

  /* ========== ③ 快讯列表循环滚动 ========== */
  function zhuStartFlash() {
    zhuApi.news({ page: 1, size: 10 }).then(function (d) {
      var news = d.list;
      var ul = document.getElementById('zhuFlashList');
      if (!ul) return;
      ul.innerHTML = news.map(function (n) {
        return '<li data-id="' + n.id + '"><b>[' + n.tag + ']</b>' + n.title + '</li>';
      }).join('');
      ul.addEventListener('click', function (e) {
        var li = e.target.closest('li');
        if (li) location.href = 'article.html?id=' + li.dataset.id;
      });
      var step = 0, rowH = 0;
      setInterval(function () {
        if (!rowH) {
          var li = ul.querySelector('li');
          rowH = li ? li.offsetHeight + 1 : 34;
        }
        step++;
        ul.style.transform = 'translateY(' + (-step * rowH) + 'px)';
        if (step >= ul.children.length - 3) {
          step = 0;
          setTimeout(function () { ul.style.transition = 'none'; ul.style.transform = 'translateY(0)'; }, 0);
          setTimeout(function () { ul.style.transition = ''; }, 60);
        }
      }, 3000);
    });
  }

  /* ========== ④ 涨跌幅榜 tab 切换 ========== */
  function zhuRenderRankMini(list) {
    document.getElementById('zhuRankMiniBody').innerHTML = list.slice(0, 8).map(function (s) {
      return '<a class="zhu-row" href="gupiao.html?code=' + s.code + '">' +
        '<span class="zhu-row-main"><span class="zhu-row-name">' + s.name + '</span>' +
        '<span class="zhu-row-sub">' + s.code + ' · ' + s.industry + '</span></span>' +
        '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
        '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></a>';
    }).join('');
  }
  function zhuInitRankMini() {
    zhuApi.stockRank('up', 8).then(function (d) {
      zhuRenderRankMini(d.list);
      var tUp = document.getElementById('zhuRankTabUp');
      var tDown = document.getElementById('zhuRankTabDown');
      tUp.addEventListener('click', function () {
        tUp.classList.add('zhu-on'); tDown.classList.remove('zhu-on');
        zhuApi.stockRank('up', 8).then(function (x) { zhuRenderRankMini(x.list); });
      });
      tDown.addEventListener('click', function () {
        tDown.classList.add('zhu-on'); tUp.classList.remove('zhu-on');
        zhuApi.stockRank('down', 8).then(function (x) { zhuRenderRankMini(x.list); });
      });
    });
  }

  /* ========== 板块速览 ========== */
  function zhuInitSectors() {
    zhuApi.sectors().then(function (d) {
      document.getElementById('zhuSectorStrip').innerHTML = d.list.slice(0, 8).map(function (s) {
        return '<div class="zhu-sector-chip ' + (s.changePct >= 0 ? 'zhu-sec-up' : 'zhu-sec-down') + '" ' +
          'data-zhu-go="bankuai.html">' +
          '<h5>' + s.name + '<span class="' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></h5>' +
          '<p>领涨 ' + s.leadStock + ' ' + fmtPct(s.leadPct) + '</p></div>';
      }).join('');
      document.getElementById('zhuSectorStrip').addEventListener('click', function (e) {
        if (e.target.closest('[data-zhu-go]')) location.href = 'bankuai.html';
      });
    });
  }

  /* ========== 今日资讯卡片 ========== */
  function zhuInitNewsGrid() {
    zhuApi.news({ page: 1, size: 5 }).then(function (d) {
      document.getElementById('zhuNewsGrid').innerHTML = d.list.map(function (n) {
        return '<a class="zhu-news-row" href="article.html?id=' + n.id + '">' +
          '<span class="zhu-nr-main"><h4>' + n.title + '</h4>' +
          '<p><span class="zhu-tag">' + n.tag + '</span>' + n.source + ' · ' + n.time + '</p></span>' +
          '<img class="zhu-nr-img" src="' + n.img + '" alt="资讯配图"></a>';
      }).join('');
    });
  }

  /* ========== 我的自选：登录后走接口，未登录给提示 ========== */
  function zhuInitMiniWatch() {
    var box = document.getElementById('zhuMiniWatch');
    if (!box) return;
    if (!zhuApi.isLogin()) {
      box.innerHTML = '<div class="zhu-empty"><a href="login.html">登录</a> 后查看我的自选</div>';
      return;
    }
    zhuApi.watchList().then(function (d) {
      var rows = d.list.slice(0, 5);
      box.innerHTML = rows.length ? rows.map(function (s) {
        return '<a class="zhu-row" href="gupiao.html?code=' + s.code + '">' +
          '<span class="zhu-row-main"><span class="zhu-row-name">' + s.name + '</span>' +
          '<span class="zhu-row-sub">' + s.code + ' · ' + (s.industry || '-') + '</span></span>' +
          '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
          '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></a>';
      }).join('') : '<div class="zhu-empty">暂无自选，去 <a href="hangqing.html">行情页</a> 添加</div>';
    }).catch(function () {
      box.innerHTML = '<div class="zhu-empty">读取自选失败</div>';
    });
  }

  /* ========== ⑤ 滚动监听：顶栏加阴影 ========== */
  function zhuInitScrollWatch() {
    var bar = document.querySelector('.zhu-appbar');
    if (!bar) return;
    window.addEventListener('scroll', function () {
      bar.classList.toggle('zhu-bar-scrolled', window.scrollY > 20);
    }, { passive: true });
  }

  document.addEventListener('DOMContentLoaded', function () {
    zhuStartTicker();
    zhuInitCarousel();
    zhuStartFlash();
    zhuInitRankMini();
    zhuInitSectors();
    zhuInitNewsGrid();
    zhuInitMiniWatch();
    zhuInitScrollWatch();
  });
})();
