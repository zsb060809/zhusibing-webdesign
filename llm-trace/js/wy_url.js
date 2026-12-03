/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-23 | 大模型：DeepSeek-V4.1-Flash
 * 把当前页面的真实访问地址显示在页面顶部
 * 用 location.href 现取，不写死：换成别的端口或域名，这里会跟着变
 * 截图时地址栏不一定能截进来，页面里固定显示一份，检查端口（8915）更方便
 */

(function () {
    'use strict';

    const wy_slots = document.querySelectorAll('[data-wy-url]');
    if (!wy_slots.length) return;

    // 去掉查询串和哈希，只留协议 + 主机 + 路径，够看清端口就行
    const wy_url = window.location.origin + window.location.pathname;

    wy_slots.forEach(function (wy_el) {
        wy_el.textContent = wy_url;
        wy_el.title = '当前页面真实访问地址：' + window.location.href;
    });

    console.log('[页面地址] ' + wy_url);
})();
