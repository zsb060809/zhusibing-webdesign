/**
 * zhu_ai_kb.js —— AI 知识库页面逻辑
 * 学号：24001010915  姓名：朱思冰
 * 功能：上传文档 → 查看入库文件 → 基于知识库提问
 */
(function () {
  'use strict';

  var zhuApi = '/api/ai';

  var zhuEl = {
    drop: document.getElementById('zhuKbDrop'),
    file: document.getElementById('zhuKbFile'),
    loading: document.getElementById('zhuKbLoading'),
    list: document.getElementById('zhuKbList'),
    stat: document.getElementById('zhuKbStat'),
    q: document.getElementById('zhuKbQ'),
    ask: document.getElementById('zhuKbAsk'),
    card: document.getElementById('zhuKbAnswerCard'),
    answer: document.getElementById('zhuKbAnswer'),
    answerMeta: document.getElementById('zhuKbAnswerMeta'),
    hits: document.getElementById('zhuKbHits')
  };

  /* ---------- 工具 ---------- */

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

  /* 取扩展名，用于列表图标上的文字 */
  function zhuExt(zhuName) {
    var zhuParts = String(zhuName || '').split('.');
    return zhuParts.length > 1 ? zhuParts.pop().toUpperCase().slice(0, 4) : 'FILE';
  }

  /* ============================================================
     一、文件列表
     ============================================================ */

  function zhuLoadFiles() {
    fetch(zhuApi + '/kb/files').then(function (zhuR) {
      return zhuR.json();
    }).then(function (zhuD) {
      if (zhuD.code !== 0) throw new Error(zhuD.msg || '读取失败');

      var zhuData = zhuD.data || {};
      var zhuFiles = zhuData.list || [];
      zhuEl.stat.textContent = zhuFiles.length + ' 个文件 · ' + (zhuData.chunkTotal || 0) + ' 个片段';

      if (!zhuFiles.length) {
        zhuEl.list.innerHTML =
          '<p style="padding:24px 14px;text-align:center;font-size:12px;color:#999;line-height:1.8;">' +
          '还没有文件，上传一份试试<br>上传后 AI 对话会优先按资料回答</p>';
        return;
      }

      zhuEl.list.innerHTML = '';
      zhuFiles.forEach(function (zhuF) {
        var zhuRow = document.createElement('div');
        zhuRow.className = 'zhu-kb-file';
        zhuRow.innerHTML =
          '<div class="zhu-kb-file-ico">' + zhuEsc(zhuExt(zhuF.file_name)) + '</div>' +
          '<div class="zhu-kb-file-txt">' +
            '<strong title="' + zhuEsc(zhuF.file_name) + '">' + zhuEsc(zhuF.file_name) + '</strong>' +
            '<span>' + (zhuF.chunk_count || 0) + ' 个片段 · ' + (zhuF.char_count || 0) + ' 字' +
              (zhuF.vec_chunks > 0 ? ' · ' + zhuF.vec_chunks + ' 片已向量化' : ' · 仅关键词') + '</span>' +
          '</div>' +
          '<button class="zhu-kb-del" type="button" title="删除">×</button>';

        zhuRow.querySelector('.zhu-kb-del').addEventListener('click', function () {
          if (!confirm('删除「' + zhuF.file_name + '」及其全部片段？')) return;
          fetch(zhuApi + '/kb/files/' + zhuF.id, { method: 'DELETE' })
            .then(function (zhuR2) { return zhuR2.json(); })
            .then(function (zhuD2) {
              if (zhuD2.code !== 0) throw new Error(zhuD2.msg);
              zhuToast('已删除');
              zhuLoadFiles();
            })
            .catch(function (zhuE) { zhuToast('删除失败：' + zhuE.message); });
        });

        zhuEl.list.appendChild(zhuRow);
      });
    }).catch(function (zhuE) {
      zhuEl.list.innerHTML =
        '<p style="padding:20px 14px;text-align:center;font-size:12px;color:#c22;">读取失败：' + zhuEsc(zhuE.message) + '</p>';
    });
  }

  /* ============================================================
     二、上传
     ============================================================ */

  function zhuUpload(zhuFileObj) {
    if (!zhuFileObj) return;

    /* 前端先做一次大小校验，20MB 与后端保持一致 */
    if (zhuFileObj.size > 20 * 1024 * 1024) {
      zhuToast('文件超过 20MB，请换小一点的');
      return;
    }

    var zhuForm = new FormData();
    zhuForm.append('file', zhuFileObj);

    zhuEl.loading.classList.add('zhu-show');
    zhuEl.loading.textContent = '正在解析「' + zhuFileObj.name + '」并生成向量，请稍候…';

    fetch(zhuApi + '/kb/upload', { method: 'POST', body: zhuForm })
      .then(function (zhuR) { return zhuR.json(); })
      .then(function (zhuD) {
        if (zhuD.code !== 0) throw new Error(zhuD.msg || '上传失败');
        var zhuData = zhuD.data || {};
        zhuToast('入库成功：' + zhuData.chunk_count + ' 个片段');
        zhuLoadFiles();
      })
      .catch(function (zhuE) {
        zhuToast('上传失败：' + zhuE.message);
      })
      .then(function () {
        zhuEl.loading.classList.remove('zhu-show');
        zhuEl.file.value = '';
      });
  }

  /* ============================================================
     三、知识库问答
     ============================================================ */

  function zhuAsk() {
    var zhuText = (zhuEl.q.value || '').trim();
    if (!zhuText) {
      zhuToast('先输入问题');
      return;
    }

    zhuEl.ask.disabled = true;
    zhuEl.ask.textContent = '…';
    zhuEl.card.style.display = 'block';
    zhuEl.answer.textContent = '检索中…';
    zhuEl.answerMeta.textContent = '';
    zhuEl.hits.innerHTML = '';

    var zhuStart = Date.now();

    fetch(zhuApi + '/kb/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: zhuText })
    }).then(function (zhuR) { return zhuR.json(); })
      .then(function (zhuD) {
        if (zhuD.code !== 0) throw new Error(zhuD.msg || '提问失败');
        var zhuData = zhuD.data || {};

        zhuEl.answer.textContent = zhuData.answer || '（无回答）';
        zhuEl.answerMeta.textContent =
          zhuData.model + ' · ' + ((Date.now() - zhuStart) / 1000).toFixed(1) + 's';

        /* 命中片段列表 */
        var zhuList = zhuData.hits || [];
        if (!zhuList.length) {
          zhuEl.hits.innerHTML =
            '<p style="font-size:11.5px;color:#999;">没有检索到相关片段，AI 据此回答「资料中没有提到」</p>';
          return;
        }

        zhuEl.hits.innerHTML =
          '<p style="font-size:11.5px;color:#999;margin-bottom:6px;">' +
          '检索到 ' + zhuList.length + ' 个片段（' +
          (zhuData.mode === 'vector' ? '向量检索' : '关键词检索') + '）</p>' +
          zhuList.map(function (zhuH, zhuI) {
            return '<div style="background:#fafafa;border-radius:6px;padding:8px 10px;margin-bottom:6px;' +
              'font-size:11.5px;line-height:1.6;color:#666;">' +
              '<strong style="color:#333;">片段 ' + (zhuI + 1) + '</strong> · ' +
              '相似度 ' + zhuH.score + ' · ' + zhuEsc(zhuH.file_name) +
              '<div style="margin-top:3px;color:#888;">' +
              zhuEsc(String(zhuH.content || '').slice(0, 90)) + '…</div></div>';
          }).join('');
      })
      .catch(function (zhuE) {
        zhuEl.answer.textContent = '提问失败：' + zhuE.message;
      })
      .then(function () {
        zhuEl.ask.disabled = false;
        zhuEl.ask.textContent = '提问';
      });
  }

  /* ============================================================
     四、事件绑定
     ============================================================ */

  document.addEventListener('DOMContentLoaded', function () {
    zhuLoadFiles();

    /* 选择文件后立刻上传 */
    zhuEl.file.addEventListener('change', function () {
      zhuUpload(zhuEl.file.files && zhuEl.file.files[0]);
    });

    /* 拖拽上传 */
    ['dragenter', 'dragover'].forEach(function (zhuEvName) {
      zhuEl.drop.addEventListener(zhuEvName, function (zhuEv) {
        zhuEv.preventDefault();
        zhuEl.drop.classList.add('zhu-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (zhuEvName) {
      zhuEl.drop.addEventListener(zhuEvName, function (zhuEv) {
        zhuEv.preventDefault();
        zhuEl.drop.classList.remove('zhu-over');
      });
    });
    zhuEl.drop.addEventListener('drop', function (zhuEv) {
      var zhuFiles = zhuEv.dataTransfer && zhuEv.dataTransfer.files;
      if (zhuFiles && zhuFiles.length) zhuUpload(zhuFiles[0]);
    });

    zhuEl.ask.addEventListener('click', zhuAsk);

    /* Ctrl + Enter 提交问题 */
    zhuEl.q.addEventListener('keydown', function (zhuEv) {
      if (zhuEv.key === 'Enter' && (zhuEv.ctrlKey || zhuEv.metaKey)) {
        zhuEv.preventDefault();
        zhuAsk();
      }
    });
  });
})();
