/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_news.js —— 资讯列表页 + 资讯详情页脚本（两页共用）
 *
 * JS 效果：①资讯分页加载（调 /api/news 带 page 参数）
 *          ②栏目 tab 切换过滤
 *          ③详情页 URL 传参：location.search 取 id 调 /api/news/:id
 *          ④“换一篇”随机跳转
 * 数据：全部来自后端接口，不再读本地 JSON
 */
(function () {
  'use strict';
  var fmtPct = window.zhuCommon.fmtPct;
  var cls = window.zhuCommon.cls;

  /* ============ 资讯列表页 ============ */
  function zhuInitNewsList() {
    var rowsBox = document.getElementById('zhuNewsRows');
    if (!rowsBox) return;

    var PAGE_SIZE = 5;
    var curTag = '全部';
    var curPage = 1;
    var total = 0;
    var btn = document.getElementById('zhuLoadMore');
    var countEl = document.getElementById('zhuNewsCount');

    /* 单条资讯（App 行式：左文右图） */
    function zhuRowHtml(n) {
      return '<a class="zhu-news-row" href="article.html?id=' + n.id + '">' +
        '<span class="zhu-nr-main"><h4>' + n.title + '</h4>' +
        '<p class="zhu-nr-sum">' + n.summary + '</p>' +
        '<p><span class="zhu-tag">' + n.tag + '</span>' + n.source + ' · ' + n.time + '</p></span>' +
        '<img class="zhu-nr-img" src="' + n.img + '" alt="资讯配图"></a>';
    }

    /* 拉取某一页并追加 */
    function zhuLoadPage(zhuReset) {
      if (zhuReset) { curPage = 1; rowsBox.innerHTML = ''; }
      zhuApi.news({ tag: curTag, page: curPage, size: PAGE_SIZE }).then(function (d) {
        total = d.total;
        var html = d.list.map(zhuRowHtml).join('');
        if (zhuReset) rowsBox.innerHTML = html;
        else rowsBox.insertAdjacentHTML('beforeend', html);

        if (countEl) countEl.textContent = (curPage * PAGE_SIZE > total ? total : curPage * PAGE_SIZE) + '/' + total;
        if (!d.list.length && zhuReset) {
          rowsBox.innerHTML = '<div class="zhu-empty">该栏目暂无资讯</div>';
        }
        if (curPage * PAGE_SIZE >= total) {
          btn.textContent = '没有更多了';
          btn.disabled = true;
        } else {
          btn.textContent = '加载更多';
          btn.disabled = false;
        }
      }).catch(function (e) {
        zhuCommon.toast('资讯加载失败：' + e.message);
      });
    }

    zhuLoadPage(true);

    btn.addEventListener('click', function () {
      curPage++;
      zhuLoadPage(false);
    });

    /* 栏目 tab 切换 */
    document.querySelectorAll('#zhuNewsTabs li').forEach(function (li) {
      li.addEventListener('click', function () {
        document.querySelectorAll('#zhuNewsTabs li').forEach(function (x) { x.classList.remove('zhu-on'); });
        li.classList.add('zhu-on');
        curTag = li.textContent.trim();
        zhuLoadPage(true);
      });
    });

    /* 热门阅读：按阅读量取前 5 */
    zhuApi.newsHot(5).then(function (d) {
      document.getElementById('zhuHotList').innerHTML = d.list.map(function (n, i) {
        return '<li><i>' + (i + 1) + '</i><a class="zhu-hot-title" href="article.html?id=' + n.id + '">' +
          n.title + '</a><span class="zhu-hot-reads">' + (n.reads / 10000).toFixed(1) + '万</span></li>';
      }).join('');
    });
  }

  /* ============ 资讯详情页 ============ */
  function zhuInitArticle() {
    var box = document.getElementById('zhuArticleBody');
    if (!box) return;

    /* URL 传参：article.html?id=3 取 id 再调详情接口 */
    var zhuParams = new URLSearchParams(location.search);
    var zhuId = parseInt(zhuParams.get('id') || '1', 10);

    zhuApi.newsDetail(zhuId).then(function (n) {
      document.title = n.title + ' - 同花顺仿站 - 24001010915朱思冰';
      document.getElementById('zhuArtTitle').textContent = n.title;
      document.getElementById('zhuArtMeta').textContent =
        n.source + '　' + n.time + '　阅读 ' + Number(n.reads).toLocaleString() + '　【' + n.tag + '】';
      document.getElementById('zhuArtImg').src = n.img;
      document.getElementById('zhuArtContent').innerHTML =
        '<p class="zhu-art-lead">' + n.summary + '</p>' +
        n.content.map(function (p) { return '<p>' + p + '</p>'; }).join('') +
        '<p class="zhu-art-note">（本文为课程演示用模拟稿件，数据不构成投资建议。）</p>';

      /* 相关阅读：同栏目文章，接口已按阅读量排序 */
      document.getElementById('zhuRelList').innerHTML = n.related.map(function (x, i) {
        return '<li><i>' + (i + 1) + '</i><a class="zhu-hot-title" href="article.html?id=' + x.id + '">' +
          x.title + '</a></li>';
      }).join('');

      /* “换一篇”：随机跳到另一篇 */
      document.getElementById('zhuArtNext').addEventListener('click', function (e) {
        e.preventDefault();
        if (!n.related.length) return;
        var pick = n.related[Math.floor(Math.random() * n.related.length)];
        location.href = 'article.html?id=' + pick.id;
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="zhu-empty">' + e.message + '</div>';
    });

    /* 热点个股（右侧） */
    zhuApi.stockRank('amount', 5).then(function (d) {
      document.getElementById('zhuHotStocks').innerHTML = d.list.map(function (s) {
        return '<a class="zhu-row" href="gupiao.html?code=' + s.code + '">' +
          '<span class="zhu-row-main"><span class="zhu-row-name">' + s.name + '</span>' +
          '<span class="zhu-row-sub">' + s.code + '</span></span>' +
          '<span class="zhu-row-price ' + cls(s.changePct) + '">' + s.price.toFixed(2) + '</span>' +
          '<span class="zhu-pct-box ' + cls(s.changePct) + '">' + fmtPct(s.changePct) + '</span></a>';
      }).join('');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    zhuInitNewsList();
    zhuInitArticle();
  });
})();
