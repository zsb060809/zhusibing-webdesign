/*!
 * ============================================================
 * 姓名：朱思冰（学号 24001010915）
 * 时间：2026-11-16
 * 使用模型：DeepSeek-V4.1-Flash（WorkBuddy 环境）
 * 功能名称：任务三 · 图片查看器（双指缩放 + 双击放大 + 单指拖动）
 * 简介：以「translate + scale」两个量描述图片状态，transform-origin 定在左上角；
 *       双指缩放时用两指中点做锚点，保证中点下方那一点不动，所以画面不会"跳"；
 *       缩放限制在 1～4 倍，越界时阻尼、松手回弹；1 倍时禁止拖动。
 * ============================================================
 */

(function (window, document) {
    'use strict';

    var zsb_viewer = document.getElementById('zsbViewer');
    var zsb_img = document.getElementById('zsbPhoto');
    var zsb_badge = document.getElementById('zsbScaleBadge');

    /* ---------- 状态 ---------- */
    var zsb_scale = 1;            // 当前缩放倍数
    var zsb_tx = 0;               // 横向位移（px）
    var zsb_ty = 0;               // 纵向位移（px）

    var zsb_min = 1;              // 最小 1 倍
    var zsb_max = 4;              // 最大 4 倍
    var zsb_damp = 0.25;          // 越界阻尼：超出部分只跟手 25%

    /* 手势过程量 */
    var zsb_mid_x = 0;            // 两指中点（相对容器）
    var zsb_mid_y = 0;
    var zsb_start_dist = 0;       // 两指初始间距
    var zsb_start_scale = 1;      // 缩放开始时的倍数
    var zsb_start_tx = 0;
    var zsb_start_ty = 0;
    var zsb_start_mid_x = 0;
    var zsb_start_mid_y = 0;

    var zsb_finger_x = 0;         // 单指起点
    var zsb_finger_y = 0;
    var zsb_touch_time = 0;       // 按下时刻，用来判断"双击"
    var zsb_moved = 0;            // 按下到抬起的移动量，判断是"点"还是"拖"
    var zsb_last_tap = 0;         // 上一次抬手的时间戳
    var zsb_pinching = false;     // 是否处于双指状态

    /**
     * 取容器尺寸：每次用到时现算，横竖屏切换后自然就是新值
     */
    function zsb_size() {
        return {
            w: zsb_viewer.clientWidth,
            h: zsb_viewer.clientHeight
        };
    }

    /**
     * 算两点之间的直线距离（勾股定理的现成函数）
     */
    function zsb_dist(zsb_a, zsb_b) {
        return Math.hypot(zsb_b.clientX - zsb_a.clientX, zsb_b.clientY - zsb_a.clientY);
    }

    /**
     * 把位置限制在边界内：放大后图片边缘不能跑到容器里面来
     * @param {Number} zsb_s 倍数
     * @param {Number} zsb_x 横向位移
     * @param {Number} zsb_y 纵向位移
     * @return {Object} 修正后的 { x, y }
     */
    function zsb_fix(zsb_s, zsb_x, zsb_y) {
        var zsb_box = zsb_size();
        var zsb_min_x = zsb_box.w * (1 - zsb_s);
        var zsb_min_y = zsb_box.h * (1 - zsb_s);

        if (zsb_x > 0) { zsb_x = 0; }
        if (zsb_x < zsb_min_x) { zsb_x = zsb_min_x; }
        if (zsb_y > 0) { zsb_y = 0; }
        if (zsb_y < zsb_min_y) { zsb_y = zsb_min_y; }

        return { x: zsb_x, y: zsb_y };
    }

    /**
     * 把当前状态写到 style 上，并更新右下角的倍数徽章
     */
    function zsb_apply() {
        zsb_img.style.transform = 'translate(' + zsb_tx + 'px,' + zsb_ty + 'px) scale(' + zsb_scale + ')';
        zsb_badge.textContent = zsb_scale.toFixed(2) + '×';
    }

    /**
     * 带动画地切换到某个状态（双击、回弹都走这里）
     * @param {Number} zsb_s 目标倍数
     * @param {Number} zsb_x 目标横向位移
     * @param {Number} zsb_y 目标纵向位移
     */
    function zsb_animate_to(zsb_s, zsb_x, zsb_y) {
        zsb_viewer.classList.add('zsb_anim');
        zsb_scale = zsb_s;
        zsb_tx = zsb_x;
        zsb_ty = zsb_y;
        zsb_apply();

        window.setTimeout(function () {
            zsb_viewer.classList.remove('zsb_anim');
        }, 260);
    }

    /**
     * 缩回 1 倍并回到左上角（也就是画面居中）
     */
    function zsb_reset() {
        zsb_animate_to(1, 0, 0);
    }

    /* ---------- 按下 ---------- */
    function zsb_on_start(e) {
        zsb_moved = 0;
        zsb_touch_time = Date.now();

        if (e.touches.length >= 2) {
            /* 双指：记下起始间距与状态，后面每帧按比例缩放 */
            zsb_pinching = true;
            zsb_start_dist = zsb_dist(e.touches[0], e.touches[1]);

            var zsb_box = zsb_viewer.getBoundingClientRect();
            zsb_start_mid_x = (e.touches[0].clientX + e.touches[1].clientX) / 2 - zsb_box.left;
            zsb_start_mid_y = (e.touches[0].clientY + e.touches[1].clientY) / 2 - zsb_box.top;

            zsb_start_scale = zsb_scale;
            zsb_start_tx = zsb_tx;
            zsb_start_ty = zsb_ty;
            return;
        }

        /* 单指：记起点，用来拖动或判断双击 */
        zsb_pinching = false;
        zsb_finger_x = e.touches[0].clientX;
        zsb_finger_y = e.touches[0].clientY;
        zsb_start_tx = zsb_tx;
        zsb_start_ty = zsb_ty;
    }

    /* ---------- 移动 ---------- */
    function zsb_on_move(e) {
        if (e.touches.length >= 2) {
            e.preventDefault();      /* 挡住浏览器自己把整页放大 */

            var zsb_d = zsb_dist(e.touches[0], e.touches[1]);
            if (!zsb_start_dist) {
                return;
            }

            /* ① 先算出"想要的倍数" */
            var zsb_want = zsb_start_scale * (zsb_d / zsb_start_dist);

            /* ② 超出 1～4 的部分打折扣，手感上是"拉不动"而不是突然停住 */
            if (zsb_want > zsb_max) {
                zsb_want = zsb_max + (zsb_want - zsb_max) * zsb_damp;
            } else if (zsb_want < zsb_min) {
                zsb_want = zsb_min - (zsb_min - zsb_want) * zsb_damp;
            }
            zsb_scale = zsb_want;

            /* ③ 关键：以两指中点为锚点重算位移，保证中点下那一点不动 */
            var zsb_box = zsb_viewer.getBoundingClientRect();
            zsb_mid_x = (e.touches[0].clientX + e.touches[1].clientX) / 2 - zsb_box.left;
            zsb_mid_y = (e.touches[0].clientY + e.touches[1].clientY) / 2 - zsb_box.top;

            var zsb_k = zsb_scale / zsb_start_scale;
            zsb_tx = zsb_mid_x - (zsb_start_mid_x - zsb_start_tx) * zsb_k;
            zsb_ty = zsb_mid_y - (zsb_start_mid_y - zsb_start_ty) * zsb_k;

            zsb_apply();
            return;
        }

        /* 单指：只有放大之后才允许拖动 */
        if (zsb_pinching || zsb_scale <= 1) {
            return;
        }

        e.preventDefault();

        var zsb_dx = e.touches[0].clientX - zsb_finger_x;
        var zsb_dy = e.touches[0].clientY - zsb_finger_y;
        zsb_moved = Math.max(zsb_moved, Math.abs(zsb_dx) + Math.abs(zsb_dy));

        var zsb_limited = zsb_fix(zsb_scale, zsb_start_tx + zsb_dx, zsb_start_ty + zsb_dy);

        /* 到边界还想继续拖：只跟手 30%，松手再弹回去 */
        zsb_tx = zsb_start_tx + zsb_dx;
        zsb_ty = zsb_start_ty + zsb_dy;
        if (zsb_tx > 0 || zsb_tx < zsb_limited.x) {
            zsb_tx = zsb_limited.x + (zsb_tx - zsb_limited.x) * 0.3;
        }
        if (zsb_ty > 0 || zsb_ty < zsb_limited.y) {
            zsb_ty = zsb_limited.y + (zsb_ty - zsb_limited.y) * 0.3;
        }

        zsb_apply();
    }

    /* ---------- 抬起 ---------- */
    function zsb_on_end(e) {
        var zsb_was_pinching = zsb_pinching;
        zsb_pinching = false;

        /* 双指松开：倍数超出 1～4 就弹回来；位置也重新收进边界 */
        if (zsb_was_pinching) {
            var zsb_target = zsb_scale;

            if (zsb_target < zsb_min) {
                zsb_target = zsb_min;
            }
            if (zsb_target > zsb_max) {
                zsb_target = zsb_max;
            }

            var zsb_fixed = zsb_fix(zsb_target, zsb_tx, zsb_ty);
            zsb_animate_to(zsb_target, zsb_fixed.x, zsb_fixed.y);

            /* 抬起一根手指、还剩一根时，重新记起点：
               否则接着拖会用缩放前的旧起点，画面会"跳"一下 */
            if (e.touches && e.touches.length === 1) {
                zsb_finger_x = e.touches[0].clientX;
                zsb_finger_y = e.touches[0].clientY;
                zsb_start_tx = zsb_fixed.x;
                zsb_start_ty = zsb_fixed.y;
            }
            return;
        }

        /* 单指：先收边界 */
        if (zsb_scale > 1) {
            var zsb_fixed2 = zsb_fix(zsb_scale, zsb_tx, zsb_ty);
            if (zsb_fixed2.x !== zsb_tx || zsb_fixed2.y !== zsb_ty) {
                zsb_animate_to(zsb_scale, zsb_fixed2.x, zsb_fixed2.y);
            }
        }

        /* 判断双击：按下抬起间隔短、几乎没移动，且距上次点击 300ms 内 */
        var zsb_now = Date.now();
        var zsb_is_tap = (zsb_now - zsb_touch_time < 250 && zsb_moved < 12);

        if (!zsb_is_tap) {
            zsb_last_tap = 0;
            return;
        }

        if (zsb_now - zsb_last_tap < 300) {
            zsb_last_tap = 0;

            if (zsb_scale > 1) {
                zsb_reset();                       /* 现在是放大 → 回到 1 倍 */
            } else {
                /* 现在是 1 倍 → 放大到 2 倍，并以双击位置为中心 */
                var zsb_box = zsb_viewer.getBoundingClientRect();
                var zsb_px = e.changedTouches[0].clientX - zsb_box.left;
                var zsb_py = e.changedTouches[0].clientY - zsb_box.top;
                var zsb_target_scale = 2;

                var zsb_new_tx = zsb_px - zsb_px * zsb_target_scale;
                var zsb_new_ty = zsb_py - zsb_py * zsb_target_scale;
                var zsb_edge = zsb_fix(zsb_target_scale, zsb_new_tx, zsb_new_ty);

                zsb_animate_to(zsb_target_scale, zsb_edge.x, zsb_edge.y);
            }
        } else {
            zsb_last_tap = zsb_now;
        }
    }

    /**
     * 横竖屏切换或窗口尺寸变化：不重置状态，只把位置重新收进新边界
     */
    function zsb_on_resize() {
        if (zsb_scale <= 1) {
            zsb_scale = 1;
            zsb_tx = 0;
            zsb_ty = 0;
            zsb_apply();
            return;
        }

        var zsb_fixed = zsb_fix(zsb_scale, zsb_tx, zsb_ty);
        zsb_tx = zsb_fixed.x;
        zsb_ty = zsb_fixed.y;
        zsb_apply();
    }

    zsb_viewer.addEventListener('touchstart', zsb_on_start, { passive: false });
    zsb_viewer.addEventListener('touchmove', zsb_on_move, { passive: false });
    zsb_viewer.addEventListener('touchend', zsb_on_end, { passive: true });
    zsb_viewer.addEventListener('touchcancel', function () {
        zsb_pinching = false;
        if (zsb_scale < 1) {
            zsb_reset();
        }
    });

    window.addEventListener('orientationchange', zsb_on_resize);
    window.addEventListener('resize', zsb_on_resize);

    zsb_apply();

    /* 对外暴露，方便在控制台里调试 */
    window.zsb_zoom = {
        reset: zsb_reset,
        get_state: function () {
            return { scale: zsb_scale, x: zsb_tx, y: zsb_ty };
        }
    };

})(window, document);
