/**
 * zhu_ai_screen.js —— AI 智能选股（Harness 结构化输出）
 * 学号：24001010915  姓名：朱思冰
 * 流程：自然语言 → 后端让模型输出约定 JSON → 字段校验 → 执行筛选 → 渲染表格
 */
(function () {
  'use strict';

  var zhuApi = '/api/ai';

  var zhuEl = {
    text: document.getElementById('zhuScText'),
    go: document.getElementById('zhuScGo'),
    plan: document.getElementById('zhuScPlan'),
    tags: document.getElementById('zhuScTags'),
    fallback: document.getElementById('zhuScFallback'),
    table: document.getElementById('zhuScTable'),
    schema: document.getElementById('zhuScSchema')
  };

  /* 字段中文名，用于把 pe / changePct 显示成「市盈率」「涨跌幅」 */
  var zhuFieldName = {
    price: '最新价',
    changePct: '涨跌幅',
    change: '涨跌额',
    amount: '成交额',
    turnoverRate: '换手率',
    amplitude: '振幅',
    pe: '市盈率',
    marketCap: '总市值'
  };

  /* 运算符中文名 */
  var zhuOpName = {
    gt: '大于',
    gte: '不小于',
    lt: '小于',
    lte: '不大于',
    eq: '等于',
    between: '介于'
  };

  function zhuEsc(zhuS) {
    return String(zhuS == null ? '' : zhuS)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function zhuToast(zhuMsg) {
    if (window.zhuCommon && zhuCommon.toast) zhuCommon.toast(zhuMsg);
  }

  /* ============================================================
     一、渲染解析出的筛选条件
     ============================================================ */

  function zhuRenderPlan(zhuData) {
    var zhuPlan = zhuData.plan || {};
    var zhuConds = zhuPlan.conditions || [];
    var zhuIndustries = zhuPlan.industries || [];

    zhuEl.plan.classList.add('zhu-show');
    zhuEl.tags.innerHTML = '';

    /* 每条数值条件一个标签 */
    zhuConds.forEach(function (zhuC) {
      var zhuLabel = (zhuFieldName[zhuC.field] || zhuC.field) + ' ' +
        (zhuOpName[zhuC.op] || zhuC.op) + ' ' + zhuC.value;
      if (zhuC.op === 'between') zhuLabel = (zhuFieldName[zhuC.field] || zhuC.field) +
        ' 介于 ' + zhuC.value + ' ~ ' + zhuC.value2;
      if (zhuC.unit) zhuLabel += zhuC.unit;

      var zhuTag = document.createElement('span');
      zhuTag.className = 'zhu-sc-tag';
      zhuTag.textContent = zhuLabel;
      zhuEl.tags.appendChild(zhuTag);
    });

    /* 行业条件 */
    zhuIndustries.forEach(function (zhuInd) {
      var zhuTag = document.createElement('span');
      zhuTag.className = 'zhu-sc-tag';
      zhuTag.textContent = '行业：' + zhuInd;
      zhuEl.tags.appendChild(zhuTag);
    });

    /* 排序 */
    if (zhuPlan.sort && zhuPlan.sort.by) {
      var zhuSortTag = document.createElement('span');
      zhuSortTag.className = 'zhu-sc-tag';
      zhuSortTag.textContent = '按' + (zhuFieldName[zhuPlan.sort.by] || zhuPlan.sort.by) +
        (zhuPlan.sort.order === 'asc' ? '升序' : '降序');
      zhuEl.tags.appendChild(zhuSortTag);
    }

    /* 条数 */
    if (zhuPlan.limit) {
      var zhuLimTag = document.createElement('span');
      zhuLimTag.className = 'zhu-sc-tag';
      zhuLimTag.textContent = '最多 ' + zhuPlan.limit + ' 只';
      zhuEl.tags.appendChild(zhuLimTag);
    }

    if (!zhuConds.length && !zhuIndustries.length) {
      zhuEl.tags.innerHTML = '<span class="zhu-sc-tag">未解析出筛选条件</span>';
    }

    /* 兜底提示：模型两次都没给出合法 JSON 时，后端直接返回全部股票 */
    var zhuTips = '';
    if (zhuData.fallback) {
      zhuTips += '<div class="zhu-sc-fallback">模型连续两次输出不符合约定结构，已返回全部 36 只股票供人工核对。' +
        (zhuData.errors && zhuData.errors.length ? '原因：' + zhuEsc(zhuData.errors.join('；')) : '') + '</div>';
    } else if (zhuData.retried) {
      zhuTips += '<div class="zhu-sc-fallback" style="color:#8a6d1f;">第一次输出未通过校验，已带错误信息重试一次并通过。' +
        (zhuData.errors && zhuData.errors.length ? '原问题：' + zhuEsc(zhuData.errors.join('；')) : '') + '</div>';
    }
    zhuEl.fallback.innerHTML = zhuTips;

    if (zhuPlan.need_review) {
      zhuEl.fallback.innerHTML +=
        '<div class="zhu-sc-fallback">模型标记该需求需要人工复核：' + zhuEsc(zhuPlan.message || '条件可能不明确') + '</div>';
    }
  }

  /* ============================================================
     二、渲染结果表格
     ============================================================ */

  function zhuRenderResult(zhuData) {
    var zhuRes = zhuData.result || {};
    var zhuList = zhuRes.list || [];

    if (!zhuList.length) {
      zhuEl.table.innerHTML =
        '<div class="zhu-sc-empty">没有符合条件的股票<br>换个条件再试试</div>';
      return;
    }

    var zhuHtml =
      '<div class="zhu-sc-row zhu-hd">' +
        '<div class="zhu-sc-name">名称 / 代码</div>' +
        '<div class="zhu-sc-price">最新价</div>' +
        '<div class="zhu-sc-pct" style="background:transparent;color:#999;font-weight:400;">涨跌幅</div>' +
        '<div class="zhu-sc-pe">PE</div>' +
      '</div>';

    zhuList.forEach(function (zhuS) {
      /* 涨红跌绿，平盘灰 */
      var zhuCls = 'zhu-sc-pct';
      if (zhuS.changePct < 0) zhuCls += ' zhu-downbg';
      else if (zhuS.changePct === 0) zhuCls += ' zhu-flatbg';

      var zhuSign = zhuS.changePct > 0 ? '+' : '';

      zhuHtml +=
        '<a class="zhu-sc-row" href="gupiao.html?code=' + zhuEsc(zhuS.code) + '" style="color:inherit;">' +
          '<div class="zhu-sc-name">' +
            '<strong>' + zhuEsc(zhuS.name) + '</strong>' +
            '<span>' + zhuEsc(zhuS.code) + ' · ' + zhuEsc(zhuS.industry) + '</span>' +
          '</div>' +
          '<div class="zhu-sc-price">' + zhuS.price + '</div>' +
          '<div class="' + zhuCls + '">' + zhuSign + zhuS.changePct + '%</div>' +
          '<div class="zhu-sc-pe">' + zhuS.pe + '</div>' +
        '</a>';
    });

    zhuEl.table.innerHTML = zhuHtml;
  }

  /* ============================================================
     三、发起筛选
     ============================================================ */

  function zhuScreen() {
    var zhuText = (zhuEl.text.value || '').trim();
    if (!zhuText) {
      zhuToast('先描述一下想找什么样的股票');
      zhuEl.text.focus();
      return;
    }

    zhuEl.go.disabled = true;
    zhuEl.go.textContent = '…';
    zhuEl.plan.classList.remove('zhu-show');
    zhuEl.table.innerHTML =
      '<div class="zhu-sc-empty">AI 正在解析你的条件…</div>';

    var zhuStart = Date.now();

    fetch(zhuApi + '/harness/screen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: zhuText })
    }).then(function (zhuR) { return zhuR.json(); })
      .then(function (zhuD) {
        if (zhuD.code !== 0) throw new Error(zhuD.msg || '筛选失败');
        var zhuData = zhuD.data || {};
        zhuRenderPlan(zhuData);
        zhuRenderResult(zhuData);

        var zhuCost = ((Date.now() - zhuStart) / 1000).toFixed(1);
        zhuToast('完成，用时 ' + zhuCost + 's，命中 ' +
          ((zhuData.result && zhuData.result.total) || 0) + ' 只');
      })
      .catch(function (zhuE) {
        zhuEl.table.innerHTML =
          '<div class="zhu-sc-empty" style="color:#c22;">筛选失败：' + zhuEsc(zhuE.message) +
          '<br>确认后端服务已启动</div>';
      })
      .then(function () {
        zhuEl.go.disabled = false;
        zhuEl.go.textContent = '开始筛选';
      });
  }

  /* ============================================================
     四、拉取结构说明
     ============================================================ */

  function zhuLoadSchema() {
    fetch(zhuApi + '/harness/schema').then(function (zhuR) {
      return zhuR.json();
    }).then(function (zhuD) {
      if (zhuD.code !== 0) throw new Error(zhuD.msg);
      zhuEl.schema.textContent =
        JSON.stringify(zhuD.data.path || zhuD.data, null, 2);
    }).catch(function () {
      zhuEl.schema.textContent = '（结构说明读取失败，确认后端已启动）';
    });
  }

  /* ============================================================
     五、初始化
     ============================================================ */

  document.addEventListener('DOMContentLoaded', function () {
    zhuLoadSchema();
    zhuEl.go.addEventListener('click', zhuScreen);

    /* Ctrl + Enter 提交 */
    zhuEl.text.addEventListener('keydown', function (zhuEv) {
      if (zhuEv.key === 'Enter' && (zhuEv.ctrlKey || zhuEv.metaKey)) {
        zhuEv.preventDefault();
        zhuScreen();
      }
    });

    /* 示例条件一键填入并执行 */
    Array.prototype.forEach.call(document.querySelectorAll('.zhu-ai-chip'), function (zhuBtn) {
      zhuBtn.addEventListener('click', function () {
        zhuEl.text.value = zhuBtn.textContent;
        zhuScreen();
      });
    });
  });
})();
