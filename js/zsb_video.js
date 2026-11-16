/*!
 * ============================================================
 * 姓名：朱思冰（学号 24001010915）
 * 时间：2026-11-16
 * 使用模型：DeepSeek-V4.1-Flash（WorkBuddy 环境）
 * 功能名称：演示视频占位检查
 * 简介：任务三、任务四要插入手机实拍视频。视频文件放好以后页面自动播放，
 *       还没放时把提示文字显示出来，避免出现一块黑框什么都不说。
 * ============================================================
 */

(function (window, document) {
    'use strict';

    var zsb_videos = document.querySelectorAll('video[data-zsb-video]');

    for (var zsb_i = 0; zsb_i < zsb_videos.length; zsb_i++) {
        (function (zsb_video) {
            var zsb_tip = document.getElementById(zsb_video.getAttribute('data-zsb-video'));

            if (!zsb_tip) {
                return;
            }

            /* 视频能读出时长，说明文件在，收起提示 */
            zsb_video.addEventListener('loadedmetadata', function () {
                zsb_tip.classList.add('zsb_hide');
            });

            /* 文件缺失或格式不支持，弹出提示 */
            zsb_video.addEventListener('error', function () {
                zsb_tip.classList.remove('zsb_hide');
                zsb_tip.textContent = '视频还没放进来：把手机录好的文件存到 '
                    + zsb_video.getAttribute('src') + '，刷新页面即可看到。';
            });
        })(zsb_videos[zsb_i]);
    }

})(window, document);
