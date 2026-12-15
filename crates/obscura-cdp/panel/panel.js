(function () {
  'use strict';

  var MODES = {
    desktop: { width: 1280, height: 800, mobile: false },
    mobile: { width: 390, height: 844, mobile: true }
  };
  // In mobile mode the page takes the shape of the box on screen: full width,
  // about two thirds of the phone's height, so it can still be scrolled past.
  function mobileHeight() {
    var box = $('viewport').parentNode.clientWidth || 390;
    var tall = Math.max(320, Math.round(window.innerHeight * 0.68));
    return Math.min(900, Math.max(480, Math.round(390 * tall / box)));
  }
  // Phones start with a phone-sized page; the Desktop/Mobile button switches.
  var mode = window.matchMedia('(max-width: 760px)').matches ? 'mobile' : 'desktop';
  var VIEW_W = MODES[mode].width;
  var VIEW_H = MODES[mode].height;
  var $ = function (id) { return document.getElementById(id); };

  var ws = null;
  var nextId = 1;
  var pending = new Map();
  var sessionId = null;
  var targetId = null;
  var frames = 0;

  function setStatus(text) { $('status').textContent = text; }

  function setConnection(state, label) {
    $('conn-dot').className = 'dot ' + state;
    $('conn-label').textContent = label;
  }

  function send(method, params, withSession) {
    return new Promise(function (resolve, reject) {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Not connected'));
        return;
      }
      var id = nextId++;
      var message = { id: id, method: method, params: params || {} };
      if (withSession !== false && sessionId) message.sessionId = sessionId;
      pending.set(id, { resolve: resolve, reject: reject });
      ws.send(JSON.stringify(message));
    });
  }

  function onMessage(event) {
    var msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      var p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || 'CDP error'));
      else p.resolve(msg.result || {});
      return;
    }
    if (msg.method === 'Page.screencastFrame') {
      $('frame').src = 'data:image/jpeg;base64,' + msg.params.data;
      $('placeholder').classList.add('hidden');
      frames++;
      $('stat-frames').textContent = String(frames);
      send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(function () {});
    } else if (msg.method === 'Target.targetInfoChanged' && msg.params.targetInfo.targetId === targetId) {
      var info = msg.params.targetInfo;
      $('page-title').textContent = info.title || info.url;
      if (document.activeElement !== $('url') && info.url && info.url !== 'about:blank') $('url').value = info.url;
    } else if (msg.method === 'Page.loadEventFired') {
      setStatus('Loaded');
    }
  }

  // Resolves true when the server accepts this browser (no token, or a valid
  // panel cookie). On 401 the login form asks for the token.
  function loadVersion() {
    return fetch('/json/version', { credentials: 'same-origin' }).then(function (r) {
      if (r.status === 401) return null;
      return r.json();
    }).then(function (v) {
      if (!v) {
        $('login-form').classList.remove('hidden');
        setConnection('err', 'Token required');
        setStatus('Enter the control token to connect.');
        return false;
      }
      $('stat-browser').textContent = v.Browser || '-';
      $('stat-protocol').textContent = 'CDP ' + (v['Protocol-Version'] || '-');
      $('stat-endpoint').textContent = location.host;
      $('stat-endpoint').title = v.webSocketDebuggerUrl || '';
      return true;
    }).catch(function () { return true; });
  }

  function applyMode() {
    var m = MODES[mode];
    VIEW_W = m.width;
    VIEW_H = m.mobile ? mobileHeight() : m.height;
    var view = $('viewport');
    view.style.setProperty('--view-ratio', VIEW_W + ' / ' + VIEW_H);
    view.classList.toggle('mobile', m.mobile);
    $('mode').textContent = m.mobile ? 'Desktop' : 'Mobile';
    if (!sessionId) return Promise.resolve();
    return send('Emulation.setDeviceMetricsOverride', { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1, mobile: m.mobile })
      .then(function () { return send('Page.stopScreencast').catch(function () {}); })
      .then(startScreencast);
  }

  function startScreencast() {
    return send('Page.startScreencast', { format: 'jpeg', quality: 75, maxWidth: VIEW_W, maxHeight: VIEW_H, everyNthFrame: 1 })
      .then(function () { return null; }, function (e) { return e.message; });
  }

  function openPage() {
    frames = 0;
    $('stat-frames').textContent = '0';
    return send('Target.createTarget', { url: 'about:blank' }, false).then(function (r) {
      targetId = r.targetId;
      return send('Target.attachToTarget', { targetId: targetId, flatten: true }, false);
    }).then(function (r) {
      sessionId = r.sessionId;
      return Promise.all([
        send('Page.enable'),
        send('Emulation.setDeviceMetricsOverride', { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1, mobile: MODES[mode].mobile })
      ]);
    }).then(startScreencast).then(function (screencastError) {
      // Keep the screencast failure visible (no-render builds) instead of
      // overwriting it with a plain "Ready".
      setStatus(screencastError ? 'Ready, no live view: ' + screencastError : 'Ready');
    });
  }

  function connect() {
    var scheme = location.protocol === 'https:' ? 'wss://' : 'ws://';
    ws = new WebSocket(scheme + location.host + '/devtools/browser');
    ws.onopen = function () {
      setConnection('ok', 'Connected');
      send('Target.setDiscoverTargets', { discover: true }, false).catch(function () {});
      openPage().catch(function (e) { setStatus(e.message); });
    };
    ws.onmessage = onMessage;
    ws.onclose = function () {
      setConnection('err', 'Disconnected');
      setStatus('Connection closed. Reload the panel to reconnect.');
      pending.forEach(function (p) { p.reject(new Error('Connection closed')); });
      pending.clear();
    };
  }

  function normalizeUrl(value) {
    var v = value.trim();
    if (!v) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
    return v;
  }

  function navigate(url) {
    setStatus('Loading ' + url);
    return send('Page.navigate', { url: url }).then(function (r) {
      if (r.errorText) setStatus(r.errorText);
    }).catch(function (e) { setStatus(e.message); });
  }

  function evaluate(expression) {
    return send('Runtime.evaluate', { expression: expression }).catch(function (e) { setStatus(e.message); });
  }

  function download(base64, type, name) {
    var bytes = atob(base64);
    var buf = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([buf], { type: type }));
    link.download = name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  }

  function pagePoint(event) {
    var rect = $('viewport').getBoundingClientRect();
    return {
      x: Math.round((event.clientX - rect.left) * VIEW_W / rect.width),
      y: Math.round((event.clientY - rect.top) * VIEW_H / rect.height)
    };
  }

  function key(name) {
    var special = KEYS[name];
    var down = { type: 'keyDown', key: name, code: special.code, windowsVirtualKeyCode: special.windowsVirtualKeyCode };
    if (special.text) down.text = special.text;
    return send('Input.dispatchKeyEvent', down).then(function () {
      return send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: special.code, windowsVirtualKeyCode: special.windowsVirtualKeyCode });
    }).catch(function () {});
  }

  function mouse(type, event, extra) {
    var p = pagePoint(event);
    var params = { type: type, x: p.x, y: p.y, button: 'left', clickCount: 1 };
    if (extra) Object.keys(extra).forEach(function (k) { params[k] = extra[k]; });
    return send('Input.dispatchMouseEvent', params).catch(function () {});
  }

  var KEYS = {
    Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
    Backspace: { code: 'Backspace', windowsVirtualKeyCode: 8 },
    Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
    Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
    ArrowLeft: { code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
    ArrowUp: { code: 'ArrowUp', windowsVirtualKeyCode: 38 },
    ArrowRight: { code: 'ArrowRight', windowsVirtualKeyCode: 39 },
    ArrowDown: { code: 'ArrowDown', windowsVirtualKeyCode: 40 },
    Delete: { code: 'Delete', windowsVirtualKeyCode: 46 }
  };

  $('nav-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var url = normalizeUrl($('url').value);
    if (url) navigate(url);
  });
  $('back').addEventListener('click', function () { evaluate('history.back()'); });
  $('forward').addEventListener('click', function () { evaluate('history.forward()'); });
  $('reload').addEventListener('click', function () {
    send('Page.reload').catch(function (e) { setStatus(e.message); });
  });
  $('new-page').addEventListener('click', function () {
    var old = targetId;
    sessionId = null;
    $('frame').removeAttribute('src');
    $('placeholder').classList.remove('hidden');
    var close = old ? send('Target.closeTarget', { targetId: old }, false).catch(function () {}) : Promise.resolve();
    close.then(openPage).catch(function (e) { setStatus(e.message); });
  });
  $('shot').addEventListener('click', function () {
    setStatus('Capturing screenshot');
    send('Page.captureScreenshot', { format: 'png' }).then(function (r) {
      download(r.data, 'image/png', 'obscura-screenshot.png');
      setStatus('Screenshot saved');
    }).catch(function (e) { setStatus(e.message); });
  });
  $('pdf').addEventListener('click', function () {
    setStatus('Printing PDF');
    send('Page.printToPDF', { printBackground: true }).then(function (r) {
      download(r.data, 'application/pdf', 'obscura-page.pdf');
      setStatus('PDF saved');
    }).catch(function (e) { setStatus(e.message); });
  });

  var view = $('viewport');
  view.addEventListener('mousedown', function (event) {
    // Map the point before focusing: a scrolling focus() moves the box.
    mouse('mousePressed', event);
    view.focus({ preventScroll: true });
  });
  view.addEventListener('mouseup', function (event) { mouse('mouseReleased', event); });
  view.addEventListener('wheel', function (event) {
    event.preventDefault();
    mouse('mouseWheel', event, { deltaX: event.deltaX, deltaY: event.deltaY, button: 'none', clickCount: 0 });
  }, { passive: false });
  view.addEventListener('keydown', function (event) {
    if (event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (KEYS[event.key]) {
      key(event.key);
    } else if (event.key.length === 1) {
      send('Input.insertText', { text: event.key }).catch(function () {});
    }
  });

  // Touch: a tap is a click, a drag scrolls the page. preventDefault stops the
  // browser from also sending emulated mouse events for the same tap.
  var touch = null;
  view.addEventListener('touchstart', function (event) {
    if (event.touches.length !== 1) { touch = null; return; }
    var t = event.touches[0];
    touch = { x: t.clientX, y: t.clientY, lastX: t.clientX, lastY: t.clientY, moved: false };
    event.preventDefault();
  }, { passive: false });
  view.addEventListener('touchmove', function (event) {
    if (!touch || event.touches.length !== 1) return;
    var t = event.touches[0];
    event.preventDefault();
    if (!touch.moved && Math.abs(t.clientX - touch.x) + Math.abs(t.clientY - touch.y) < 10) return;
    touch.moved = true;
    var rect = view.getBoundingClientRect();
    var dx = (touch.lastX - t.clientX) * VIEW_W / rect.width;
    var dy = (touch.lastY - t.clientY) * VIEW_H / rect.height;
    touch.lastX = t.clientX;
    touch.lastY = t.clientY;
    mouse('mouseWheel', t, { deltaX: Math.round(dx), deltaY: Math.round(dy), button: 'none', clickCount: 0 });
  }, { passive: false });
  view.addEventListener('touchend', function (event) {
    event.preventDefault();
    var start = touch;
    touch = null;
    if (!start || start.moved) return;
    var point = { clientX: start.x, clientY: start.y };
    mouse('mousePressed', point).then(function () { return mouse('mouseReleased', point); });
  }, { passive: false });
  view.addEventListener('touchcancel', function () { touch = null; });

  // Phones send keydown "Unidentified" for most keys and a div never opens
  // the on-screen keyboard, so text goes through a real input instead.
  $('type-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var input = $('type-text');
    if (!input.value) { key('Enter'); return; }
    send('Input.insertText', { text: input.value }).then(function () {
      input.value = '';
    }).catch(function (e) { setStatus(e.message); });
  });
  $('key-enter').addEventListener('click', function () { key('Enter'); });
  $('key-backspace').addEventListener('click', function () { key('Backspace'); });
  $('mode').addEventListener('click', function () {
    mode = mode === 'mobile' ? 'desktop' : 'mobile';
    applyMode().catch(function (e) { setStatus(e.message); });
  });

  $('login-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var token = $('login-token').value.trim();
    if (token) location.href = '/panel?token=' + encodeURIComponent(token);
  });

  applyMode();
  loadVersion().then(function (ok) { if (ok) connect(); });
})();
