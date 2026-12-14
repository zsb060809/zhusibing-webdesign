/**
 * zhu_sector.js —— 板块行情页脚本
 * 作者：24001010915 朱思冰
 * 效果：①板块热力图（按涨跌幅分档着色）②点击板块跳转成分股排行
 * 数据：GET /api/sectors
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;
  var fmtAmount = window.zhuCommon.fmtAmount;

  /* 按涨跌幅绝对值分 3 档：颜色深浅不同 */
  function zhuHeatClass(pct) {
    var a = Math.abs(pct);
    var lv = a > 2 ? '1' : (a > 1 ? '2' : '3');
    return pct >= 0 ? 'zhu-h-up' + lv : 'zhu-h-dn' + lv;
  }

  zhuApi.sectors().then(function (res) {
    var data = res.list;
    document.getElementById('zhuHeatGrid').innerHTML = data.map(function (s) {
      return '<div class="zhu-heat-cell ' + zhuHeatClass(s.changePct) + '" ' +
        'data-industry="' + s.name + '" title="点击查看 ' + s.name + ' 成分股">' +
        '<h4>' + s.name + '<span class="zhu-h-pct">' + fmtPct(s.changePct) + '</span></h4>' +
        '<p>领涨：' + s.leadStock + ' ' + fmtPct(s.leadPct) + '</p></div>';
    }).join('');

    document.getElementById('zhuSectorBody').innerHTML = data.map(function (s) {
      return '<a class="zhu-row" href="hangqing.html?industry=' + encodeURIComponent(s.name) + '">' +
        '<span class="zhu-row-main">' +
          '<span class="zhu-row-name">' + s.name + '</span>' +
          '<span class="zhu-row-sub">领涨 ' + s.leadStock + ' ' + fmtPct(s.leadPct) +
            ' · <span class="zhu-up">' + s.upCount + '</span>/<span class="zhu-down">' + s.downCount + '</span>家</span>' +
        '</span>' +
        '<span class="zhu-row-extra">' + fmtAmount(s.amount) + '</span>' +
        '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span>' +
      '</a>';
    }).join('');

    /* 点击热力格跳转到成分股排行 */
    document.getElementById('zhuHeatGrid').addEventListener('click', function (e) {
      var cell = e.target.closest('.zhu-heat-cell');
      if (cell) location.href = 'hangqing.html?industry=' + encodeURIComponent(cell.dataset.industry);
    });
  });
})();
