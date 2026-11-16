/*!
 * ============================================================
 * 姓名：朱思冰（学号 24001010915）
 * 时间：2026-11-16
 * 使用模型：DeepSeek-V4.1-Flash（WorkBuddy 环境）
 * 功能名称：任务四 · 摇一摇抽今日菜谱
 * 简介：监听 devicemotion，用 accelerationIncludingGravity 算合成加速度，
 *       超过阈值 18 判定为摇动，1.5 秒冷却防止一次摇动触发多次；
 *       没有传感器 / 没有数据 / iOS 未授权时给出提示，并提供"点我抽一次"
 *       按钮作为降级方案。
 * ============================================================
 */

(function (window, document) {
    'use strict';

    /* ---------- 数据 ---------- */
    var zsb_dishes = [
        { name: '番茄炒蛋', desc: '厨房里最不容易翻车的一道，酸甜配米饭。' },
        { name: '红烧排骨', desc: '先炒糖色再小火慢炖，收汁到发亮。' },
        { name: '鱼香肉丝', desc: '没有鱼，靠泡椒、糖、醋调出"鱼香"复合味。' },
        { name: '清蒸鲈鱼', desc: '水开上锅八分钟，淋热油激出葱姜香。' },
        { name: '酸辣土豆丝', desc: '切得越细越脆，出锅前沿锅边淋一勺醋。' },
        { name: '小炒黄牛肉', desc: '大火快炒，肉片断生就起锅，嫩。' },
        { name: '麻婆豆腐', desc: '麻、辣、烫、香、酥、嫩、鲜、活，八字诀。' },
        { name: '虾仁滑蛋', desc: '蛋液七分熟就关火，余温把虾仁焖熟。' }
    ];

    /* ---------- 参数 ---------- */
    var zsb_power = 18;           // 合成加速度阈值
    var zsb_cool = 1500;          // 冷却时间（毫秒）
    var zsb_hold = 0;             // 上一次触发的时间戳

    /* ---------- 元素 ---------- */
    var zsb_result = document.getElementById('zsbResult');
    var zsb_dish = document.getElementById('zsbDish');
    var zsb_desc = document.getElementById('zsbDishDesc');
    var zsb_icon = document.getElementById('zsbPhoneIcon');
    var zsb_warn = document.getElementById('zsbWarn');
    var zsb_btn = document.getElementById('zsbDrawBtn');
    var zsb_auth_btn = document.getElementById('zsbAuthBtn');
    var zsb_state = document.getElementById('zsbState');

    var zsb_last_index = -1;
    var zsb_started = false;      // 是否已经真正开始监听
    var zsb_got_data = false;     // 是否收到过带数据的 devicemotion

    /**
     * 抽一道菜并显示出来（同一道不会连着出两次）
     */
    function zsb_draw() {
        var zsb_index = zsb_last_index;

        while (zsb_index === zsb_last_index) {
            zsb_index = Math.floor(Math.random() * zsb_dishes.length);
        }
        zsb_last_index = zsb_index;

        zsb_dish.textContent = zsb_dishes[zsb_index].name;
        zsb_desc.textContent = zsb_dishes[zsb_index].desc;

        /* 弹出动画：先去掉再重加，让动画每次都能重放 */
        zsb_result.classList.remove('zsb_show');
        zsb_icon.classList.remove('zsb_shaking');

        window.requestAnimationFrame(function () {
            zsb_result.classList.add('zsb_show');
            zsb_icon.classList.add('zsb_shaking');
        });

        if (window.navigator.vibrate) {
            window.navigator.vibrate(60);     /* 有马达的设备顺手震一下 */
        }
    }

    /**
     * 摇动判定：合成加速度超过阈值，且不在冷却期内
     * @param {DeviceMotionEvent} e 设备运动事件
     */
    function zsb_on_motion(e) {
        var zsb_acc = e.accelerationIncludingGravity;

        /* 有些设备只给 acceleration，不给 includingGravity */
        if (!zsb_acc) {
            zsb_acc = e.acceleration;
        }
        if (!zsb_acc || zsb_acc.x === null) {
            return;
        }

        zsb_got_data = true;
        zsb_state.textContent = '正在监测摇动……';

        /* 之前因为没数据弹过"不支持"，现在有数据了就收回去 */
        if (!zsb_warn.hidden) {
            zsb_warn.hidden = true;
            zsb_btn.hidden = true;
        }

        var zsb_x = zsb_acc.x || 0;
        var zsb_y = zsb_acc.y || 0;
        var zsb_z = zsb_acc.z || 0;

        /* 三轴合成：静止时约等于重力加速度 9.8，摇起来会明显超过 18 */
        var zsb_total = Math.sqrt(zsb_x * zsb_x + zsb_y * zsb_y + zsb_z * zsb_z);

        var zsb_now = Date.now();
        if (zsb_total > zsb_power && zsb_now - zsb_hold > zsb_cool) {
            zsb_hold = zsb_now;
            zsb_draw();
        }
    }

    /**
     * 开始监听（iOS 授权通过后才调这里）
     */
    function zsb_start() {
        if (zsb_started) {
            return;
        }
        zsb_started = true;

        window.addEventListener('devicemotion', zsb_on_motion);
        zsb_state.textContent = '正在监测摇动……';

        /* 2 秒内没收到任何有效数据，就当作设备不支持，放出降级按钮 */
        window.setTimeout(function () {
            if (!zsb_got_data) {
                zsb_show_unsupported('没有收到传感器数据');
            }
        }, 2000);
    }

    /**
     * 显示"不支持"提示，并把降级按钮露出来
     * @param {String} zsb_reason 原因，写进提示里
     */
    function zsb_show_unsupported(zsb_reason) {
        zsb_warn.textContent = '当前设备不支持（' + zsb_reason
            + '），请用手机打开；也可以点下面的按钮手动抽一次。';
        zsb_warn.hidden = false;
        zsb_state.textContent = '体感未启用';
        zsb_btn.hidden = false;
    }

    /* ---------- 启动流程 ---------- */
    function zsb_init() {
        /* ① 浏览器里根本没有这个事件：直接降级 */
        if (!('DeviceMotionEvent' in window)) {
            zsb_show_unsupported('浏览器没有 devicemotion');
            return;
        }

        /* ② 只有 iOS 13+ 才要求"用户点击后申请权限"。
              这里必须按平台判断：桌面版 Chrome 也带着 requestPermission，
              但调它只会被拒，页面就永远停在"等授权"上。 */
        var zsb_ua = window.navigator.userAgent;
        var zsb_is_ios = /iPad|iPhone|iPod/.test(zsb_ua)
            || (window.navigator.maxTouchPoints > 1 && /Macintosh/.test(zsb_ua));

        if (zsb_is_ios && typeof window.DeviceMotionEvent.requestPermission === 'function') {
            zsb_auth_btn.hidden = false;
            zsb_state.textContent = '需要先允许体感权限';
            zsb_auth_btn.addEventListener('click', function () {
                window.DeviceMotionEvent.requestPermission().then(function (zsb_res) {
                    if (zsb_res === 'granted') {
                        zsb_auth_btn.hidden = true;
                        zsb_start();
                    } else {
                        zsb_show_unsupported('体感权限被拒绝');
                    }
                }).catch(function () {
                    zsb_show_unsupported('体感权限申请失败');
                });
            });
            return;
        }

        zsb_start();
    }

    zsb_btn.addEventListener('click', zsb_draw);

    zsb_init();

    /* 对外暴露，方便在控制台里调试 */
    window.zsb_sensor = {
        draw: zsb_draw,
        get_threshold: function () {
            return zsb_power;
        }
    };

})(window, document);
