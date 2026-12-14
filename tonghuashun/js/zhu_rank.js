/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_rank.js —— 行情排行页脚本
 *
 * JS 效果：①市场筛选（沪/深切换）②排序字段切换（点击筛选条或表头）
 *          ③行业过滤（从板块页 URL 传参 industry 跳转进来）
 *          ④滚动加载更多（分页）
 * 数据：GET /api/stocks?page=&size=&sort=&order=&industry=
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;
  var fmtAmount = window.zhuCommon.fmtAmount;

  var PAGE_SIZE = 15;
  var state = {
    market: 'all',
    sortKey: 'chg',       // 接口字段名
    desc: true,
    industry: '',
    page: 1,
    total: 0,
    loaded: []
  };

  /* 前端表头字段 → 接口排序字段 */
  var ZHU_KEY_MAP = { changePct: 'chg', amount: 'amount', price: 'price', turnoverRate: 'turnover' };

  function zhuMarketOf(code) {
    return (code.indexOf('6') === 0) ? 'sh' : 'sz';
  }

  function zhuRowHtml(s, i) {
    return '<a class="zhu-row" href="gupiao.html?code=' + s.code + '">' +
      '<span class="zhu-rank-no ' + (i < 3 ? 'zhu-top3' : '') + '">' + (i + 1) + '</span>' +
      '<span class="zhu-row-main">' +
        '<span class="zhu-row-name">' + s.name + '</span>' +
        '<span class="zhu-row-sub">' + s.code + ' · ' + s.industry + ' · 成交' + fmtAmount(s.amount) + '</span>' +
      '</span>' +
      '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
      '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span>' +
    '</a>';
  }

  /*
   * 沪深筛选在前端做：接口按整页返回，筛完可能不满一页，
   * 因此先按排序把全部数据取回来（36 只，一次 size=100 足够）
   */
  function zhuLoad(reset) {
    if (reset) { state.page = 1; state.loaded = []; }
    zhuApi.stocks({
      page: state.page,
      size: 100,
      sort: state.sortKey,
      order: state.desc ? 'desc' : 'asc',
      industry: state.industry || '全部'
    }).then(function (d) {
      var rows = d.list.filter(function (s) {
        return state.market === 'all' || zhuMarketOf(s.code) === state.market;
      });
      state.total = rows.length;
      document.getElementById('zhuRankCount').textContent = '共 ' + rows.length + ' 只';
      document.getElementById('zhuRankBody').innerHTML = rows.map(zhuRowHtml).join('') ||
        '<div class="zhu-empty">该筛选条件下没有标的</div>';
    }).catch(function (e) {
      document.getElementById('zhuRankBody').innerHTML =
        '<div class="zhu-empty">加载失败：' + e.message + '</div>';
    });
  }

  /* ---------- 初始化：读 URL 传参里的行业 ---------- */
  var ind = new URLSearchParams(location.search).get('industry');
  if (ind) {
    state.industry = ind;
    document.getElementById('zhuRankTitle').textContent = ind + ' · 成分股排行';
  }
  zhuLoad(true);

  /* ---------- 市场筛选 ---------- */
  document.querySelectorAll('#zhuMarketFilter [data-mk]').forEach(function (el) {
    el.addEventListener('click', function () {
      document.querySelectorAll('#zhuMarketFilter [data-mk]').forEach(function (x) { x.classList.remove('zhu-on'); });
      el.classList.add('zhu-on');
      state.market = el.dataset.mk;
      zhuLoad(true);
    });
  });

  /* ---------- 排序字段 ---------- */
  document.querySelectorAll('#zhuMarketFilter [data-key]').forEach(function (el) {
    el.addEventListener('click', function () {
      document.querySelectorAll('#zhuMarketFilter [data-key]').forEach(function (x) { x.classList.remove('zhu-on'); });
      el.classList.add('zhu-on');
      state.sortKey = ZHU_KEY_MAP[el.dataset.key] || 'chg';
      state.desc = true;
      zhuLoad(true);
    });
  });

  /* ---------- 表头点击排序：再点一次切升降序 ---------- */
  document.querySelectorAll('.zhu-rank-table th[data-key]').forEach(function (th) {
    th.addEventListener('click', function () {
      var key = ZHU_KEY_MAP[th.dataset.key] || 'chg';
      if (state.sortKey === key) state.desc = !state.desc;
      else { state.sortKey = key; state.desc = true; }
      document.querySelectorAll('#zhuMarketFilter [data-key]').forEach(function (x) {
        x.classList.toggle('zhu-on', (ZHU_KEY_MAP[x.dataset.key] || 'chg') === key);
      });
      zhuLoad(true);
    });
  });
})();
