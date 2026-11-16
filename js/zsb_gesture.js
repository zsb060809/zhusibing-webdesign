/*!
 * ============================================================
 * 姓名：朱思冰（学号 24001010915）
 * 时间：2026-11-16
 * 使用模型：DeepSeek-V4.1-Flash（WorkBuddy 环境）
 * 功能名称：任务二 · 手势卡片（左右滑动切换中华美食）
 * 简介：监听 touchstart / touchend，用 changedTouches[0] 算横向位移；
 *       阈值 40px 过滤误触，300ms 冷却防止一次快滑跳两张；
 *       到边界给出提示文字，切换带 0.3s 过渡动画。
 * ============================================================
 */

(function (window, document) {
    'use strict';

    /* ---------- 数据：四道菜 ---------- */
    var zsb_dishes = [
        {
            name: '北京烤鸭',
            desc: '果木炭火烤制，皮脆肉嫩，片成薄片配荷叶饼、甜面酱和葱丝。',
            grad: 0
        },
        {
            name: '四川麻婆豆腐',
            desc: '麻、辣、烫、香、酥、嫩、鲜、活八字诀，一勺红油裹住嫩豆腐。',
            grad: 1
        },
        {
            name: '广式虾饺',
            desc: '澄面做皮，透亮见馅，一口一只，是早茶桌上最先被抢空的一笼。',
            grad: 2
        },
        {
            name: '兰州牛肉面',
            desc: '一清二白三红四绿五黄，拉面师傅手里的面能拉出九种粗细。',
            grad: 3
        }
    ];

    /* ---------- 状态 ---------- */
    var zsb_index = 0;            // 当前第几张（0 起）
    var zsb_start_x = 0;          // 手指按下时的横坐标
    var zsb_start_y = 0;          // 手指按下时的纵坐标
    var zsb_locked = false;       // 动画进行中，锁住不响应
    var zsb_last_time = 0;        // 上一次切换的时间戳，用于冷却
    var zsb_line = 40;            // 滑动阈值：小于它算误触
    var zsb_cool = 300;           // 冷却时间，防止一次快滑跳两张

    /* ---------- 元素 ---------- */
    var zsb_stage = document.getElementById('zsbStage');
    var zsb_card = document.getElementById('zsbCard');
    var zsb_name = document.getElementById('zsbDishName');
    var zsb_desc = document.getElementById('zsbDishDesc');
    var zsb_no = document.getElementById('zsbDishNo');
    var zsb_pos = document.getElementById('zsbPos');
    var zsb_toast = document.getElementById('zsbToast');
    var zsb_dots = document.querySelectorAll('#zsbDots i');

    /**
     * 显示一条临时提示（例如"已经是最后一张"）
     * @param {String} zsb_text 提示文字
     */
    function zsb_tip(zsb_text) {
        zsb_toast.textContent = zsb_text;
        zsb_toast.classList.add('zsb_show');
        window.clearTimeout(zsb_tip.zsb_timer);
        zsb_tip.zsb_timer = window.setTimeout(function () {
            zsb_toast.classList.remove('zsb_show');
        }, 1400);
    }

    /**
     * 把数据写进卡片：菜名、简介、编号、底部"第 x/4 张"与圆点
     */
    function zsb_paint() {
        var zsb_item = zsb_dishes[zsb_index];

        zsb_name.textContent = zsb_item.name;
        zsb_desc.textContent = zsb_item.desc;
        zsb_no.textContent = 'NO.0' + (zsb_index + 1);
        zsb_pos.textContent = '第 ' + (zsb_index + 1) + ' / ' + zsb_dishes.length + ' 张';

        /* 渐变背景：先删掉旧的 zsb_g0~3，再加新的 */
        zsb_card.className = zsb_card.className.replace(/\szsb_g\d/g, '');
        zsb_card.classList.add('zsb_g' + zsb_item.grad);

        /* 圆点：先全部取消，再点亮当前 */
        for (var zsb_i = 0; zsb_i < zsb_dots.length; zsb_i++) {
            zsb_dots[zsb_i].classList.remove('zsb_on');
        }
        zsb_dots[zsb_index].classList.add('zsb_on');
    }

    /**
     * 切换卡片
     * @param {Number} zsb_dir 1 表示左滑看下一张，-1 表示右滑看上一张
     */
    function zsb_switch(zsb_dir) {
        var zsb_next_index = zsb_index + zsb_dir;

        /* 边界处理：到头了只提示，不动画面 */
        if (zsb_next_index < 0) {
            zsb_tip('已经是第一张了');
            return;
        }
        if (zsb_next_index > zsb_dishes.length - 1) {
            zsb_tip('已经是最后一张了');
            return;
        }

        var zsb_now = Date.now();
        if (zsb_locked || zsb_now - zsb_last_time < zsb_cool) {
            return;                 /* 冷却期内忽略，避免一次快滑跳两张 */
        }
        zsb_locked = true;
        zsb_last_time = zsb_now;

        /* ① 先让当前这张甩出去 */
        zsb_card.classList.add(zsb_dir > 0 ? 'zsb_out_left' : 'zsb_out_right');

        window.setTimeout(function () {
            zsb_index = zsb_next_index;
            zsb_paint();

            /* ② 把卡片瞬移到另一侧（关掉过渡），再让它滑回原位 */
            zsb_card.classList.remove('zsb_out_left', 'zsb_out_right');
            zsb_card.classList.add(zsb_dir > 0 ? 'zsb_enter_right' : 'zsb_enter_left');

            window.requestAnimationFrame(function () {
                window.requestAnimationFrame(function () {
                    zsb_card.classList.remove('zsb_enter_right', 'zsb_enter_left');
                    zsb_locked = false;   /* 动画回来，解锁 */
                });
            });
        }, 200);
    }

    /**
     * 绑定触摸事件：按下记起点，抬手算位移再决定方向
     */
    function zsb_bind() {
        zsb_stage.addEventListener('touchstart', function (e) {
            var zsb_t = e.touches[0];
            zsb_start_x = zsb_t.clientX;
            zsb_start_y = zsb_t.clientY;
        }, { passive: true });

        zsb_stage.addEventListener('touchend', function (e) {
            /* 抬手时用 changedTouches：这根手指已经从 touches 里移除了 */
            var zsb_t = e.changedTouches[0];
            var zsb_dx = zsb_t.clientX - zsb_start_x;
            var zsb_dy = zsb_t.clientY - zsb_start_y;

            /* 竖向为主就交给页面滚动，不抢手势 */
            if (Math.abs(zsb_dy) > Math.abs(zsb_dx)) {
                return;
            }

            /* 距离不够：当作误触 */
            if (Math.abs(zsb_dx) < zsb_line) {
                return;
            }

            zsb_switch(zsb_dx < 0 ? 1 : -1);
        }, { passive: true });
    }

    zsb_paint();
    zsb_bind();

    /* 对外暴露，方便在控制台里调试 */
    window.zsb_gesture = {
        switch_to: zsb_switch,
        get_index: function () {
            return zsb_index;
        }
    };

})(window, document);
