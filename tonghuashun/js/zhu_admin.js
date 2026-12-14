/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_admin.js —— 后台管理页脚本
 *
 * 功能：
 *   仪表盘：4 个统计卡片 + 4 张 ECharts 图表，数据全部来自 /api/admin/stat/overview
 *   三实体 CRUD：资讯 zhu_news / 股票 zhu_stock / 用户 zhu_user
 *     每个实体都有：列表、搜索、分页、新增、编辑、删除
 *   鉴权：进入页面先校验管理员 token，未登录直接跳 login.html
 */
(function () {
  'use strict';

  var toast = window.zhuCommon.toast;

  /* ==================================================
   * 0. 鉴权守卫：清除 token 后刷新应被弹回登录页
   * ================================================== */
  if (!zhuApi.guard()) return;

  var zhuMe = zhuApi.user();
  document.getElementById('zhuAdminWho').textContent = (zhuMe && zhuMe.nickname) || '管理员';

  /* ==================================================
   * 1. tab 切换
   * ================================================== */
  document.querySelectorAll('#zhuAdminMenu li').forEach(function (li) {
    li.addEventListener('click', function () {
      document.querySelectorAll('#zhuAdminMenu li').forEach(function (x) { x.classList.remove('zhu-on'); });
      li.classList.add('zhu-on');
      document.querySelectorAll('.zhu-admin-pane').forEach(function (p) { p.classList.remove('zhu-on'); });
      document.getElementById(li.dataset.pane).classList.add('zhu-on');
      /* 仪表盘隐藏时 ECharts 尺寸为 0，切回来要重算 */
      if (li.dataset.pane === 'zhuPaneDash') zhuResizeCharts();
    });
  });

  /* ==================================================
   * 2. 仪表盘
   * ================================================== */
  var zhuCharts = {};

  var ZHU_PALETTE = ['#e2352f', '#f0703c', '#f5a623', '#4a90d9', '#7b68ee', '#2fb344', '#5bc0de', '#9b59b6',
    '#e57ca0', '#8d6e63', '#607d8b', '#a1a1a1'];

  function zhuInitChartDom(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    if (!zhuCharts[id]) zhuCharts[id] = echarts.init(el);
    return zhuCharts[id];
  }

  function zhuResizeCharts() {
    setTimeout(function () {
      Object.keys(zhuCharts).forEach(function (k) { zhuCharts[k].resize(); });
    }, 60);
  }

  function zhuRenderDash() {
    zhuApi.request('/admin/stat/overview').then(function (d) {
      /* ---- 统计卡片 ---- */
      var zhuCards = [
        { v: d.cards.stockCount, t: '股票标的（只）' },
        { v: d.cards.newsCount, t: '资讯条数（条）' },
        { v: d.cards.userCount, t: '注册用户（人）' },
        { v: (d.cards.readsTotal / 10000).toFixed(1) + '万', t: '资讯总阅读量' }
      ];
      document.getElementById('zhuStatCards').innerHTML = zhuCards.map(function (c) {
        return '<div class="zhu-stat-card"><b>' + c.v + '</b><span>' + c.t + '</span></div>';
      }).join('');

      /* ---- 折线：近 7 天资讯发布量 ---- */
      var zhuLine = zhuInitChartDom('zhuChartLine');
      zhuLine.setOption({
        grid: { left: 34, right: 16, top: 24, bottom: 26 },
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'category',
          data: d.newsLast7.map(function (x) { return x.date; }),
          axisLine: { lineStyle: { color: '#e2e4e8' } },
          axisLabel: { fontSize: 10, color: '#8a8f99' }
        },
        yAxis: {
          type: 'value',
          minInterval: 1,
          splitLine: { lineStyle: { color: '#f4f5f6' } },
          axisLabel: { fontSize: 10, color: '#8a8f99' }
        },
        series: [{
          type: 'line',
          smooth: true,
          symbolSize: 6,
          data: d.newsLast7.map(function (x) { return x.value; }),
          itemStyle: { color: '#e2352f' },
          lineStyle: { width: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(226,53,47,.28)' },
              { offset: 1, color: 'rgba(226,53,47,.02)' }
            ])
          }
        }]
      }, true);

      /* ---- 横向柱：各行业股票数量（取前 8） ---- */
      var zhuTop = d.industryDist.slice(0, 8).reverse();
      var zhuBar = zhuInitChartDom('zhuChartBar');
      zhuBar.setOption({
        grid: { left: 62, right: 30, top: 12, bottom: 20 },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        xAxis: {
          type: 'value',
          minInterval: 1,
          splitLine: { lineStyle: { color: '#f4f5f6' } },
          axisLabel: { fontSize: 10, color: '#8a8f99' }
        },
        yAxis: {
          type: 'category',
          data: zhuTop.map(function (x) { return x.name; }),
          axisLine: { lineStyle: { color: '#e2e4e8' } },
          axisLabel: { fontSize: 10, color: '#5b6069' }
        },
        series: [{
          type: 'bar',
          barWidth: 12,
          data: zhuTop.map(function (x) { return x.value; }),
          itemStyle: { color: '#4a90d9', borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: 'right', fontSize: 10, color: '#8a8f99' }
        }]
      }, true);

      /* ---- 饼图：资讯栏目占比 ---- */
      var zhuPie = zhuInitChartDom('zhuChartPie');
      zhuPie.setOption({
        color: ZHU_PALETTE,
        tooltip: { trigger: 'item', formatter: '{b}：{c} 条（{d}%）' },
        legend: { bottom: 0, itemWidth: 8, itemHeight: 8, textStyle: { fontSize: 10, color: '#5b6069' } },
        series: [{
          type: 'pie',
          radius: ['42%', '66%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: d.tagDist
        }]
      }, true);

      /* ---- 玫瑰图：自选股行业分布 ---- */
      var zhuRose = zhuInitChartDom('zhuChartRose');
      zhuRose.setOption({
        color: ZHU_PALETTE,
        tooltip: { trigger: 'item', formatter: '{b}：{c} 只' },
        series: [{
          type: 'pie',
          roseType: 'radius',
          radius: ['26%', '68%'],
          center: ['50%', '48%'],
          label: { fontSize: 10, color: '#5b6069', formatter: '{b}' },
          labelLine: { length: 6, length2: 6 },
          data: d.watchIndustry
        }]
      }, true);
      if (!d.watchIndustry.length) {
        zhuRose.setOption({
          title: {
            text: '暂无自选数据',
            left: 'center', top: 'middle',
            textStyle: { fontSize: 12, color: '#a1a6ae', fontWeight: 'normal' }
          }
        });
      }

      /* ---- 说明文字带上涨跌分布，证明数据来自接口 ---- */
      document.getElementById('zhuChartNote').textContent =
        '数据来源 GET /api/admin/stat/overview ｜ 当前 ' + d.cards.stockCount + ' 只标的：上涨 ' +
        d.upDown.up + ' 只、下跌 ' + d.upDown.down + ' 只、平盘 ' + d.upDown.flat + ' 只';
    }).catch(function (e) {
      document.getElementById('zhuChartNote').textContent = '统计接口调用失败：' + e.message;
    });
  }

  window.addEventListener('resize', zhuResizeCharts);

  /* ==================================================
   * 3. 三实体通用 CRUD 配置
   * ==================================================
   * 每个实体声明：接口路径、主键字段、列表渲染、表单字段、提交时字段映射
   */
  var ZHU_ENTITIES = {
    news: {
      api: '/admin/news',
      idKey: 'id',
      searchId: 'zhuNewsSearch',
      bodyId: 'zhuAdminNewsBody',
      pagerId: 'zhuNewsPager',
      infoId: 'zhuNewsInfo',
      addBtn: 'zhuNewsAdd',
      title: '资讯',
      /* 列表单行 HTML */
      row: function (r) {
        return '<div class="zhu-adm-tr">' +
          '<span class="zhu-adm-td-main">' +
            '<b>' + r.title + '</b>' +
            '<span><span class="zhu-adm-badge">' + r.tag + '</span> ' + r.source +
              ' · ' + r.time + ' · 阅读 ' + r.reads + (r.status === 0 ? ' · <span class="zhu-adm-badge zhu-adm-badge-gray">草稿</span>' : '') + '</span>' +
          '</span>' +
          '<span class="zhu-adm-op" data-edit="' + r.id + '">编辑</span>' +
          '<span class="zhu-adm-op zhu-adm-op-del" data-del="' + r.id + '">删除</span>' +
        '</div>';
      },
      fields: [
        { k: 'title', label: '标题', type: 'text', required: true },
        { k: 'tag', label: '栏目', type: 'select', options: ['盘面', '宏观', '数据', '行业'] },
        { k: 'source', label: '来源', type: 'text', ph: '默认财联社' },
        { k: 'summary', label: '摘要', type: 'text', required: true, ph: '列表页展示的一句话摘要' },
        { k: 'content', label: '正文', type: 'textarea', required: true, ph: '每行一段' },
        { k: 'status', label: '状态', type: 'select', options: ['1', '0'], labels: ['已发布', '草稿'] }
      ],
      /* 行数据 → 表单初值 */
      toForm: function (r) {
        return {
          title: r.title, tag: r.tag, source: r.source, summary: r.summary,
          content: (r.content || []).join('\n'), status: String(r.status)
        };
      },
      /* 表单值 → 提交体 */
      toBody: function (v) {
        return {
          title: v.title, tag: v.tag, source: v.source, summary: v.summary,
          content: v.content, status: Number(v.status)
        };
      }
    },

    stocks: {
      api: '/admin/stocks',
      idKey: 'code',
      searchId: 'zhuStockSearch',
      bodyId: 'zhuAdminStockBody',
      pagerId: 'zhuStockPager',
      infoId: 'zhuStockInfo',
      addBtn: 'zhuStockAdd',
      title: '股票',
      row: function (r) {
        return '<div class="zhu-adm-tr">' +
          '<span class="zhu-adm-td-main">' +
            '<b>' + r.name + ' <span style="font-weight:400;color:#8a8f99">' + r.code + '</span></b>' +
            '<span>' + r.industry + ' · ' + r.price.toFixed(2) + ' 元 · ' +
              (r.changePct >= 0 ? '+' : '') + r.changePct.toFixed(2) + '% · 成交 ' + r.amount + ' 亿</span>' +
          '</span>' +
          '<span class="zhu-adm-op" data-edit="' + r.code + '">编辑</span>' +
          '<span class="zhu-adm-op zhu-adm-op-del" data-del="' + r.code + '">删除</span>' +
        '</div>';
      },
      fields: [
        { k: 'code', label: '股票代码', type: 'text', required: true, ph: '6 位数字，仅新增时可填', readonlyOnEdit: true },
        { k: 'name', label: '股票简称', type: 'text', required: true },
        { k: 'industry', label: '所属行业', type: 'text', required: true, ph: '如 白酒 / 半导体' },
        { k: 'price', label: '最新价（元）', type: 'number' },
        { k: 'prevClose', label: '昨收（元）', type: 'number', ph: '用于计算涨跌额' },
        { k: 'changePct', label: '涨跌幅（%）', type: 'number', ph: '可填负数' },
        { k: 'amount', label: '成交额（亿元）', type: 'number' },
        { k: 'totalCap', label: '总市值（亿元）', type: 'number' },
        { k: 'summary', label: '公司简介', type: 'textarea', ph: '详情页展示' }
      ],
      toForm: function (r) {
        return {
          code: r.code, name: r.name, industry: r.industry, price: r.price,
          prevClose: r.prevClose, changePct: r.changePct, amount: r.amount,
          totalCap: r.totalCap, summary: r.summary || ''
        };
      },
      toBody: function (v) {
        return {
          code: v.code, name: v.name, industry: v.industry,
          price: Number(v.price) || 0, prevClose: Number(v.prevClose) || 0,
          changePct: Number(v.changePct) || 0, amount: Number(v.amount) || 0,
          totalCap: Number(v.totalCap) || 0, summary: v.summary
        };
      }
    },

    users: {
      api: '/admin/users',
      idKey: 'id',
      searchId: 'zhuUserSearch',
      bodyId: 'zhuAdminUserBody',
      pagerId: 'zhuUserPager',
      infoId: 'zhuUserInfo',
      addBtn: 'zhuUserAdd',
      title: '用户',
      row: function (r) {
        return '<div class="zhu-adm-tr">' +
          '<span class="zhu-adm-td-main">' +
            '<b>' + r.nickname +
              (r.role === 'admin' ? '<span class="zhu-adm-badge">管理员</span>' : '') +
              (r.status === 0 ? '<span class="zhu-adm-badge zhu-adm-badge-gray">已禁用</span>' : '') +
            '</b>' +
            '<span>' + r.account + (r.phone ? ' · ' + r.phone : '') +
              ' · 注册 ' + String(r.created_at).slice(0, 10) + '</span>' +
          '</span>' +
          '<span class="zhu-adm-op" data-edit="' + r.id + '">编辑</span>' +
          '<span class="zhu-adm-op zhu-adm-op-del" data-del="' + r.id + '">删除</span>' +
        '</div>';
      },
      fields: [
        { k: 'account', label: '账号', type: 'text', required: true, ph: '11 位手机号或 8-12 位学号', readonlyOnEdit: true },
        { k: 'nickname', label: '昵称', type: 'text' },
        { k: 'password', label: '密码', type: 'text', ph: '新增时必填；编辑留空表示不改' },
        { k: 'phone', label: '手机号', type: 'text' },
        { k: 'email', label: '邮箱', type: 'text' },
        { k: 'role', label: '角色', type: 'select', options: ['user', 'admin'], labels: ['普通用户', '管理员'] },
        { k: 'status', label: '状态', type: 'select', options: ['1', '0'], labels: ['正常', '禁用'] }
      ],
      toForm: function (r) {
        return {
          account: r.account, nickname: r.nickname, password: '',
          phone: r.phone || '', email: r.email || '',
          role: r.role, status: String(r.status)
        };
      },
      toBody: function (v) {
        return {
          account: v.account, nickname: v.nickname, password: v.password,
          phone: v.phone, email: v.email, role: v.role, status: Number(v.status)
        };
      }
    }
  };

  /* 运行状态：每个实体记自己的分页与关键词 */
  var ZHU_STATE = {
    news: { page: 1, size: 6, kw: '', total: 0, totalPage: 1, rows: [] },
    stocks: { page: 1, size: 8, kw: '', total: 0, totalPage: 1, rows: [] },
    users: { page: 1, size: 8, kw: '', total: 0, totalPage: 1, rows: [] }
  };

  /* ==================================================
   * 4. 列表加载 + 分页渲染
   * ================================================== */
  function zhuLoadList(zhuKey) {
    var zhuCfg = ZHU_ENTITIES[zhuKey];
    var zhuSt = ZHU_STATE[zhuKey];
    zhuApi.request(zhuCfg.api + '?page=' + zhuSt.page + '&size=' + zhuSt.size +
      '&kw=' + encodeURIComponent(zhuSt.kw)
    ).then(function (d) {
      zhuSt.total = d.total;
      zhuSt.totalPage = d.totalPage || Math.max(1, Math.ceil(d.total / zhuSt.size));
      zhuSt.rows = d.list;

      document.getElementById(zhuCfg.infoId).textContent =
        '共 ' + d.total + ' 条' + (zhuSt.kw ? '（关键词：' + zhuSt.kw + '）' : '') +
        ' · 第 ' + d.page + '/' + zhuSt.totalPage + ' 页';

      document.getElementById(zhuCfg.bodyId).innerHTML = d.list.length
        ? d.list.map(zhuCfg.row).join('')
        : '<div class="zhu-empty">没有匹配的数据</div>';

      zhuRenderPager(zhuKey);
    }).catch(function (e) {
      document.getElementById(zhuCfg.bodyId).innerHTML =
        '<div class="zhu-empty">加载失败：' + e.message + '</div>';
    });
  }

  function zhuRenderPager(zhuKey) {
    var zhuCfg = ZHU_ENTITIES[zhuKey];
    var zhuSt = ZHU_STATE[zhuKey];
    var zhuBox = document.getElementById(zhuCfg.pagerId);
    if (zhuSt.totalPage <= 1) { zhuBox.innerHTML = ''; return; }

    /* 最多显示 5 个页码按钮，当前页居中 */
    var zhuStart = Math.max(1, zhuSt.page - 2);
    var zhuEnd = Math.min(zhuSt.totalPage, zhuStart + 4);
    if (zhuEnd - zhuStart < 4) zhuStart = Math.max(1, zhuEnd - 4);

    var zhuHtml = '<button data-pg="' + (zhuSt.page - 1) + '"' + (zhuSt.page <= 1 ? ' disabled' : '') + '>上一页</button>';
    for (var i = zhuStart; i <= zhuEnd; i++) {
      zhuHtml += '<button data-pg="' + i + '"' + (i === zhuSt.page ? ' class="zhu-on"' : '') + '>' + i + '</button>';
    }
    zhuHtml += '<button data-pg="' + (zhuSt.page + 1) + '"' + (zhuSt.page >= zhuSt.totalPage ? ' disabled' : '') + '>下一页</button>';
    zhuBox.innerHTML = zhuHtml;

    zhuBox.querySelectorAll('button[data-pg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var zhuP = Number(btn.dataset.pg);
        if (zhuP < 1 || zhuP > zhuSt.totalPage) return;
        zhuSt.page = zhuP;
        zhuLoadList(zhuKey);
      });
    });
  }

  /* ==================================================
   * 5. 新增 / 编辑弹窗
   * ================================================== */
  var zhuAdmModal = document.getElementById('zhuAdmModal');
  var zhuEditing = { key: null, row: null };

  function zhuFieldHtml(f, val) {
    var zhuId = 'zhuF_' + f.k;
    var zhuReadonly = (f.readonlyOnEdit && zhuEditing.row) ? ' readonly style="background:#f7f8fa"' : '';
    var zhuPh = f.ph ? ' placeholder="' + f.ph + '"' : '';

    if (f.type === 'select') {
      var zhuOpts = f.options.map(function (o, i) {
        var zhuLabel = f.labels ? f.labels[i] : o;
        return '<option value="' + o + '"' + (String(val) === String(o) ? ' selected' : '') + '>' + zhuLabel + '</option>';
      }).join('');
      return '<div class="zhu-adm-field"><label>' + f.label + '</label>' +
        '<select id="' + zhuId + '">' + zhuOpts + '</select></div>';
    }
    if (f.type === 'textarea') {
      return '<div class="zhu-adm-field"><label>' + f.label + '</label>' +
        '<textarea id="' + zhuId + '"' + zhuPh + '>' + (val === undefined ? '' : val) + '</textarea>' +
        (f.ph ? '<p class="zhu-adm-field-hint">' + f.ph + '</p>' : '') + '</div>';
    }
    return '<div class="zhu-adm-field"><label>' + f.label + '</label>' +
      '<input type="' + (f.type === 'number' ? 'number' : 'text') + '" step="any" id="' + zhuId + '"' +
      zhuReadonly + zhuPh + ' value="' + (val === undefined || val === null ? '' : val) + '"></div>';
  }

  function zhuOpenModal(zhuKey, zhuRow) {
    var zhuCfg = ZHU_ENTITIES[zhuKey];
    zhuEditing.key = zhuKey;
    zhuEditing.row = zhuRow || null;

    document.getElementById('zhuAdmModalTitle').textContent =
      (zhuRow ? '编辑' : '新增') + zhuCfg.title;

    var zhuVals = zhuRow ? zhuCfg.toForm(zhuRow) : {};
    document.getElementById('zhuAdmModalBody').innerHTML = zhuCfg.fields.map(function (f) {
      return zhuFieldHtml(f, zhuVals[f.k]);
    }).join('');
    zhuAdmModal.classList.add('zhu-show');
  }

  function zhuCloseModal() { zhuAdmModal.classList.remove('zhu-show'); }

  /* 收集表单值 */
  function zhuCollect() {
    var zhuCfg = ZHU_ENTITIES[zhuEditing.key];
    var zhuV = {};
    zhuCfg.fields.forEach(function (f) {
      var el = document.getElementById('zhuF_' + f.k);
      zhuV[f.k] = el ? el.value.trim() : '';
    });
    return zhuV;
  }

  /* 必填校验 */
  function zhuValidate(zhuV) {
    var zhuCfg = ZHU_ENTITIES[zhuEditing.key];
    var zhuMiss = [];
    zhuCfg.fields.forEach(function (f) {
      if (f.required && !zhuV[f.k]) zhuMiss.push(f.label);
    });
    /* 用户新增必须给密码 */
    if (zhuEditing.key === 'users' && !zhuEditing.row && !zhuV.password) zhuMiss.push('密码');
    if (zhuEditing.key === 'users' && zhuV.password && zhuV.password.length < 6) return '密码至少 6 位';
    if (zhuEditing.key === 'stocks' && !/^\d{6}$/.test(zhuV.code)) return '股票代码需为 6 位数字';
    if (zhuMiss.length) return '请填写：' + zhuMiss.join('、');
    return null;
  }

  document.getElementById('zhuAdmSave').addEventListener('click', function () {
    var zhuV = zhuCollect();
    var zhuErr = zhuValidate(zhuV);
    if (zhuErr) { toast(zhuErr); return; }

    var zhuCfg = ZHU_ENTITIES[zhuEditing.key];
    var zhuBody = zhuCfg.toBody(zhuV);
    var zhuIsEdit = !!zhuEditing.row;
    var zhuPath = zhuCfg.api + (zhuIsEdit ? '/' + zhuEditing.row[zhuCfg.idKey] : '');
    var zhuMethod = zhuIsEdit ? 'PUT' : 'POST';

    var zhuBtn = document.getElementById('zhuAdmSave');
    zhuBtn.disabled = true;
    zhuBtn.textContent = '保存中...';

    zhuApi.request(zhuPath, { method: zhuMethod, body: zhuBody }).then(function () {
      toast(zhuIsEdit ? '已更新' : '已新增');
      zhuCloseModal();
      zhuLoadList(zhuEditing.key);
      if (zhuEditing.key === 'news' || zhuEditing.key === 'users') zhuRefreshDashCards();
    }).catch(function (e) {
      toast(e.message || '保存失败');
    }).then(function () {
      zhuBtn.disabled = false;
      zhuBtn.textContent = '保存';
    });
  });

  document.getElementById('zhuAdmClose').addEventListener('click', zhuCloseModal);
  document.getElementById('zhuAdmCancel').addEventListener('click', zhuCloseModal);
  zhuAdmModal.addEventListener('click', function (e) { if (e.target === zhuAdmModal) zhuCloseModal(); });

  /* ==================================================
   * 6. 删除确认
   * ================================================== */
  var zhuDelModal = document.getElementById('zhuAdmDelModal');
  var zhuDelTarget = { key: null, id: null };

  function zhuCloseDel() { zhuDelModal.classList.remove('zhu-show'); }

  document.getElementById('zhuAdmDelClose').addEventListener('click', zhuCloseDel);
  document.getElementById('zhuAdmDelCancel').addEventListener('click', zhuCloseDel);
  zhuDelModal.addEventListener('click', function (e) { if (e.target === zhuDelModal) zhuCloseDel(); });

  document.getElementById('zhuAdmDelOk').addEventListener('click', function () {
    var zhuCfg = ZHU_ENTITIES[zhuDelTarget.key];
    zhuApi.request(zhuCfg.api + '/' + zhuDelTarget.id, { method: 'DELETE' }).then(function () {
      toast('已删除');
      zhuCloseDel();
      var zhuSt = ZHU_STATE[zhuDelTarget.key];
      /* 删完当前页最后一条时回退一页，避免停在空页 */
      if (zhuSt.rows.length === 1 && zhuSt.page > 1) zhuSt.page--;
      zhuLoadList(zhuDelTarget.key);
      zhuRefreshDashCards();
    }).catch(function (e) {
      toast(e.message || '删除失败');
      zhuCloseDel();
    });
  });

  /* ==================================================
   * 7. 事件绑定：三个实体共用一套逻辑
   * ================================================== */
  Object.keys(ZHU_ENTITIES).forEach(function (zhuKey) {
    var zhuCfg = ZHU_ENTITIES[zhuKey];
    var zhuSt = ZHU_STATE[zhuKey];

    /* 新增 */
    var zhuAddBtn = document.getElementById(zhuCfg.addBtn);
    if (zhuAddBtn) {
      zhuAddBtn.addEventListener('click', function () { zhuOpenModal(zhuKey, null); });
    }

    /* 搜索：输入防抖 300ms */
    var zhuSearchEl = document.getElementById(zhuCfg.searchId);
    var zhuTimer = null;
    if (zhuSearchEl) {
      zhuSearchEl.addEventListener('input', function () {
        clearTimeout(zhuTimer);
        zhuTimer = setTimeout(function () {
          zhuSt.kw = zhuSearchEl.value.trim();
          zhuSt.page = 1;
          zhuLoadList(zhuKey);
        }, 300);
      });
    }

    /* 编辑 / 删除：事件委托，列表重绘后依然有效 */
    var zhuBodyEl = document.getElementById(zhuCfg.bodyId);
    if (zhuBodyEl) {
      zhuBodyEl.addEventListener('click', function (e) {
        var zhuEd = e.target.closest('[data-edit]');
        var zhuDl = e.target.closest('[data-del]');
        if (zhuEd) {
          var zhuId = zhuEd.dataset.edit;
          var zhuRow = zhuSt.rows.filter(function (r) {
            return String(r[zhuCfg.idKey]) === String(zhuId);
          })[0];
          if (zhuRow) zhuOpenModal(zhuKey, zhuRow);
        }
        if (zhuDl) {
          zhuDelTarget.key = zhuKey;
          zhuDelTarget.id = zhuDl.dataset.del;
          document.getElementById('zhuAdmDelText').innerHTML =
            '确定删除这条<b>' + zhuCfg.title + '</b>记录吗？删除后前台将同步消失。';
          zhuDelModal.classList.add('zhu-show');
        }
      });
    }
  });

  /* 只刷新统计卡片，不必整页重算图表 */
  function zhuRefreshDashCards() {
    zhuApi.request('/admin/stat/overview').then(function (d) {
      var zhuCards = [
        { v: d.cards.stockCount, t: '股票标的（只）' },
        { v: d.cards.newsCount, t: '资讯条数（条）' },
        { v: d.cards.userCount, t: '注册用户（人）' },
        { v: (d.cards.readsTotal / 10000).toFixed(1) + '万', t: '资讯总阅读量' }
      ];
      var zhuBox = document.getElementById('zhuStatCards');
      if (zhuBox) {
        zhuBox.innerHTML = zhuCards.map(function (c) {
          return '<div class="zhu-stat-card"><b>' + c.v + '</b><span>' + c.t + '</span></div>';
        }).join('');
      }
    }).catch(function () {});
  }

  /* ==================================================
   * 8. 启动
   * ==================================================
   * 脚本在 body 末尾同步加载，DOM 已就绪，直接初始化即可
   */
  zhuRenderDash();
  zhuLoadList('news');
  zhuLoadList('stocks');
  zhuLoadList('users');
})();
