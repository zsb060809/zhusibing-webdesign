/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_watch.js —— 我的自选页脚本
 *
 * JS 效果：①自选股添加（搜索接口联想 + 下拉选择）②删除确认模态框
 *          ③登录态判断（未登录引导登录）
 * 数据：GET/POST/DELETE /api/watch，全部落库 MySQL，换设备登录也能看到
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;
  var toast = window.zhuCommon.toast;

  function zhuRender(rows) {
    document.getElementById('zhuWatchCount').textContent = rows.length;
    var body = document.getElementById('zhuWatchBody');
    if (!rows.length) {
      body.innerHTML = '<div class="zhu-empty">暂无自选股，在上方搜索代码或名称添加</div>';
      return;
    }
    body.innerHTML = rows.map(function (s) {
      return '<div class="zhu-row">' +
        '<a class="zhu-row-main" href="gupiao.html?code=' + s.code + '">' +
          '<span class="zhu-row-name">' + s.name + '</span>' +
          '<span class="zhu-row-sub">' + s.code + ' · ' + (s.industry || '-') + '</span>' +
        '</a>' +
        '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
        '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span>' +
        '<span class="zhu-op-del" data-del="' + s.code + '" title="移出自选">×</span>' +
      '</div>';
    }).join('');
  }

  function zhuReload() {
    return zhuApi.watchList().then(function (d) {
      zhuRender(d.list);
      return d.list;
    }).catch(function () {
      zhuRender([]);
    });
  }

  /* ---------- 添加自选：输入即调搜索接口 ---------- */
  function zhuBindAdd() {
    var input = document.getElementById('zhuWatchInput');
    var btn = document.getElementById('zhuWatchBtn');
    var list = document.getElementById('zhuWatchList');

    input.addEventListener('input', function () {
      var kw = input.value.trim();
      if (!kw) { list.style.display = 'none'; return; }
      zhuApi.search(kw, 'stock').then(function (d) {
        var hits = d.list.filter(function (x) { return x.type === 'stock'; }).slice(0, 8);
        if (!hits.length) { list.style.display = 'none'; return; }
        list.innerHTML = hits.map(function (s) {
          return '<li data-code="' + s.code + '"><span class="zhu-s-code">' + s.code +
            '</span><span class="zhu-s-name">' + s.name +
            '</span><span class="zhu-s-pct ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></li>';
        }).join('');
        list.style.display = 'block';
      });
    });

    list.addEventListener('click', function (e) {
      var li = e.target.closest('li');
      if (li) { input.value = li.dataset.code; list.style.display = 'none'; zhuAdd(li.dataset.code); }
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.zhu-watch-add')) list.style.display = 'none';
    });
    btn.addEventListener('click', function () { zhuAdd(input.value.trim()); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') zhuAdd(input.value.trim());
    });
  }

  function zhuAdd(kw) {
    if (!kw) return;
    if (!zhuApi.isLogin()) { toast('请先登录后再添加自选'); return; }
    /* 支持直接输入代码，也支持输入名称再匹配 */
    var zhuCode = /^\d{6}$/.test(kw) ? kw : null;
    var zhuTask = zhuCode
      ? Promise.resolve(zhuCode)
      : zhuApi.search(kw, 'stock').then(function (d) {
        var hit = d.list.filter(function (x) { return x.type === 'stock'; })[0];
        if (!hit) throw new Error('未找到该股票');
        return hit.code;
      });

    zhuTask.then(function (code) {
      return zhuApi.watchAdd(code).then(function () {
        return zhuReload().then(function () {
          toast('已加入自选');
          document.getElementById('zhuWatchInput').value = '';
        });
      });
    }).catch(function (e) {
      toast(e.message || '添加失败');
    });
  }

  /* ---------- 删除确认模态框 ---------- */
  var delCode = null;
  function zhuBindDel() {
    var modal = document.getElementById('zhuDelModal');
    document.getElementById('zhuWatchBody').addEventListener('click', function (e) {
      var t = e.target.closest('[data-del]');
      if (!t) return;
      delCode = t.dataset.del;
      document.getElementById('zhuDelName').textContent = delCode;
      modal.classList.add('zhu-show');
    });
    function zhuClose() { modal.classList.remove('zhu-show'); }
    document.getElementById('zhuDelClose').addEventListener('click', zhuClose);
    document.getElementById('zhuDelCancel').addEventListener('click', zhuClose);
    modal.addEventListener('click', function (e) { if (e.target === modal) zhuClose(); });
    document.getElementById('zhuDelOk').addEventListener('click', function () {
      zhuApi.watchRemove(delCode).then(function () {
        zhuClose();
        toast('已移出自选');
        return zhuReload();
      }).catch(function (e) {
        zhuClose();
        toast(e.message || '删除失败');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    zhuBindAdd();
    zhuBindDel();
    if (!zhuApi.isLogin()) {
      document.getElementById('zhuWatchBody').innerHTML =
        '<div class="zhu-empty"><a href="login.html">登录</a> 后可管理自选股，数据云端同步</div>';
      document.getElementById('zhuWatchCount').textContent = '0';
      return;
    }
    zhuReload();
  });
})();
