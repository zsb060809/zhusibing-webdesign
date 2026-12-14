/**
 * zhu_stock.js —— 个股详情页脚本（canvas 手绘行情图）
 * 作者：24001010915 朱思冰
 * 效果：⑩分时图 / 日K / 周K / 月K 四种图表 tab 切换（canvas 绘制，含 MA 均线与成交量）
 *      ⑪图表十字光标 + 数据提示框
 *      ⑫五档盘口 / 逐笔成交明细渲染
 * 数据：GET /api/stocks/:code（URL 传参 ?code=，默认 600519 贵州茅台）
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;
  var fmtAmount = window.zhuCommon.fmtAmount;

  var UP = '#e0332e', DOWN = '#0da35e', GRID = '#eee', AXIS = '#999';
  var C_MA5 = '#f5a623', C_MA10 = '#4a90d9', C_MA20 = '#9b59b6';

  var code = new URLSearchParams(location.search).get('code') || '600519';
  var DATA = null;            // 接口数据
  var mode = 'intraday';      // 当前图表类型
  var cvs = document.getElementById('zhuKlineCanvas');
  var ctx = cvs.getContext('2d');
  var tip = document.getElementById('zhuChartTip');
  var W = 0, H = 460;

  /* ---------- 报价头与指标 ---------- */
  function zhuRenderQuote(p) {
    document.title = p.name + '(' + p.code + ') - 同花顺仿站 - 24001010915朱思冰';
    document.getElementById('zhuQName').childNodes[0].textContent = p.name;
    document.getElementById('zhuQCode').textContent = p.code;
    document.getElementById('zhuQInd').textContent = p.industry;
    var price = document.getElementById('zhuQPrice');
    price.textContent = p.price.toFixed(2);
    price.className = cls(p.changePct);
    var chg = document.getElementById('zhuQChg');
    chg.textContent = (p.change > 0 ? '+' : '') + p.change.toFixed(2);
    chg.className = cls(p.changePct);
    var pct = document.getElementById('zhuQPct');
    pct.textContent = fmtPct(p.changePct);
    pct.className = cls(p.changePct);
    var items = [
      ['今开', p.open, p.open > p.prevClose ? 'zhu-up' : 'zhu-down'],
      ['昨收', p.prevClose.toFixed(2), ''],
      ['最高', p.high, p.high >= p.open ? 'zhu-up' : 'zhu-down'],
      ['最低', p.low, p.low >= p.open ? 'zhu-up' : 'zhu-down'],
      ['成交量', p.volume, ''],
      ['成交额', fmtAmount(p.amount), ''],
      ['换手率', p.turnoverRate.toFixed(2) + '%', ''],
      ['振幅', p.amplitude.toFixed(2) + '%', ''],
      ['市盈率(动)', p.pe.toFixed(2), ''],
      ['市净率', p.pb.toFixed(2), ''],
      ['总市值', fmtAmount(p.totalCap), ''],
      ['流通市值', fmtAmount(p.floatCap), ''],
      ['52周最高', p.high52.toFixed(2), 'zhu-up'],
      ['52周最低', p.low52.toFixed(2), 'zhu-down'],
      ['上市日期', p.listed, '']
    ];
    document.getElementById('zhuQStats').innerHTML = items.map(function (it) {
      return '<dl>' + it[0] + '<dd class="' + it[2] + '">' + it[1] + '</dd></dl>';
    }).join('');

    /* 公司概况（App 两列行式） */
    var prof = [
      ['证券代码', p.code], ['证券简称', p.name], ['所属行业', p.industry],
      ['上市日期', p.listed], ['总市值', fmtAmount(p.totalCap)], ['流通市值', fmtAmount(p.floatCap)],
      ['市盈率(动)', p.pe.toFixed(2)], ['市净率', p.pb.toFixed(2)],
      ['换手率', p.turnoverRate.toFixed(2) + '%']
    ];
    document.getElementById('zhuProfileTable').innerHTML = prof.map(function (r) {
      return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>';
    }).join('');
  }

  /* ---------- 五档盘口（围绕最新价模拟挂单） ---------- */
  function zhuRenderOrderBook(p) {
    var seed = 0;
    for (var i = 0; i < p.code.length; i++) seed += p.code.charCodeAt(i);
    function rnd(n) { seed = (seed * 9301 + 49297) % 233280; return (seed / 233280) * n; }
    var step = p.price > 500 ? 0.5 : (p.price > 50 ? 0.05 : 0.01);
    var rows = [];
    for (var a = 5; a >= 1; a--) {
      rows.push(['卖' + a, p.price + step * a, Math.round(rnd(400) + 30), UP]);
    }
    for (var b = 1; b <= 5; b++) {
      rows.push(['买' + b, p.price - step * b, Math.round(rnd(400) + 30), DOWN]);
    }
    var maxV = Math.max.apply(null, rows.map(function (r) { return r[2]; }));
    document.getElementById('zhuOrderTable').innerHTML = rows.map(function (r) {
      return '<tr><td class="zhu-o-label">' + r[0] + '</td>' +
        '<td class="' + (r[0].charAt(0) === '卖' ? 'zhu-up' : 'zhu-down') + '">' + r[1].toFixed(2) + '</td>' +
        '<td>' + r[2] + '</td>' +
        '<td style="width:180px"><div class="zhu-o-bar" style="width:' +
        Math.round(r[2] / maxV * 100) + '%;background:' + r[3] + '"></div></td></tr>';
    }).join('');
  }

  /* ---------- 成交明细（取分时尾部逐笔） ---------- */
  function zhuRenderTrades(intraday) {
    var tail = intraday.slice(-18).reverse();
    document.getElementById('zhuTradeList').innerHTML = tail.map(function (t) {
      var dir = t.price >= t.avg;
      return '<li><span>' + t.time + '</span><span class="' + (dir ? 'zhu-up' : 'zhu-down') + '">' +
        t.price.toFixed(2) + '</span><span>' + t.volume + '手</span>' +
        '<span style="color:' + (dir ? UP : DOWN) + '">' + (dir ? 'B' : 'S') + '</span></li>';
    }).join('');
  }

  /* ---------- 画布尺寸（高分屏适配） ---------- */
  function zhuSizeCanvas() {
    W = cvs.parentElement.clientWidth - 28;
    var dpr = window.devicePixelRatio || 1;
    cvs.width = W * dpr;
    cvs.height = H * dpr;
    cvs.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------- MA 均线计算 ---------- */
  function zhuMA(closes, n) {
    var out = [];
    for (var i = 0; i < closes.length; i++) {
      if (i < n - 1) { out.push(null); continue; }
      var s = 0;
      for (var j = i - n + 1; j <= i; j++) s += closes[j];
      out.push(s / n);
    }
    return out;
  }

  /* ---------- K 线图 ---------- */
  var chartGeo = null;   // 记录坐标映射，供十字光标使用
  function zhuDrawKline(bars) {
    ctx.clearRect(0, 0, W, H);
    var padT = 14, mainB = 316, volT = 348, volB = 428;
    var closes = bars.map(function (b) { return b.close; });
    var ma5 = zhuMA(closes, 5), ma10 = zhuMA(closes, 10), ma20 = zhuMA(closes, 20);
    var lows = Math.min.apply(null, bars.map(function (b) { return b.low; }));
    var highs = Math.max.apply(null, bars.map(function (b) { return b.high; }));
    var span = (highs - lows) || 1;
    var yMin = lows - span * 0.06, yMax = highs + span * 0.06;
    var n = bars.length, step = W / n, bw = Math.max(2, step * 0.62);
    var maxVol = Math.max.apply(null, bars.map(function (b) { return b.volume; }));

    function y(v) { return padT + (yMax - v) / (yMax - yMin) * (mainB - padT); }

    /* 网格与价格刻度 */
    ctx.strokeStyle = GRID; ctx.fillStyle = AXIS; ctx.font = '11px sans-serif'; ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var gy = padT + (mainB - padT) / 4 * g;
      ctx.beginPath(); ctx.moveTo(44, gy); ctx.lineTo(W - 4, gy); ctx.stroke();
      var val = yMax - (yMax - yMin) / 4 * g;
      ctx.textAlign = 'left';
      ctx.fillText(val.toFixed(2), 4, gy + 4);
    }
    /* 日期刻度 */
    ctx.textAlign = 'center';
    for (var d = 0; d < n; d += Math.ceil(n / 8)) {
      ctx.fillText(bars[d].date.slice(5), step * (d + 0.5), 446);
    }
    /* MA 线 */
    [[ma5, C_MA5], [ma10, C_MA10], [ma20, C_MA20]].forEach(function (pair) {
      ctx.strokeStyle = pair[1]; ctx.beginPath();
      var started = false;
      pair[0].forEach(function (v, i) {
        if (v == null) return;
        var x = step * (i + 0.5);
        if (!started) { ctx.moveTo(x, y(v)); started = true; } else { ctx.lineTo(x, y(v)); }
      });
      ctx.stroke();
    });
    /* K 线 */
    bars.forEach(function (b, i) {
      var x = step * (i + 0.5);
      var up = b.close >= b.open;
      var col = up ? UP : DOWN;
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x, y(b.high)); ctx.lineTo(x, y(b.low)); ctx.stroke();
      var top = y(Math.max(b.open, b.close)), hgt = Math.max(1, Math.abs(y(b.open) - y(b.close)));
      ctx.fillRect(x - bw / 2, top, bw, hgt);
      /* 成交量 */
      var vh = (b.volume / maxVol) * (volB - volT);
      ctx.fillStyle = up ? 'rgba(224,51,46,.75)' : 'rgba(13,163,94,.75)';
      ctx.fillRect(x - bw / 2, volB - vh, bw, vh);
    });
    /* 成交量基准线 */
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(44, volB); ctx.lineTo(W - 4, volB); ctx.stroke();
    ctx.fillStyle = AXIS; ctx.textAlign = 'left';
    ctx.fillText('成交量', 4, volT + 4);
    ctx.fillText((maxVol / 10000).toFixed(1) + '万手', 4, volB - 2);

    chartGeo = { n: n, step: step, yFn: y, yMin: yMin, yMax: yMax, bars: bars, kind: 'k' };
  }

  /* ---------- 分时图 ---------- */
  function zhuDrawIntraday(pts, prevClose) {
    ctx.clearRect(0, 0, W, H);
    var padT = 14, mainB = 316, volT = 348, volB = 428, padL = 44;
    var prices = pts.map(function (t) { return t.price; }).concat(pts.map(function (t) { return t.avg; }));
    var highs = Math.max.apply(null, prices), lows = Math.min.apply(null, prices);
    var pad = Math.max((highs - lows) * 0.15, prevClose * 0.002);
    var yMin = Math.min(lows, prevClose) - pad, yMax = Math.max(highs, prevClose) + pad;
    var n = pts.length, step = (W - padL - 8) / (n - 1);
    var maxVol = Math.max.apply(null, pts.map(function (t) { return t.volume; }));

    function x(i) { return padL + step * i; }
    function y(v) { return padT + (yMax - v) / (yMax - yMin) * (mainB - padT); }

    /* 网格 + 刻度 */
    ctx.strokeStyle = GRID; ctx.fillStyle = AXIS; ctx.font = '11px sans-serif'; ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var gy = padT + (mainB - padT) / 4 * g;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(W - 8, gy); ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillText((yMax - (yMax - yMin) / 4 * g).toFixed(2), 4, gy + 4);
      var pct = ((yMax - (yMax - yMin) / 4 * g) / prevClose - 1) * 100;
      ctx.textAlign = 'right';
      ctx.fillText(fmtPct(pct), W - 2, gy + 4);
    }
    /* 时间轴 */
    ctx.textAlign = 'center';
    [0, 60, 120, 180, 240].forEach(function (i) {
      var t = pts[Math.min(i, n - 1)].time;
      ctx.fillText(t, x(i), 446);
    });
    /* 昨收虚线 */
    ctx.strokeStyle = '#bbb'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(padL, y(prevClose)); ctx.lineTo(W - 8, y(prevClose)); ctx.stroke();
    ctx.setLineDash([]);
    /* 价格区域填充 + 均价线 */
    ctx.beginPath();
    pts.forEach(function (t, i) { i ? ctx.lineTo(x(i), y(t.price)) : ctx.moveTo(x(i), y(t.price)); });
    ctx.strokeStyle = '#4a90d9'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.lineTo(x(n - 1), mainB); ctx.lineTo(x(0), mainB); ctx.closePath();
    ctx.fillStyle = 'rgba(74,144,217,.08)'; ctx.fill();
    ctx.beginPath();
    pts.forEach(function (t, i) { i ? ctx.lineTo(x(i), y(t.avg)) : ctx.moveTo(x(i), y(t.avg)); });
    ctx.strokeStyle = '#f5a623'; ctx.lineWidth = 1.2; ctx.stroke();
    /* 分时成交量 */
    pts.forEach(function (t, i) {
      var vh = (t.volume / maxVol) * (volB - volT);
      ctx.fillStyle = t.price >= prevClose ? 'rgba(224,51,46,.7)' : 'rgba(13,163,94,.7)';
      ctx.fillRect(x(i) - 1, volB - vh, 2, vh);
    });
    ctx.fillStyle = AXIS; ctx.textAlign = 'left';
    ctx.fillText('均价 ' + pts[pts.length - 1].avg.toFixed(2), padL + 4, padT + 12);
    chartGeo = { n: n, step: step, yFn: y, yMin: yMin, yMax: yMax, bars: pts, kind: 't', padL: padL, prevClose: prevClose };
  }

  /* ---------- 十字光标（鼠标 + 手指触摸） ---------- */
  function zhuCrosshairShow(clientX, clientY) {
    if (chartGeo) {
      var rect = cvs.getBoundingClientRect();
      var mx = clientX - rect.left, my = clientY - rect.top;
      var idx = Math.round((mx - (chartGeo.padL || 0)) / chartGeo.step - 0.5);
      idx = Math.max(0, Math.min(chartGeo.n - 1, idx));
      var item = chartGeo.bars[idx];
      var cx = (chartGeo.padL || 0) + chartGeo.step * (idx + 0.5);

      zhuRedraw();                                  // 先重绘底图
      ctx.strokeStyle = '#888'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(cx, 14); ctx.lineTo(cx, 428); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(44, my); ctx.lineTo(W - 8, my); ctx.stroke();
      ctx.setLineDash([]);
      var priceAt = chartGeo.yMax - (my - 14) / (316 - 14) * (chartGeo.yMax - chartGeo.yMin);
      ctx.fillStyle = AXIS; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillRect(W - 58, my - 9, 54, 16);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(priceAt.toFixed(2), W - 31, my + 3);

      /* 提示框 */
      var html;
      if (chartGeo.kind === 'k') {
        var prev = idx > 0 ? chartGeo.bars[idx - 1].close : item.open;
        html = '<b>' + item.date + '</b><br>开 ' + item.open.toFixed(2) + '　高 ' + item.high.toFixed(2) +
          '<br>低 ' + item.low.toFixed(2) + '　收 <span style="color:' + (item.close >= prev ? UP : DOWN) + '">' +
          item.close.toFixed(2) + '</span><br>涨幅 <span style="color:' + (item.pct >= 0 ? UP : DOWN) + '">' +
          fmtPct(item.pct) + '</span>　' + item.volume + '手';
      } else {
        html = '<b>' + item.time + '</b><br>价格 ' + item.price.toFixed(2) +
          '<br>均价 ' + item.avg.toFixed(2) + '<br>成交 ' + item.volume + '手';
      }
      tip.innerHTML = html;
      tip.style.display = 'block';
      var tw = tip.offsetWidth;
      tip.style.left = (cx + tw + 20 > W ? cx - tw - 12 : cx + 12) + 'px';
      tip.style.top = Math.min(my + 12, H - 110) + 'px';
    }
  }
  function zhuBindCrosshair() {
    cvs.addEventListener('mousemove', function (e) { zhuCrosshairShow(e.clientX, e.clientY); });
    cvs.addEventListener('touchstart', function (e) {
      if (e.touches.length) zhuCrosshairShow(e.touches[0].clientX, e.touches[0].clientY);
    });
    cvs.addEventListener('touchmove', function (e) {
      e.preventDefault();
      if (e.touches.length) zhuCrosshairShow(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    cvs.addEventListener('touchend', function () { tip.style.display = 'none'; zhuRedraw(); });
    cvs.addEventListener('mouseleave', function () { tip.style.display = 'none'; zhuRedraw(); });
  }

  /* ---------- tab 切换 + 入口 ---------- */
  function zhuRedraw() {
    if (!DATA) return;
    if (mode === 'intraday') zhuDrawIntraday(DATA.intraday, DATA.profile.prevClose);
    else if (mode === 'daily') zhuDrawKline(DATA.klineDaily);
    else if (mode === 'weekly') zhuDrawKline(DATA.klineWeekly);
    else zhuDrawKline(DATA.klineMonthly);
  }

  zhuApi.stockDetail(code).catch(function (e) {
    /* 代码不存在时兜底到茅台，保证页面不白屏 */
    zhuCommon.toast(e.message || '未找到该股票，已展示默认标的');
    return zhuApi.stockDetail('600519');
  }).then(function (data) {
    DATA = data;
    zhuRenderQuote(data.profile);
    zhuRenderOrderBook(data.profile);
    zhuRenderTrades(data.intraday);
    zhuSizeCanvas();
    zhuRedraw();
    zhuBindCrosshair();
    document.querySelectorAll('#zhuChartTabs span[data-k]').forEach(function (el) {
      el.addEventListener('click', function () {
        document.querySelectorAll('#zhuChartTabs span[data-k]').forEach(function (x) { x.classList.remove('zhu-on'); });
        el.classList.add('zhu-on');
        mode = el.dataset.k;
        zhuRedraw();
      });
    });
    window.addEventListener('resize', function () { zhuSizeCanvas(); zhuRedraw(); });
  });
})();
