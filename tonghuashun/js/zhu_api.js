/**
 * 姓名：朱思冰 | 学号：24001010915 | 时间：2026-11-26
 * zhu_api.js —— 全站接口请求层
 *
 * 所有页面都不再直接读 data/*.json，统一走后端接口：
 *   - 自动拼接 /api 前缀
 *   - 自动带上 Authorization: Bearer <token>
 *   - 统一处理 { code, msg, data }，code 非 0 时抛出带 msg 的异常
 *   - 401 统一拦截：清除登录态并跳转登录页
 */
(function () {
  'use strict';

  var ZHU_API_BASE = '/api';
  var ZHU_TOKEN_KEY = 'zhuToken';
  var ZHU_USER_KEY = 'zhuUser';

  /* ---------------- token 与登录态 ---------------- */

  function zhuGetToken() {
    return localStorage.getItem(ZHU_TOKEN_KEY) || '';
  }

  function zhuSaveLogin(data) {
    localStorage.setItem(ZHU_TOKEN_KEY, data.token);
    localStorage.setItem(ZHU_USER_KEY, JSON.stringify(data.user));
  }

  function zhuGetUser() {
    try {
      return JSON.parse(localStorage.getItem(ZHU_USER_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function zhuClearLogin() {
    localStorage.removeItem(ZHU_TOKEN_KEY);
    localStorage.removeItem(ZHU_USER_KEY);
  }

  /* 是否已登录；页面加载时用它决定是否拦截 */
  function zhuIsLogin() {
    return !!zhuGetToken();
  }

  /* 是否为管理员 */
  function zhuIsAdmin() {
    var u = zhuGetUser();
    return !!(u && u.role === 'admin');
  }

  /*
   * 后台页面守卫：未登录或非管理员，直接跳登录页并带回来地址
   * 用法：if (!zhuPageGuard()) return;
   */
  function zhuPageGuard() {
    if (zhuIsAdmin()) return true;
    var zhuBack = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    location.replace('login.html?redirect=' + zhuBack);
    return false;
  }

  /* ---------------- 通用请求 ---------------- */

  /**
   * @param {string} zhuPath  形如 '/stocks' 或 '/admin/news?page=1'
   * @param {object} zhuOpt   { method, body, headers }
   * @returns {Promise<any>}  resolve 时直接给 data
   */
  function zhuFetch(zhuPath, zhuOpt) {
    var zhuOptions = zhuOpt || {};
    var zhuHeaders = Object.assign({ 'Accept': 'application/json' }, zhuOptions.headers || {});
    var zhuToken = zhuGetToken();
    if (zhuToken) zhuHeaders['Authorization'] = 'Bearer ' + zhuToken;

    var zhuInit = { method: zhuOptions.method || 'GET', headers: zhuHeaders };
    if (zhuOptions.body !== undefined) {
      zhuHeaders['Content-Type'] = 'application/json';
      zhuInit.body = JSON.stringify(zhuOptions.body);
    }

    return fetch(ZHU_API_BASE + zhuPath, zhuInit).then(function (res) {
      /* 401：token 失效，清登录态并跳登录页（后台页面才跳，前台只清不清跳） */
      if (res.status === 401) {
        zhuClearLogin();
        var zhuOnAdmin = location.pathname.indexOf('admin') > -1;
        if (zhuOnAdmin) {
          location.replace('login.html?redirect=admin.html');
          return Promise.reject(new Error('登录已过期，请重新登录'));
        }
        return Promise.reject(new Error('请先登录'));
      }
      return res.json();
    }).then(function (zhuJson) {
      if (zhuJson.code !== 0) {
        var zhuErr = new Error(zhuJson.msg || '请求失败');
        zhuErr.zhuCode = zhuJson.code;
        throw zhuErr;
      }
      return zhuJson.data;
    });
  }

  /* ---------------- 前台接口封装 ---------------- */

  var zhuApi = {
    /* 登录态 */
    token: zhuGetToken,
    user: zhuGetUser,
    isLogin: zhuIsLogin,
    isAdmin: zhuIsAdmin,
    saveLogin: zhuSaveLogin,
    clearLogin: zhuClearLogin,
    guard: zhuPageGuard,
    request: zhuFetch,

    /* 用户 */
    login: function (account, password) {
      return zhuFetch('/user/login', { method: 'POST', body: { account: account, password: password } });
    },
    register: function (payload) {
      return zhuFetch('/user/register', { method: 'POST', body: payload });
    },
    me: function () {
      return zhuFetch('/user/me');
    },

    /* 股票 */
    stocks: function (q) {
      return zhuFetch('/stocks?' + zhuQs(q));
    },
    stockDetail: function (code) {
      return zhuFetch('/stocks/' + encodeURIComponent(code));
    },
    stockRank: function (type, limit) {
      return zhuFetch('/stocks/rank/' + type + '?limit=' + (limit || 10));
    },

    /* 资讯 */
    news: function (q) {
      return zhuFetch('/news?' + zhuQs(q));
    },
    newsDetail: function (id) {
      return zhuFetch('/news/' + id);
    },
    newsHot: function (limit) {
      return zhuFetch('/news/hot?limit=' + (limit || 5));
    },

    /* 板块与大盘 */
    sectors: function () {
      return zhuFetch('/sectors');
    },
    indices: function () {
      return zhuFetch('/indices');
    },

    /* 搜索 */
    search: function (kw, type) {
      return zhuFetch('/search?' + zhuQs({ kw: kw, type: type || 'all' }));
    },

    /* 自选 */
    watchList: function () {
      return zhuFetch('/watch');
    },
    watchAdd: function (code) {
      return zhuFetch('/watch', { method: 'POST', body: { code: code } });
    },
    watchRemove: function (code) {
      return zhuFetch('/watch/' + code, { method: 'DELETE' });
    }
  };

  /* 查询对象转字符串，自动跳过空值 */
  function zhuQs(o) {
    var zhuParams = o || {};
    return Object.keys(zhuParams).filter(function (k) {
      var v = zhuParams[k];
      return v !== undefined && v !== null && v !== '';
    }).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(zhuParams[k]);
    }).join('&');
  }

  window.zhuApi = zhuApi;
  window.zhuQs = zhuQs;
})();
