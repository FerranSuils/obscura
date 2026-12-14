(function () {
  'use strict';

  var VIEW_W = 1280;
  var VIEW_H = 800;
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

  function loadVersion() {
    fetch('/json/version').then(function (r) { return r.json(); }).then(function (v) {
      $('stat-browser').textContent = v.Browser || '-';
      $('stat-protocol').textContent = 'CDP ' + (v['Protocol-Version'] || '-');
      $('stat-endpoint').textContent = location.host;
      $('stat-endpoint').title = v.webSocketDebuggerUrl || '';
    }).catch(function () {});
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
        send('Emulation.setDeviceMetricsOverride', { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1, mobile: false })
      ]);
    }).then(function () {
      return send('Page.startScreencast', { format: 'jpeg', quality: 75, maxWidth: VIEW_W, maxHeight: VIEW_H, everyNthFrame: 1 })
        .then(function () { return null; }, function (e) { return e.message; });
    }).then(function (screencastError) {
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
    var special = KEYS[event.key];
    event.preventDefault();
    if (special) {
      var down = { type: 'keyDown', key: event.key, code: special.code, windowsVirtualKeyCode: special.windowsVirtualKeyCode };
      if (special.text) down.text = special.text;
      send('Input.dispatchKeyEvent', down).then(function () {
        return send('Input.dispatchKeyEvent', { type: 'keyUp', key: event.key, code: special.code, windowsVirtualKeyCode: special.windowsVirtualKeyCode });
      }).catch(function () {});
    } else if (event.key.length === 1) {
      send('Input.insertText', { text: event.key }).catch(function () {});
    }
  });

  loadVersion();
  connect();
})();
