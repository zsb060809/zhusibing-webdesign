/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-23 | 大模型：DeepSeek-V4.1-Flash
 * 操作痕迹展示页：点击截图弹出大图
 * 用事件委托挂在容器上，图片多少张都不用逐个绑事件
 */

(function () {
    'use strict';

    const wy_zoom = document.getElementById('wy_zoom');
    const wy_zoomImg = document.getElementById('wy_zoomImg');

    if (!wy_zoom || !wy_zoomImg) return;

    // 委托：点任意截图的盒子，就把里面那张图放大
    document.addEventListener('click', function (wy_e) {
        const wy_box = wy_e.target.closest('.wy_trace_img_box');
        if (!wy_box) return;

        const wy_img = wy_box.querySelector('img');
        if (!wy_img) return;

        wy_zoomImg.src = wy_img.src;
        wy_zoomImg.alt = wy_img.alt;
        wy_zoom.classList.add('wy_show');
        document.body.style.overflow = 'hidden';
    });

    // 点遮罩任意位置或按 Esc 关闭
    function wy_close() {
        wy_zoom.classList.remove('wy_show');
        wy_zoomImg.src = '';
        document.body.style.overflow = '';
    }

    wy_zoom.addEventListener('click', wy_close);

    document.addEventListener('keydown', function (wy_e) {
        if (wy_e.key === 'Escape' && wy_zoom.classList.contains('wy_show')) {
            wy_close();
        }
    });
})();
