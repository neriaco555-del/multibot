/* NEBULA — tiny client-side universe */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const LS = {
    bridge: 'nebula.bridge',
    token: 'nebula.token',
    session: 'nebula.session',
    messages: 'nebula.messages',
    source: 'nebula.source',
    theme: 'nebula.theme',
  };

  const CONFIG = window.NEBULA_CONFIG || {};
  const SYSTEM_PROMPT = window.NEBULA_SYSTEM_PROMPT || '';

  const state = {
    bridge: '',
    bridgeReady: false,
    discovering: false,
    token: '',
    sessionId: '',
    source: 'auto',
    mode: 'chat',
    theme: 'light',
    messages: [],
    busy: false,
    abort: null,
    stick: true,
    statusTimer: null,
    qrTimer: null,
    wa: null,
    sheet: '',
    shareItem: null,
  };

  const el = {
    app: $('#app'),
    timeline: $('#timeline'),
    welcome: $('#welcome'),
    suggestions: $('#suggestions'),
    input: $('#input'),
    send: $('#send'),
    composer: $('#composer'),
    plusBtn: $('#plusBtn'),
    composerMenu: $('#composerMenu'),
    modeChip: $('#modeChip'),
    modeChipClose: $('#modeChipClose'),
    newChatTop: $('#newChatTop'),
    themeSeg: $('#themeSeg'),
    status: $('.status'),
    statusDot: $('#statusDot'),
    statusText: $('#statusText'),
    scrim: $('#scrim'),
    settings: $('#settings'),
    gallery: $('#gallery'),
    galleryGrid: $('#galleryGrid'),
    galleryEmpty: $('#galleryEmpty'),
    bridgeDot: $('#bridgeDot'),
    bridgeState: $('#bridgeState'),
    bridgeSearch: $('#bridgeSearch'),
    waDot: $('#waDot'),
    waState: $('#waState'),
    waRefresh: $('#waRefresh'),
    qrBox: $('#qrBox'),
    waQr: $('#waQr'),
    waLogout: $('#waLogout'),
    waReset: $('#waReset'),
    waActions: $('#waActions'),
    waHint: $('#waHint'),
    sourceSeg: $('#sourceSeg'),
    metaModel: $('#metaModel'),
    metaKey: $('#metaKey'),
    clearChat: $('#clearChat'),
    lightbox: $('#lightbox'),
    lbImg: $('#lbImg'),
    lbPrompt: $('#lbPrompt'),
    lbClose: $('#lbClose'),
    lbDownload: $('#lbDownload'),
    lbShare: $('#lbShare'),
    modal: $('#modal'),
    modalTitle: $('#modalTitle'),
    modalText: $('#modalText'),
    modalPhone: $('#modalPhone'),
    modalCancel: $('#modalCancel'),
    modalOk: $('#modalOk'),
    toasts: $('#toasts'),
  };

  /* ── utils ───────────────────────────────────────── */
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s ?? '');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  function normBridge(v) {
    let s = String(v || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
    return s;
  }

  function headers(extra = {}) {
    const h = { 'Content-Type': 'application/json', ...extra };
    if (state.token) h.Authorization = `Bearer ${state.token}`;
    return h;
  }

  function imgSrc(url) {
    const s = String(url || '');
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return `${state.bridge}${s.startsWith('/') ? '' : '/'}${s}`;
  }

  function friendlyError(e) {
    const t = String(e?.message || e || '');
    if (/Unable to resolve host|Failed to fetch|NetworkError|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION/i.test(t)) {
      return 'אין חיבור לאינטרנט כרגע — בדוק את הרשת ונסה שוב.';
    }
    if (/OpenCode HTTP 401|unauthorized/i.test(t)) {
      return 'מפתח OpenCode לא תקף — צריך לבנות מחדש את האפליקציה עם מפתח מעודכן.';
    }
    if (/OpenCode HTTP 429|rate limit/i.test(t)) {
      return 'יותר מדי בקשות — נסה שוב בעוד רגע.';
    }
    if (/OpenCode HTTP/i.test(t)) return 'המודל לא זמין כרגע — נסה שוב.';
    return t || 'משהו השתבש — נסה שוב.';
  }

  function toast(message, kind = '') {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    const icon = kind === 'ok' ? '#i-check' : kind === 'bad' ? '#i-close' : '#i-spark';
    t.innerHTML = `<svg class="ic"><use href="${icon}"/></svg><span></span>`;
    t.lastElementChild.textContent = message;
    el.toasts.appendChild(t);
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 320);
    }, 3200);
  }

  async function api(path, { method = 'GET', body, timeout = 30000, signal } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const relay = () => { try { ctrl.abort(); } catch { /* ignore */ } };
    if (signal) signal.addEventListener('abort', relay, { once: true });
    try {
      const res = await fetch(`${state.bridge}${path}`, {
        method,
        headers: headers(),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      const raw = await res.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw.slice(0, 240) }; }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', relay);
    }
  }

  function persist() {
    try {
      const clean = state.messages.slice(-60).map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text || '',
        images: (m.images || []).map((im) => ({ url: im.url, prompt: im.prompt, source: im.source, provider: im.provider })),
        error: m.error || '',
        at: m.at || Date.now(),
      }));
      localStorage.setItem(LS.messages, JSON.stringify(clean));
    } catch { /* ignore */ }
  }

  function load() {
    try { state.bridge = normBridge(localStorage.getItem(LS.bridge) || CONFIG.bridge || ''); } catch { state.bridge = normBridge(CONFIG.bridge || ''); }
    try { state.token = localStorage.getItem(LS.token) || CONFIG.bridgeToken || ''; } catch { state.token = CONFIG.bridgeToken || ''; }
    try { state.source = localStorage.getItem(LS.source) || 'auto'; } catch { /* ignore */ }
    try { state.theme = localStorage.getItem(LS.theme) || 'light'; } catch { state.theme = 'light'; }
    try {
      state.sessionId = localStorage.getItem(LS.session) || '';
      if (!state.sessionId) {
        state.sessionId = `nebula-${uid()}`;
        localStorage.setItem(LS.session, state.sessionId);
      }
    } catch { state.sessionId = `nebula-${uid()}`; }
    try {
      const raw = JSON.parse(localStorage.getItem(LS.messages) || '[]');
      if (Array.isArray(raw)) state.messages = raw.map((m) => ({ ...m, streaming: false, loadingImage: null }));
    } catch { state.messages = []; }
  }

  /* ── starfield ───────────────────────────────────── */
  function initStars() {
    const canvas = el.stars;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = 1;
    let stars = [];
    let raf = null;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = clamp(Math.round((w * h) / 9000), 40, 190);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.3 + 0.25,
        a: Math.random() * 0.7 + 0.15,
        speed: Math.random() * 0.05 + 0.008,
        phase: Math.random() * Math.PI * 2,
        tint: Math.random() < 0.18 ? '195,181,253' : Math.random() < 0.4 ? '165,243,252' : '255,255,255',
      }));
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = reduce ? 1 : 0.55 + Math.sin(t * 0.0012 + s.phase) * 0.45;
        ctx.beginPath();
        ctx.fillStyle = `rgba(${s.tint},${s.a * tw})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (!reduce) {
          s.y += s.speed;
          if (s.y > h + 2) { s.y = -2; s.x = Math.random() * w; }
        }
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener('resize', () => { resize(); if (reduce) draw(0); });
    if (reduce) draw(0); else raf = requestAnimationFrame(draw);
    window.addEventListener('pagehide', () => { if (raf) cancelAnimationFrame(raf); });
  }

  /* ── rendering ───────────────────────────────────── */
  let rafRender = null;
  function scheduleRender() {
    if (rafRender) return;
    rafRender = requestAnimationFrame(() => { rafRender = null; renderMessages(); });
  }

  function msgList() {
    let list = $('#msgList');
    if (!list) {
      list = document.createElement('div');
      list.id = 'msgList';
      list.className = 'timeline-inner';
      el.timeline.appendChild(list);
    }
    return list;
  }

  function imageCard(im, msg) {
    const card = document.createElement('div');
    card.className = 'img-card';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = im.prompt || 'תמונה שנוצרה';
    img.src = imgSrc(im.url);
    img.addEventListener('load', () => { if (state.stick) scrollBottom(); });
    img.addEventListener('click', () => openLightbox(im));
    card.appendChild(img);

    const actions = document.createElement('div');
    actions.className = 'img-actions';

    const dl = document.createElement('button');
    dl.type = 'button';
    dl.innerHTML = '<svg class="ic"><use href="#i-download"/></svg> הורדה';
    dl.addEventListener('click', () => downloadImage(im));

    const wa = document.createElement('button');
    wa.type = 'button';
    wa.className = 'wa';
    wa.innerHTML = '<svg class="ic"><use href="#i-whatsapp"/></svg> שלח';
    wa.addEventListener('click', () => askPhone({
      title: 'שלח בוואטסאפ',
      text: 'הזן מספר טלפון כולל קידומת מדינה.',
      onOk: async (phone) => {
        await api('/api/share', { method: 'POST', body: { filename: im.url, to: phone, caption: im.prompt || '' }, timeout: 45000 });
        toast('התמונה נשלחה בוואטסאפ', 'ok');
      },
    }));

    const again = document.createElement('button');
    again.type = 'button';
    again.innerHTML = '<svg class="ic"><use href="#i-spark"/></svg> וריאציה';
    again.addEventListener('click', () => {
      setMode('image');
      el.input.value = im.prompt ? `${im.prompt}, variation` : '';
      autoGrow();
      el.input.focus();
    });

    actions.append(dl, wa, again);
    card.appendChild(actions);
    return card;
  }

  function loadingCard(msg) {
    const wrap = document.createElement('div');
    wrap.className = 'img-loading';
    const sk = document.createElement('div');
    sk.className = 'img-shimmer';
    const status = document.createElement('div');
    status.className = 'img-status';
    status.innerHTML = '<span class="spin"></span><span></span>';
    status.lastElementChild.textContent = msg.loadingImage?.status || 'יוצר תמונה…';
    wrap.append(sk, status);
    return wrap;
  }

  function renderMessage(m) {
    const row = document.createElement('div');
    row.className = `msg ${m.role === 'user' ? 'user' : 'ai'}`;
    row.dataset.id = m.id;

    const stack = document.createElement('div');
    stack.className = 'msg-stack';

    if (m.text || m.streaming || m.loadingImage || (m.images && m.images.length) || m.error) {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';

      if (m.text) {
        const body = document.createElement('span');
        body.className = 'body';
        body.textContent = m.text;
        bubble.appendChild(body);
      }
      if (m.streaming) {
        const caret = document.createElement('span');
        caret.className = 'caret';
        bubble.appendChild(caret);
      }
      if (!m.text && m.streaming) {
        const th = document.createElement('div');
        th.className = 'thinking';
        th.innerHTML = '<span class="mini-orb"></span><span class="dots"><i></i><i></i><i></i></span>';
        bubble.appendChild(th);
      }
      if (m.error) {
        const err = document.createElement('div');
        err.className = 'err';
        err.textContent = m.error;
        bubble.appendChild(err);
      }
      if (m.loadingImage) bubble.appendChild(loadingCard(m));
      for (const im of m.images || []) bubble.appendChild(imageCard(im, m));
      stack.appendChild(bubble);
    }

    row.appendChild(stack);
    return row;
  }

  function renderMessages() {
    const list = msgList();
    const has = state.messages.length > 0;
    el.welcome.classList.toggle('hidden', has);
    list.classList.toggle('hidden', !has);
    list.replaceChildren();
    for (const m of state.messages) list.appendChild(renderMessage(m));
    if (has && state.stick) scrollBottom();
  }

  function scrollBottom() {
    el.timeline.scrollTop = el.timeline.scrollHeight;
  }

  function updateHeader() {
    const info = state.wa;
    const model = CONFIG.opencodeModel || 'deepseek-v4.1-flash';
    let label = info?.model || model;
    let hint = '';
    el.statusDot.className = 'dot';

    if (!state.bridgeReady) {
      el.statusDot.classList.add('ok');
      hint = 'צ׳אט מקומי';
    } else if (info?.relay?.connected) {
      el.statusDot.classList.add('ok');
      hint = 'בוט וואטסאפ מחובר';
    } else if (info?.relay?.enabled) {
      el.statusDot.classList.add('warn');
      hint = 'הבוט לא מחובר';
    } else if (info?.whatsapp?.ready) {
      el.statusDot.classList.add('ok');
      hint = 'וואטסאפ מחובר';
    } else {
      el.statusDot.classList.add('warn');
      hint = 'מחובר למחשב';
    }
    el.statusText.textContent = label;
    el.status.title = `${label} · ${hint}`;
  }

  /* ── chat ────────────────────────────────────────── */
  const IMG_MARK = /\[\[IMAGE:\s*([\s\S]*?)\]\]/gi;

  function splitMarkers(raw) {
    const prompts = [];
    let visible = String(raw || '').replace(IMG_MARK, (_, p) => {
      const t = String(p || '').trim();
      if (t) prompts.push(t);
      return '';
    });
    visible = visible.replace(/\[\[IMAGE:[\s\S]*$/i, '').trim();
    return { visible, prompts };
  }

  function history() {
    const out = [];
    for (const m of state.messages) {
      if (!m.text) continue;
      if (m.role === 'user') out.push({ role: 'user', content: m.text });
      else if (m.role === 'assistant') out.push({ role: 'assistant', content: m.text });
    }
    return out.slice(-20);
  }

  function setBusy(v) {
    state.busy = v;
    el.send.classList.toggle('busy', v);
    el.send.setAttribute('aria-label', v ? 'ממתין…' : 'שלח');
    el.input.disabled = false;
  }

  async function send() {
    if (state.busy) return;
    const text = el.input.value.trim();
    if (!text) return;

    el.input.value = '';
    autoGrow();
    el.welcome.classList.add('hidden');
    state.stick = true;

    const user = { id: uid(), role: 'user', text, at: Date.now() };
    state.messages.push(user);
    scheduleRender();
    persist();

    if (state.mode === 'image') await runImage(text);
    else await runChat(text);
  }

  /* ── direct model calls (no PC required for chat) ── */
  function directHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${CONFIG.opencodeKey}`,
      'x-opencode-session': state.sessionId,
      'User-Agent': 'Nebula/1.0',
    };
  }

  function directPayload(messages) {
    return {
      model: CONFIG.opencodeModel || 'deepseek-v4.1-flash',
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      stream: false,
      max_tokens: 2048,
      temperature: 0.7,
      reasoning_effort: 'low',
    };
  }

  async function directChat(messages) {
    if (!CONFIG.opencodeKey) throw new Error('אין מפתח OpenCode מובנה');
    const url = CONFIG.opencodeUrl || 'https://opencode.ai/inference/go/openai/v1/chat/completions';
    const payload = directPayload(messages);
    const headers = directHeaders();
    const plugin = window.Capacitor?.Plugins?.CapacitorHttp;

    if (plugin?.request) {
      const res = await plugin.request({
        url,
        method: 'POST',
        headers,
        data: payload,
        connectTimeout: 60000,
        readTimeout: 180000,
      });
      if (!res || res.status < 200 || res.status >= 300) {
        throw new Error(`OpenCode HTTP ${res?.status || '?'}`);
      }
      const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      const text = data?.choices?.[0]?.message?.content;
      if (!text) throw new Error('המודל לא החזיר תשובה');
      return String(text).trim();
    }

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error(`OpenCode HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('המודל לא החזיר תשובה');
    return String(text).trim();
  }

  async function chatCompletion(messages) {
    let lastError = null;
    if (CONFIG.opencodeKey) {
      try { return await directChat(messages); }
      catch (e) { lastError = e; }
    }
    if (state.bridgeReady) {
      try {
        const r = await api('/api/chat/once', {
          method: 'POST',
          body: { messages, sessionId: state.sessionId, model: CONFIG.opencodeModel },
          timeout: 180000,
        });
        if (r.text) return String(r.text).trim();
      } catch (e) {
        if (!lastError) lastError = e;
      }
    }
    throw lastError || new Error('אין חיבור למודל');
  }

  async function revealText(msg, full) {
    if (!full) return;
    const step = Math.max(3, Math.ceil(full.length / 70));
    for (let i = step; i < full.length; i += step) {
      if (!state.busy) break;
      msg.text = full.slice(0, i);
      scheduleRender();
      await sleep(12);
    }
    msg.text = full;
    scheduleRender();
  }

  async function runChat(text) {
    const msg = { id: uid(), role: 'assistant', text: '', streaming: true, images: [], at: Date.now() };
    state.messages.push(msg);
    state.stick = true;
    scheduleRender();
    persist();
    setBusy(true);

    try {
      const full = await chatCompletion(history());
      let { visible, prompts } = splitMarkers(full);
      const seen = new Set();
      for (const p of prompts) {
        if (seen.has(p)) continue;
        seen.add(p);
        attachImage(msg, p);
      }
      if (!visible && !prompts.length) visible = 'לא התקבלה תשובה — נסה שוב.';
      if (visible) await revealText(msg, visible);
    } catch (e) {
      msg.error = friendlyError(e);
    } finally {
      msg.streaming = false;
      setBusy(false);
      scheduleRender();
      persist();
    }
  }

  async function runImage(prompt) {
    const msg = { id: uid(), role: 'assistant', text: '', images: [], loadingImage: { status: 'יוצר תמונה…' }, at: Date.now() };
    state.messages.push(msg);
    state.stick = true;
    scheduleRender();
    await attachImage(msg, prompt, true);
  }

  const WAIT_LINES = [
    'מערבב אבק כוכבים…',
    'מחדד קומפוזיציה…',
    'מושך צבעים מהערפילית…',
    'מחשב תאורה קוסמית…',
    'עוד רגע, האור מתגבש…',
  ];

  async function attachImage(msg, prompt, direct = false) {
    if (!state.bridgeReady) {
      const ok = await resolveBridge({ silent: true });
      if (!ok) {
        msg.loadingImage = null;
        msg.error = 'כדי ליצור תמונות צריך את שרת NEBULA במחשב, באותה רשת Wi-Fi. הצ׳אט ממשיך לעבוד גם בלי המחשב.';
        scheduleRender();
        persist();
        if (direct) {
          setBusy(false);
          toast('אין חיבור למחשב — תמונות דורשות את שרת NEBULA', 'bad');
        }
        return;
      }
    }
    msg.loadingImage = { status: WAIT_LINES[0] };
    scheduleRender();
    const ctrl = new AbortController();
    state.abort = ctrl;
    if (direct) setBusy(true);

    let i = 0;
    const started = Date.now();
    const ticker = setInterval(() => {
      msg.loadingImage = { status: WAIT_LINES[++i % WAIT_LINES.length] };
      const secs = Math.round((Date.now() - started) / 1000);
      if (secs > 55) msg.loadingImage.status = 'עדיין מחכים לבוט בוואטסאפ… זה יכול לקחת עד 3 דקות';
      else if (secs > 18) msg.loadingImage.status = 'הבקשה נשלחה לבוט התמונות בוואטסאפ…';
      scheduleRender();
    }, 3400);

    try {
      const data = await api('/api/image', {
        method: 'POST',
        body: { prompt, source: state.source },
        timeout: 330000,
        signal: ctrl.signal,
      });
      msg.images = [{
        url: data.url,
        prompt: data.enhancedPrompt || prompt,
        source: data.source,
        provider: data.provider,
      }];
      msg.loadingImage = null;
      if (!msg.text && direct) msg.text = '';
    } catch (e) {
      if (e?.name === 'AbortError') {
        msg.loadingImage = null;
        if (!msg.text) msg.text = '(הופסק)';
      } else {
        msg.loadingImage = null;
        msg.error = friendlyError(e);
      }
    } finally {
      clearInterval(ticker);
      if (direct) {
        setBusy(false);
        state.abort = null;
      }
      scheduleRender();
      persist();
    }
  }

  /* ── settings / status ───────────────────────────── */
  function isNative() {
    return !!(window.Capacitor && (window.Capacitor.isNativePlatform?.() || window.Capacitor.platform));
  }

  async function testBridge(base) {
    const url = normBridge(base);
    if (!url) throw new Error('כתובת חסרה');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`${url}/api/health`, { signal: ctrl.signal, headers: state.token ? { Authorization: `Bearer ${state.token}` } : {} });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.ok) throw new Error('השרת לא ענה כראוי');
      return data;
    } finally { clearTimeout(t); }
  }

  async function discoverBridge() {
    const plugin = window.Capacitor?.Plugins?.NebulaDiscovery;
    if (!plugin?.discover) return '';
    try {
      const r = await plugin.discover({ timeout: 2500, port: CONFIG.discoveryPort || 8898 });
      return r?.url ? normBridge(r.url) : '';
    } catch { return ''; }
  }

  let discoveryPromise = null;
  async function resolveBridge({ silent = true } = {}) {
    if (discoveryPromise) return discoveryPromise;
    discoveryPromise = (async () => {
      const candidates = [];
      if (!isNative() && /^https?:$/.test(location.protocol)) candidates.push(location.origin);
      // USB-connected phone: adb reverse tcp:8899 tcp:8899
      if (isNative()) candidates.push('http://127.0.0.1:8899');
      if (state.bridge) candidates.push(state.bridge);
      if (CONFIG.bridge) candidates.push(normBridge(CONFIG.bridge));
      // Android emulator host
      if (isNative()) candidates.push('http://10.0.2.2:8899');

      for (const url of [...new Set(candidates.filter(Boolean))]) {
        try {
          await testBridge(url);
          state.bridge = url;
          state.bridgeReady = true;
          localStorage.setItem(LS.bridge, url);
          await fetchStatus();
          startStatusPoll();
          if (!silent) toast('מחובר למחשב', 'ok');
          return true;
        } catch { /* next candidate */ }
      }

      if (isNative()) {
        const found = await discoverBridge();
        if (found) {
          try {
            await testBridge(found);
            state.bridge = found;
            state.bridgeReady = true;
            localStorage.setItem(LS.bridge, found);
            await fetchStatus();
            startStatusPoll();
            if (!silent) toast('נמצא המחשב ברשת', 'ok');
            return true;
          } catch { /* discovery candidate failed */ }
        }
      }

      state.bridgeReady = false;
      state.wa = null;
      updateHeader();
      updateSettingsMeta(null);
      updateBridgeUi();
      if (!silent) toast('לא נמצא מחשב ברשת — הצ׳אט ממשיך לעבוד', 'bad');
      return false;
    })().finally(() => { discoveryPromise = null; });
    return discoveryPromise;
  }

  async function fetchStatus() {
    if (!state.bridge) {
      state.bridgeReady = false;
      state.wa = null;
      updateHeader();
      updateSettingsMeta(null);
      updateBridgeUi();
      return null;
    }
    try {
      const info = await api('/api/status', { timeout: 12000 });
      state.wa = info;
      state.bridgeReady = true;
      updateHeader();
      updateSettingsMeta(info);
      updateBridgeUi();
      return info;
    } catch {
      state.wa = null;
      state.bridgeReady = false;
      updateHeader();
      updateSettingsMeta(null);
      updateBridgeUi();
      return null;
    }
  }

  function startStatusPoll() {
    clearInterval(state.statusTimer);
    state.statusTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (state.bridgeReady) fetchStatus();
      else resolveBridge({ silent: true });
    }, 9000);
  }

  function updateBridgeUi() {
    if (!el.bridgeDot) return;
    el.bridgeDot.className = 'dot';
    if (state.bridgeReady) {
      el.bridgeDot.classList.add('ok');
      el.bridgeState.textContent = `מחובר · ${String(state.bridge).replace(/^https?:\/\//, '')}`;
    } else {
      el.bridgeDot.classList.add('warn');
      el.bridgeState.textContent = 'לא נמצא מחשב — צ׳אט מקומי';
    }
  }

  function updateSettingsMeta(info) {
    el.metaModel.textContent = info?.model || CONFIG.opencodeModel || 'deepseek-v4.1-flash';
    const direct = !!CONFIG.opencodeKey;
    el.metaKey.textContent = direct ? 'מובנה באפליקציה' : (info?.opencode ? 'דרך המחשב' : 'חסר');
  }

  function setWaUi(wa) {
    if (!state.bridgeReady) {
      el.waDot.className = 'dot bad';
      el.waState.textContent = 'אין חיבור למחשב';
      el.qrBox.hidden = true;
      return;
    }
    const relay = wa?.relay;
    const dot = el.waDot;
    dot.className = 'dot';

    if (relay?.enabled) {
      el.qrBox.hidden = true;
      el.waActions.hidden = true;
      if (relay.connected) {
        dot.classList.add('ok');
        el.waState.textContent = 'בוט וואטסאפ מחובר';
        el.waHint.textContent = 'הבוט משתמש בחשבון הוואטסאפ הקיים — אין צורך ב-QR.';
      } else {
        dot.classList.add('bad');
        el.waState.textContent = 'הבוט הראשי לא מחובר';
        el.waHint.textContent = 'ודא שהבוט הראשי (index.js) רץ ומחובר לוואטסאפ.';
      }
      return;
    }

    el.waActions.hidden = false;
    el.waHint.textContent = 'בוט התמונות חייב להיות בצ׳אט פרטי עם המספר שמקושר כאן.';
    const st = wa?.whatsapp || {};

    if (st.ready) {
      dot.classList.add('ok');
      el.waState.textContent = 'וואטסאפ מחובר';
      el.qrBox.hidden = true;
      el.waReset.textContent = 'רענן חיבור';
    } else if (st.status === 'qr') {
      dot.classList.add('warn');
      el.waState.textContent = 'ממתין לסריקת QR';
      if (st.qr) {
        el.waQr.src = st.qr;
        el.qrBox.hidden = false;
      }
    } else if (st.status === 'connecting' || st.status === 'starting') {
      dot.classList.add('warn');
      el.waState.textContent = 'מתחבר לוואטסאפ…';
      el.qrBox.hidden = true;
    } else if (st.status === 'logged_out') {
      dot.classList.add('bad');
      el.waState.textContent = 'המכשיר נותק — צור QR חדש';
      el.qrBox.hidden = true;
    } else if (st.status === 'disabled') {
      dot.classList.add('warn');
      el.waState.textContent = 'וואטסאפ כבוי בשרת';
      el.qrBox.hidden = true;
    } else {
      dot.classList.add('bad');
      el.waState.textContent = st.error ? `שגיאה: ${st.error}` : 'לא מחובר';
      el.qrBox.hidden = true;
    }
    if (st.queue > 0) el.waState.textContent += ` · בתור: ${st.queue}`;
  }

  async function refreshWa() {
    if (!state.bridgeReady) {
      el.waState.textContent = 'אין חיבור למחשב';
      return;
    }
    try {
      const q = await api('/api/qr', { timeout: 12000 });
      if (q.status === 'connected') {
        const info = await fetchStatus();
        setWaUi(info);
      } else {
        setWaUi({ whatsapp: q });
      }
    } catch (e) {
      el.waState.textContent = e?.message || 'שגיאה';
    }
  }

  function startQrPoll() {
    clearInterval(state.qrTimer);
    fetchStatus().then(setWaUi);
    state.qrTimer = setInterval(() => {
      if (state.sheet !== 'settings' || document.visibilityState !== 'visible') return;
      if (state.wa?.relay?.enabled) fetchStatus().then(setWaUi);
      else refreshWa();
    }, 4000);
  }

  /* ── sheets & modals ─────────────────────────────── */
  function openSheet(name) {
    state.sheet = name;
    const sheet = name === 'settings' ? el.settings : el.gallery;
    const other = name === 'settings' ? el.gallery : el.settings;
    other.classList.remove('open');
    other.setAttribute('aria-hidden', 'true');
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    el.scrim.hidden = false;
    if (name === 'settings') {
      selectSource(state.source);
      updateSettingsMeta(state.wa);
      updateBridgeUi();
      if (state.bridgeReady) {
        fetchStatus().then(setWaUi);
        startQrPoll();
      } else {
        setWaUi(null);
        resolveBridge({ silent: true }).then((ok) => {
          if (ok) {
            fetchStatus().then(setWaUi);
            startQrPoll();
          }
        });
      }
    } else {
      loadGallery();
    }
  }

  function closeSheets() {
    state.sheet = '';
    el.settings.classList.remove('open');
    el.gallery.classList.remove('open');
    el.settings.setAttribute('aria-hidden', 'true');
    el.gallery.setAttribute('aria-hidden', 'true');
    el.scrim.hidden = true;
    clearInterval(state.qrTimer);
    state.qrTimer = null;
  }

  function openLightbox(item) {
    state.shareItem = item;
    el.lbImg.src = imgSrc(item.url);
    el.lbPrompt.textContent = item.prompt || '';
    el.lightbox.hidden = false;
  }

  function closeLightbox() {
    el.lightbox.hidden = true;
    el.lbImg.src = '';
  }

  async function downloadImage(item) {
    const url = imgSrc(item.url);
    const filename = String(item.url || 'nebula.jpg').split('/').pop().split('?')[0] || 'nebula.jpg';

    // Android: save into Pictures/NEBULA via MediaStore (visible in the gallery).
    const native = window.Capacitor?.Plugins?.NebulaMedia;
    if (native?.saveImage) {
      try {
        await native.saveImage({ url, filename });
        toast('התמונה נשמרה בגלריה', 'ok');
        return;
      } catch (e) {
        console.warn('native save failed:', e);
      }
    }

    // Browser fallback.
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('התמונה הורדה', 'ok');
    } catch (e) {
      toast(`ההורדה נכשלה: ${e?.message || e}`, 'bad');
    }
  }

  function askConfirm({ title, text, okText = 'אישור', onOk }) {
    el.modalTitle.textContent = title;
    el.modalText.textContent = text;
    el.modalPhone.hidden = true;
    el.modalOk.textContent = okText;
    el.modal.hidden = false;
    state.modalAction = onOk;
  }

  function askPhone({ title, text, onOk }) {
    el.modalTitle.textContent = title;
    el.modalText.textContent = text;
    el.modalPhone.hidden = false;
    el.modalPhone.value = '';
    el.modalOk.textContent = 'שלח';
    el.modal.hidden = false;
    state.modalAction = onOk;
    setTimeout(() => el.modalPhone.focus(), 80);
  }

  function closeModal() {
    el.modal.hidden = true;
    state.modalAction = null;
  }

  async function confirmModal() {
    const fn = state.modalAction;
    const phone = el.modalPhone.hidden ? null : el.modalPhone.value.replace(/[^\d+]/g, '');
    if (!el.modalPhone.hidden && (!phone || phone.replace(/\D/g, '').length < 7)) {
      toast('מספר טלפון לא תקין', 'bad');
      return;
    }
    closeModal();
    if (!fn) return;
    try { await fn(phone); }
    catch (e) { toast(e?.message || String(e), 'bad'); }
  }

  function selectSource(src) {
    state.source = src;
    localStorage.setItem(LS.source, src);
    $$('#sourceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.source === src));
  }

  async function loadGallery() {
    el.galleryGrid.replaceChildren();
    el.galleryEmpty.classList.remove('show');
    try {
      const data = await api('/api/gallery', { timeout: 15000 });
      const items = data.items || [];
      if (!items.length) {
        el.galleryEmpty.classList.add('show');
        return;
      }
      for (const item of items) {
        const b = document.createElement('button');
        b.type = 'button';
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = item.prompt || '';
        img.src = imgSrc(item.url);
        b.appendChild(img);
        b.addEventListener('click', () => openLightbox(item));
        el.galleryGrid.appendChild(b);
      }
    } catch (e) {
      el.galleryEmpty.classList.add('show');
      toast(`טעינת הגלריה נכשלה: ${e?.message || e}`, 'bad');
    }
  }

  /* ── input & mode ────────────────────────────────── */
  function autoGrow() {
    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(120, el.input.scrollHeight)}px`;
    updateSendState();
  }

  function setMode(mode) {
    state.mode = mode === 'image' ? 'image' : 'chat';
    el.composer.dataset.mode = state.mode;
    $$('#composerMenu button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    if (el.modeChip) el.modeChip.hidden = state.mode !== 'image';
    if (el.composerMenu) el.composerMenu.hidden = true;
    el.input.placeholder = state.mode === 'image' ? 'תאר/י את התמונה…' : 'כתוב/י הודעה…';
  }

  function updateSendState() {
    if (!el.send) return;
    el.send.classList.toggle('is-empty', !el.input.value.trim());
  }

  /* ── theme ───────────────────────────────────────── */
  function isDarkTheme() {
    return state.theme === 'dark'
      || (state.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function applyTheme() {
    const dark = isDarkTheme();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#212121' : '#ffffff');
    if (el.themeSeg) {
      $$('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === state.theme));
    }
    try { window.Capacitor?.Plugins?.NebulaDiscovery?.setTheme?.({ dark }); } catch { /* ignore */ }
  }

  function setTheme(pref) {
    state.theme = ['light', 'dark', 'system'].includes(pref) ? pref : 'light';
    try { localStorage.setItem(LS.theme, state.theme); } catch { /* ignore */ }
    applyTheme();
  }

  /* ── boot ────────────────────────────────────────── */
  function enterApp() {
    el.app.classList.remove('hidden');
    renderMessages();
    setMode(state.mode);
    updateHeader();
    updateBridgeUi();
    updateSettingsMeta(state.wa);
    startStatusPoll();
    resolveBridge({ silent: true });
  }

  async function applyInsets() {
    const plugin = window.Capacitor?.Plugins?.NebulaDiscovery;
    if (!plugin?.insets) return;
    try {
      const r = await plugin.insets();
      if (r?.top > 0) document.documentElement.style.setProperty('--safe-top', `${r.top}px`);
      if (r?.bottom > 0) document.documentElement.style.setProperty('--safe-bottom', `${r.bottom}px`);
    } catch { /* ignore */ }
  }

  async function boot() {
    load();
    applyTheme();
    selectSource(state.source);
    setMode('chat');
    updateSendState();
    document.body.classList.toggle('native', isNative());
    enterApp();
    applyInsets();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', () => { if (state.theme === 'system') applyTheme(); });
  }

  /* ── events ──────────────────────────────────────── */
  el.bridgeSearch.addEventListener('click', async () => {
    el.bridgeState.textContent = 'מחפש…';
    await resolveBridge({ silent: false });
  });

  el.send.addEventListener('click', send);
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });
  el.input.addEventListener('input', autoGrow);

  $$('#composerMenu button').forEach((b) => b.addEventListener('click', () => {
    setMode(b.dataset.mode);
    el.input.focus();
  }));
  el.plusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    el.composerMenu.hidden = !el.composerMenu.hidden;
  });
  el.modeChipClose.addEventListener('click', () => setMode('chat'));
  document.addEventListener('click', (e) => {
    if (el.composerMenu.hidden) return;
    if (e.target.closest('#composerMenu') || e.target.closest('#plusBtn')) return;
    el.composerMenu.hidden = true;
  });
  if (el.themeSeg) {
    el.themeSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-theme]');
      if (b) setTheme(b.dataset.theme);
    });
  }

  el.suggestions.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-fill]');
    if (!b) return;
    setMode(b.dataset.mode || 'chat');
    el.input.value = b.dataset.fill || '';
    autoGrow();
    el.input.focus();
  });

  el.timeline.addEventListener('scroll', () => {
    state.stick = el.timeline.scrollHeight - el.timeline.scrollTop - el.timeline.clientHeight < 90;
  });

  el.newChatTop.addEventListener('click', () => {
    askConfirm({
      title: 'שיחה חדשה',
      text: 'לנקות את השיחה המקומית? הגלריה נשארת בשרת.',
      okText: 'נקה',
      onOk: () => {
        state.messages = [];
        state.sessionId = `nebula-${uid()}`;
        localStorage.setItem(LS.session, state.sessionId);
        persist();
        renderMessages();
        toast('שיחה חדשה מוכנה', 'ok');
      },
    });
  });

  $('#openGallery').addEventListener('click', () => openSheet('gallery'));
  $('#openSettings').addEventListener('click', () => openSheet('settings'));
  el.scrim.addEventListener('click', closeSheets);
  $$('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));

  el.waRefresh.addEventListener('click', refreshWa);
  el.waLogout.addEventListener('click', () => {
    askConfirm({
      title: 'ניתוק וואטסאפ',
      text: 'לנתק את המכשיר המקושר? יהיה צורך לסרוק QR חדש.',
      okText: 'נתק',
      onOk: async () => {
        await api('/api/whatsapp/logout', { method: 'POST', timeout: 20000 });
        toast('המכשיר נותק', 'ok');
        refreshWa();
      },
    });
  });
  el.waReset.addEventListener('click', () => {
    askConfirm({
      title: 'חיבור מחדש',
      text: 'ליצור סשן חדש ולהציג QR? החיבור הנוכחי ינותק.',
      okText: 'המשך',
      onOk: async () => {
        await api('/api/whatsapp/restart', { method: 'POST', timeout: 25000 });
        toast('מייצר QR חדש…', 'ok');
        setTimeout(refreshWa, 1800);
      },
    });
  });

  el.sourceSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-source]');
    if (b) selectSource(b.dataset.source);
  });

  el.clearChat.addEventListener('click', () => {
    askConfirm({
      title: 'ניקוי שיחה',
      text: 'למחוק את היסטוריית השיחה מהמכשיר?',
      okText: 'מחק',
      onOk: () => {
        state.messages = [];
        persist();
        renderMessages();
        closeSheets();
        toast('השיחה נוקתה', 'ok');
      },
    });
  });

  el.lbClose.addEventListener('click', closeLightbox);
  el.lightbox.addEventListener('click', (e) => { if (e.target === el.lightbox) closeLightbox(); });
  el.lbDownload.addEventListener('click', () => state.shareItem && downloadImage(state.shareItem));
  el.lbShare.addEventListener('click', () => {
    const item = state.shareItem;
    if (!item) return;
    askPhone({
      title: 'שלח בוואטסאפ',
      text: 'הזן מספר טלפון כולל קידומת מדינה.',
      onOk: async (phone) => {
        await api('/api/share', { method: 'POST', body: { filename: item.url, to: phone, caption: item.prompt || '' }, timeout: 45000 });
        toast('התמונה נשלחה בוואטסאפ', 'ok');
        closeLightbox();
      },
    });
  });

  el.modalCancel.addEventListener('click', closeModal);
  el.modalOk.addEventListener('click', confirmModal);
  el.modal.addEventListener('click', (e) => { if (e.target === el.modal) closeModal(); });
  el.modalPhone.addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!el.modal.hidden) closeModal();
      else if (!el.lightbox.hidden) closeLightbox();
      else if (state.sheet) closeSheets();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (!el.app.classList.contains('hidden')) fetchStatus();
    }
  });

  boot();
})();
