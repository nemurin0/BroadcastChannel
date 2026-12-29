(() => {
  'use strict';
  if (window.__kawaiiUiLoaded) return;
  window.__kawaiiUiLoaded = true;

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let pageIndexPromise = null;
    function getPageIndex() {
    if (!pageIndexPromise) {
      pageIndexPromise = fetch('/api/page-index.json')
        .then(res => (res.ok ? res.json() : null))
        .then(data => (data && Array.isArray(data.cursors) ? data : fetch('/page-index.json').then(r => (r.ok ? r.json() : null))))
        .catch(() => fetch('/page-index.json').then(r => (r.ok ? r.json() : null)).catch(() => null));
    }
    return pageIndexPromise;
  }

  const svg = (d, size = 17, sw = 2.7) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const ICONS = {
    search: svg('<circle cx="10.5" cy="10.5" r="6.8"/><path d="m20 20-4.5-4.5"/>', 17, 2.7),
    enter: svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', 15, 2.8),
    refresh: svg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>', 17, 2.7),
    prev: svg('<polyline points="15 18 9 12 15 6"/>', 18, 2.8),
    next: svg('<polyline points="9 18 15 12 9 6"/>', 18, 2.8),
    rss: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6.18" cy="17.82" r="2.18"/><path d="M4 4.44v2.83c7.03 0 12.73 5.7 12.73 12.73h2.83c0-8.59-6.97-15.56-15.56-15.56zm0 5.66v2.83c3.9 0 7.07 3.17 7.07 7.07h2.83c0-5.47-4.43-9.9-9.9-9.9z"/></svg>',
    bird: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>',
    github: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
    moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    sun: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56"/></svg>'
  };

  function enhanceUI() {
    // 1. 替换所有搜索表单图标，并标记手机端常驻显示的主搜索栏
    const forms = Array.from(document.querySelectorAll('header form'));
    forms.forEach(form => {
      const btn = form.querySelector('button[type="submit"], button');
      if (btn) btn.innerHTML = ICONS.enter;
      const searchSvg = form.querySelector('svg:not(button svg)');
      if (searchSvg) searchSvg.outerHTML = ICONS.search;
    });

    if (forms.length > 0) {
      const primaryForm = forms[forms.length - 1];
      primaryForm.classList.add('kawaii-mobile-primary-search');

      let cur = primaryForm.parentElement;
      while (cur && cur.tagName !== 'HEADER') {
        if (cur.querySelector('nav')) {
          cur.classList.add('kawaii-mobile-search-row');
        } else {
          cur.classList.add('kawaii-mobile-search-wrap');
        }
        cur = cur.parentElement;
      }

      forms.slice(0, -1).forEach(f => {
        f.classList.add('kawaii-mobile-hidden-search');
        const details = f.closest('details');
        if (details) details.classList.add('kawaii-mobile-hidden-search');
      });

      if (forms.length === 1) {
        const details = primaryForm.closest('details');
        if (details) {
          details.setAttribute('open', '');
          const summary = details.querySelector('summary');
          if (summary) summary.classList.add('kawaii-mobile-search-toggle');
        }
      }
    }

    // 2. 在 My Channel 右侧添加刷新按钮
    const nav = document.querySelector('header nav');
    if (nav && !document.getElementById('kawaii-refresh-btn')) {
      const refreshBtn = document.createElement('button');
      refreshBtn.id = 'kawaii-refresh-btn';
      refreshBtn.type = 'button';
      refreshBtn.setAttribute('data-tip', '回到首页并刷新');
      refreshBtn.setAttribute('aria-label', '回到首页并刷新');
      refreshBtn.innerHTML = ICONS.refresh;
      refreshBtn.addEventListener('click', () => {
        refreshBtn.classList.add('is-spinning');
        const url = new URL('/', window.location.origin);
        url.searchParams.set('refresh', String(Date.now()));
        window.location.href = url.toString();
      });

      const links = Array.from(nav.querySelectorAll('a'));
      const myChannelLink = links.find(a =>
        /my\s*channel/i.test((a.textContent || '').trim())
      );

      if (myChannelLink) {
        const parent = myChannelLink.parentElement;
        if (parent && parent.tagName === 'LI') {
          const li = document.createElement('li');
          li.appendChild(refreshBtn);
          parent.insertAdjacentElement('afterend', li);
        } else {
          myChannelLink.insertAdjacentElement('afterend', refreshBtn);
        }
      } else {
        nav.appendChild(refreshBtn);
      }
    }

    // 3. 标记手机端多余的折叠搜索触发按钮以便在移动端隐藏（排除主题切换按钮）
    document.querySelectorAll('header button:not(form button):not(#kawaii-refresh-btn):not(#kawaii-theme-btn), header label:not(form label), header summary').forEach(el => {
      const meta = [
        el.id,
        typeof el.className === 'string' ? el.className : '',
        el.getAttribute('aria-label') || '',
        el.getAttribute('data-tip') || '',
        el.getAttribute('title') || '',
        el.getAttribute('aria-controls') || '',
        el.getAttribute('for') || ''
      ].join(' ').toLowerCase();
      const hasSearchWord = /search|搜索/.test(meta);
      const inSearchDetails = Boolean(el.closest('details') && el.closest('details').querySelector('form'));
      const isHeaderSearchBtn = el.tagName === 'BUTTON' && Boolean(el.querySelector('svg')) && !el.closest('nav');
      if (hasSearchWord || inSearchDetails || isHeaderSearchBtn) {
        el.classList.add('kawaii-mobile-search-toggle');
      }
    });

    // 4. 翻页箭头
    document.querySelectorAll('main nav a, main nav button, .pagination a, .pagination button, a[rel="prev"], a[rel="next"]').forEach(el => {
      const txt = (el.textContent || '').trim();
      const label = (el.getAttribute('aria-label') || '').toLowerCase();
      const rel = (el.getAttribute('rel') || '').toLowerCase();
      if (rel === 'prev' || label.includes('prev') || label.includes('上一') || /^(prev|previous|<|←|上一页)$/i.test(txt)) {
        el.innerHTML = ICONS.prev;
      } else if (rel === 'next' || label.includes('next') || label.includes('下一') || /^(next|>|→|下一页)$/i.test(txt)) {
        el.innerHTML = ICONS.next;
      }
    });

    // 5. 接管页头原生 title 属性为提示气泡
    document.querySelectorAll('header [title]').forEach(el => {
      const t = el.getAttribute('title');
      if (t) {
        el.setAttribute('data-tip', t);
        el.removeAttribute('title');
      }
    });

    // 6. 右上角社交图标全部替换为实心版，同时记录第一个社交图标作为定位锚点
    let firstSocialAnchor = null;
    document.querySelectorAll('header a, header button').forEach(el => {
      const href = (el.getAttribute('href') || '').toLowerCase();
      const tip = (el.getAttribute('data-tip') || el.getAttribute('aria-label') || '').toLowerCase();
      const oldSvg = el.querySelector('svg');
      if (!oldSvg) return;

      if (href.includes('x.com') || href.includes('twitter.com') || /\b(x|twitter)\b/.test(tip)) {
        oldSvg.outerHTML = ICONS.bird;
        if (!firstSocialAnchor) firstSocialAnchor = el;
      } else if (href.includes('github.com') || tip.includes('github')) {
        oldSvg.outerHTML = ICONS.github;
        if (!firstSocialAnchor) firstSocialAnchor = el;
      } else if (/(\/rss|\/feed|\/atom|\.xml|\.json)/i.test(href) || /(rss|feed|订阅)/i.test(tip)) {
        oldSvg.outerHTML = ICONS.rss;
        if (!firstSocialAnchor) firstSocialAnchor = el;
      }
    });

    // 7. 初始化并插入深浅色模式切换按钮（放在右上角 RSS 左侧，未命中则兜底放刷新按钮旁）
    const root = document.documentElement;
    let savedTheme = null;
    try { savedTheme = localStorage.getItem('kawaii-theme'); } catch (_) {}
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme = savedTheme || root.getAttribute('data-theme') || (prefersDark ? 'dark' : 'light');
    root.setAttribute('data-theme', initialTheme);

    if (!document.getElementById('kawaii-theme-btn')) {
      const themeBtn = document.createElement('button');
      themeBtn.id = 'kawaii-theme-btn';
      themeBtn.type = 'button';

      const syncThemeBtn = mode => {
        const isDark = mode === 'dark';
        themeBtn.innerHTML = isDark ? ICONS.sun : ICONS.moon;
        const label = isDark ? '切换浅色模式' : '切换深色模式';
        themeBtn.setAttribute('data-tip', label);
        themeBtn.setAttribute('aria-label', label);
      };

      syncThemeBtn(initialTheme);
      themeBtn.addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        try { localStorage.setItem('kawaii-theme', next); } catch (_) {}
        syncThemeBtn(next);
      });

      if (firstSocialAnchor) {
        const parent = firstSocialAnchor.parentElement;
        if (parent && parent.tagName === 'LI') {
          const li = document.createElement('li');
          li.appendChild(themeBtn);
          parent.insertAdjacentElement('beforebegin', li);
        } else {
          firstSocialAnchor.insertAdjacentElement('beforebegin', themeBtn);
        }
      } else {
        const refreshEl = document.getElementById('kawaii-refresh-btn');
        if (refreshEl) {
          refreshEl.insertAdjacentElement('afterend', themeBtn);
        }
      }
    }
  }

  // === 8. 外链站内全文 Pop-up 预览（支持 X / Telegraph / Reddit） ===
  function initExternalPreview() {
    const PREVIEW_TIMEOUT_MS = 8000;
    const cache = new Map();
    let modal = null;
    let activeRequestId = 0;
    let activeController = null;
    let lastFocusedEl = null;

    function stopMedia(container) {
      if (!container) return;
      container.querySelectorAll('video, audio').forEach(media => {
        try {
          media.pause();
          media.removeAttribute('src');
          media.load();
        } catch (_) {}
      });
      container.querySelectorAll('iframe').forEach(frame => {
        try { frame.src = 'about:blank'; } catch (_) {}
      });
    }

    async function fetchJsonWithTimeout(url, outerSignal, timeoutMs = PREVIEW_TIMEOUT_MS) {
      if (outerSignal && outerSignal.aborted) {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timedOut = false;
      let timer = null;
      const onOuterAbort = () => { if (ctrl) ctrl.abort(); };
      if (ctrl) {
        if (outerSignal) outerSignal.addEventListener('abort', onOuterAbort, { once: true });
        timer = setTimeout(() => {
          timedOut = true;
          ctrl.abort();
        }, timeoutMs);
      }
      try {
        const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        if (timedOut && !(outerSignal && outerSignal.aborted)) {
          throw new Error('请求超时，请稍后重试或直接查看原网页');
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
        if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }

    const matchTarget = href => {
      if (!href) return null;
      let m = href.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com)\/([^/?#]+)\/status\/(\d+)/i);
      if (m) return { type: 'x', user: m[1], id: m[2], url: href };

      m = href.match(/^https?:\/\/(?:telegra\.ph|graph\.org)\/([^/?#]+)/i);
      if (m && !/^(api|file)$/i.test(m[1])) return { type: 'telegraph', path: m[1], url: href };

      m = href.match(/^https?:\/\/(?:www\.|old\.|new\.|np\.|m\.)?reddit\.com\/r\/([^/?#]+)\/comments\/([a-z0-9]+)(?:\/[^/?#]*\/([a-z0-9]+))?/i);
      if (m) return { type: 'reddit', sub: m[1], id: m[2], commentId: m[3] || null, url: href };

      return null;
    };

    const safeUrl = (u, base) => {
      if (!u) return '';
      if (base && u.startsWith('/')) return base + u;
      return /^https?:\/\//i.test(u) ? u : '';
    };

    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    };

    function ensureModal() {
      if (modal) return modal;
      const overlay = el('div', 'kawaii-pop-overlay');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.hidden = true;

      const box = el('div', 'kawaii-pop-box');
      const head = el('div', 'kawaii-pop-head');
      const badge = el('span', 'kawaii-pop-badge');
      const actions = el('div', 'kawaii-pop-actions');
      const openLink = el('a', 'kawaii-pop-open', '打开原网页 ↗');
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      const closeBtn = el('button', 'kawaii-pop-close', '✕');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', '关闭预览');

      actions.append(openLink, closeBtn);
      head.append(badge, actions);

      const body = el('div', 'kawaii-pop-body');
      box.append(head, body);
      overlay.append(box);
      document.body.append(overlay);

      const close = () => {
        activeRequestId += 1;
        if (activeController) {
          activeController.abort();
          activeController = null;
        }
        stopMedia(body);
        body.replaceChildren();
        overlay.classList.remove('is-open');
        overlay.hidden = true;
        document.body.style.overflow = '';
        if (lastFocusedEl && typeof lastFocusedEl.focus === 'function' && lastFocusedEl.isConnected) {
          try { lastFocusedEl.focus({ preventScroll: true }); } catch (_) {}
        }
        lastFocusedEl = null;
      };

      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && overlay.classList.contains('is-open')) close();
      });

      modal = { overlay, badge, openLink, body, close };
      return modal;
    }

    // 渲染 Telegraph 节点树（防 XSS 白名单渲染）
    function renderTelegraphNode(node) {
      if (typeof node === 'string') return document.createTextNode(node);
      if (!node || typeof node !== 'object') return document.createDocumentFragment();
      const allowed = new Set(['p', 'h3', 'h4', 'blockquote', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'code', 'pre', 'br', 'hr', 'figure', 'figcaption', 'aside', 'a', 'img', 'video']);
      const tag = (node.tag || '').toLowerCase();
      if (!allowed.has(tag)) {
        const frag = document.createDocumentFragment();
        (node.children || []).forEach(c => frag.append(renderTelegraphNode(c)));
        return frag;
      }

      const dom = document.createElement(tag);
      const attrs = node.attrs || {};
      if (tag === 'a') {
        const href = safeUrl(attrs.href, 'https://telegra.ph');
        if (href) {
          dom.href = href;
          dom.target = '_blank';
          dom.rel = 'noopener noreferrer';
        }
      } else if (tag === 'img') {
        const src = safeUrl(attrs.src, 'https://telegra.ph');
        if (!src) return document.createDocumentFragment();
        dom.src = src;
        dom.loading = 'lazy';
      } else if (tag === 'video') {
        const src = safeUrl(attrs.src, 'https://telegra.ph');
        if (!src) return document.createDocumentFragment();
        dom.src = src;
        dom.controls = true;
        dom.playsInline = true;
      }
      (node.children || []).forEach(c => dom.append(renderTelegraphNode(c)));
      return dom;
    }

    async function fetchTelegraph(target, signal) {
      const json = await fetchJsonWithTimeout(
        `https://api.telegra.ph/getPage/${encodeURIComponent(target.path)}?return_content=true`,
        signal
      );
      if (!json.ok || !json.result) throw new Error('无法读取该 Telegraph 页面');
      const r = json.result;
      const wrap = el('div', 'kawaii-pop-article');
      if (r.title) wrap.append(el('h2', 'kawaii-pop-title', r.title));
      const meta = [r.author_name, r.views ? `${r.views} 次阅读` : ''].filter(Boolean).join(' · ');
      if (meta) wrap.append(el('div', 'kawaii-pop-meta', meta));
      const content = el('div', 'kawaii-pop-rich');
      (r.content || []).forEach(n => content.append(renderTelegraphNode(n)));
      wrap.append(content);
      return wrap;
    }

    function renderTweetBlock(tw, isQuote = false) {
      const card = el('div', isQuote ? 'kawaii-pop-quote' : 'kawaii-pop-tweet');
      const authorRow = el('div', 'kawaii-pop-author');
      if (tw.avatar) {
        const img = el('img', 'kawaii-pop-avatar');
        img.src = tw.avatar;
        img.alt = '';
        authorRow.append(img);
      }
      const nameWrap = el('div');
      nameWrap.append(el('div', 'kawaii-pop-name', tw.name || 'X User'));
      if (tw.handle) nameWrap.append(el('div', 'kawaii-pop-handle', `@${tw.handle}`));
      authorRow.append(nameWrap);
      card.append(authorRow);

      if (tw.articleTitle) card.append(el('h3', 'kawaii-pop-title', tw.articleTitle));
      if (tw.text) card.append(el('div', 'kawaii-pop-text', tw.text));

      if (tw.photos && tw.photos.length) {
        const media = el('div', 'kawaii-pop-media');
        tw.photos.forEach(src => {
          const img = el('img');
          img.src = src;
          img.loading = 'lazy';
          media.append(img);
        });
        card.append(media);
      }
      if (tw.videos && tw.videos.length) {
        const media = el('div', 'kawaii-pop-media');
        tw.videos.forEach(v => {
          const video = el('video');
          video.src = v.url;
          if (v.thumb) video.poster = v.thumb;
          video.controls = true;
          video.playsInline = true;
          media.append(video);
        });
        card.append(media);
      }
      if (tw.quote) card.append(renderTweetBlock(tw.quote, true));

      const stats = [
        tw.date,
        tw.likes !== undefined ? `♥ ${tw.likes}` : '',
        tw.retweets !== undefined ? `↻ ${tw.retweets}` : '',
        tw.views !== undefined ? `👁 ${tw.views}` : ''
      ].filter(Boolean).join(' · ');
      if (stats) card.append(el('div', 'kawaii-pop-meta', stats));
      return card;
    }

    async function fetchX(target, signal) {
      const normalizeFx = t => {
        const articleBlocks = t.article?.content?.blocks;
        const articleBody = Array.isArray(articleBlocks)
          ? articleBlocks.map(b => b.text).filter(Boolean).join('\n\n')
          : (t.article?.preview_text || '');
        return {
          name: t.author?.name,
          handle: t.author?.screen_name,
          avatar: safeUrl(t.author?.avatar_url),
          articleTitle: t.article?.title || '',
          text: articleBody || t.raw_text?.text || t.text || '',
          date: t.created_at ? new Date(t.created_at).toLocaleString() : '',
          likes: t.likes,
          retweets: t.retweets,
          views: t.views,
          photos: (t.media?.photos || []).map(p => safeUrl(p.url)).filter(Boolean),
          videos: (t.media?.videos || []).map(v => ({ url: safeUrl(v.url), thumb: safeUrl(v.thumbnail_url) })).filter(v => v.url),
          quote: t.quote ? normalizeFx(t.quote) : null
        };
      };

      try {
        const json = await fetchJsonWithTimeout(
          `https://api.fxtwitter.com/${encodeURIComponent(target.user)}/status/${target.id}`,
          signal
        );
        if (json && json.code === 200 && json.tweet) return renderTweetBlock(normalizeFx(json.tweet));
      } catch (err) {
        if (signal && signal.aborted) throw err;
      }

      const j2 = await fetchJsonWithTimeout(
        `https://api.vxtwitter.com/${encodeURIComponent(target.user)}/status/${target.id}`,
        signal
      );
      if (!j2 || (!j2.text && !j2.media_extended)) throw new Error('推文可能已被删除、设为私密或受限');
      return renderTweetBlock({
        name: j2.user_name,
        handle: j2.user_screen_name,
        avatar: safeUrl(j2.user_profile_image_url),
        text: j2.text || '',
        date: j2.date || '',
        likes: j2.likes,
        retweets: j2.retweets,
        photos: (j2.media_extended || []).filter(m => m.type === 'image').map(m => safeUrl(m.url)).filter(Boolean),
        videos: (j2.media_extended || []).filter(m => m.type === 'video' || m.type === 'gif').map(m => ({ url: safeUrl(m.url), thumb: safeUrl(m.thumbnail_url) })).filter(v => v.url)
      });
    }

    async function fetchReddit(target, signal) {
      try {
        const json = await fetchJsonWithTimeout(
          `https://arctic-shift.photon-reddit.com/api/posts/ids?ids=${encodeURIComponent(target.id)}`,
          signal
        );
        const post = Array.isArray(json.data) ? json.data[0] : null;
        if (post) {
          const wrap = el('div', 'kawaii-pop-article');
          wrap.append(el('div', 'kawaii-pop-meta', `r/${post.subreddit || target.sub} · u/${post.author || 'unknown'} · ▲ ${post.score ?? '-'} · 💬 ${post.num_comments ?? '-'}`));
          if (post.title) wrap.append(el('h2', 'kawaii-pop-title', post.title));
          if (post.selftext) wrap.append(el('div', 'kawaii-pop-text', post.selftext));

          const imgUrl = safeUrl(post.url);
          if (imgUrl && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(imgUrl)) {
            const media = el('div', 'kawaii-pop-media');
            const img = el('img');
            img.src = imgUrl;
            img.loading = 'lazy';
            media.append(img);
            wrap.append(media);
          }

          if (target.commentId) {
            try {
              const cJson = await fetchJsonWithTimeout(
                `https://arctic-shift.photon-reddit.com/api/comments/ids?ids=${encodeURIComponent(target.commentId)}`,
                signal
              );
              const c = Array.isArray(cJson.data) ? cJson.data[0] : null;
              if (c && c.body) {
                const quote = el('div', 'kawaii-pop-quote');
                quote.append(el('div', 'kawaii-pop-meta', `指定评论 · u/${c.author || 'unknown'}`));
                quote.append(el('div', 'kawaii-pop-text', c.body));
                wrap.append(quote);
              }
            } catch (err) {
              if (signal && signal.aborted) throw err;
            }
          }
          return wrap;
        }
      } catch (err) {
        if (signal && signal.aborted) throw err;
      }

      // 刚发布尚未进入归档库的新帖，降级为 Reddit 官方嵌入框
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const iframe = document.createElement('iframe');
      iframe.className = 'kawaii-pop-iframe';
      iframe.src = `https://embed.reddit.com/r/${encodeURIComponent(target.sub)}/comments/${encodeURIComponent(target.id)}/?embed=true&theme=${isDark ? 'dark' : 'light'}`;
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups');
      return iframe;
    }

    async function openPreview(target) {
      const m = ensureModal();
      const reqId = ++activeRequestId;
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      stopMedia(m.body);

      if (!m.overlay.classList.contains('is-open')) {
        const active = document.activeElement;
        lastFocusedEl = active && active !== document.body && typeof active.focus === 'function' ? active : null;
      }

      const labels = { x: 'X / Twitter 全文预览', telegraph: 'Telegraph 全文预览', reddit: 'Reddit 全文预览' };
      m.badge.textContent = labels[target.type] || '站内预览';
      m.openLink.href = target.url;
      m.overlay.hidden = false;
      m.overlay.classList.add('is-open');
      document.body.style.overflow = 'hidden';

      if (cache.has(target.url)) {
        m.body.replaceChildren(cache.get(target.url).cloneNode(true));
        return;
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      activeController = controller;
      const signal = controller ? controller.signal : undefined;

      m.body.replaceChildren(el('div', 'kawaii-pop-loading', '正在拉取全文内容...'));
      try {
        let contentNode;
        if (target.type === 'telegraph') contentNode = await fetchTelegraph(target, signal);
        else if (target.type === 'x') contentNode = await fetchX(target, signal);
        else contentNode = await fetchReddit(target, signal);

        if (reqId !== activeRequestId || !m.overlay.classList.contains('is-open')) return;
        if (activeController === controller) activeController = null;

        if (contentNode.tagName !== 'IFRAME') {
          cache.set(target.url, contentNode);
        }
        m.body.replaceChildren(contentNode.cloneNode(true));
      } catch (err) {
        if (reqId !== activeRequestId || (signal && signal.aborted) || !m.overlay.classList.contains('is-open')) {
          return;
        }
        if (activeController === controller) activeController = null;

        const errBox = el('div', 'kawaii-pop-error');
        errBox.append(el('p', '', `预览加载失败：${err.message || '网络受限或原帖不可访问'}`));
        const retry = el('a', 'kawaii-pop-open', '直接前往原网页查看 ↗');
        retry.href = target.url;
        retry.target = '_blank';
        retry.rel = 'noopener noreferrer';
        errBox.append(retry);
        m.body.replaceChildren(errBox);
      }
    }

    // 为正文里的可预览纯文字链接加上小标记（不影响图片/卡片排版）
    document.querySelectorAll('main a[href]').forEach(a => {
      const target = matchTarget(a.href);
      if (target && !a.querySelector('img, figure, video') && (a.textContent || '').trim().length > 0) {
        a.classList.add('kawaii-previewable');
      }
    });

    // 拦截正文内目标外链的左键点击（按住 Ctrl/Cmd 或中键仍直接新标签页打开）
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('main a[href]');
      if (!a) return;
      const target = matchTarget(a.href);
      if (!target) return;
      e.preventDefault();
      openPreview(target);
    });
  }

  // === 9. 当天以前显示具体日期 + 转发原消息时间显示在消息框右上角 ===
  function initDateAndForwardTime() {
    const pad = n => String(n).padStart(2, '0');
    const formatDateTime = d =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

    const now = new Date();
    const isSameDay = d =>
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    // 1. 改写当天以前的消息时间（今天内保留相对时间，悬停统一显示完整时间）
    document.querySelectorAll('main time[datetime], article time[datetime], .post time[datetime]').forEach(el => {
      if (el.dataset.kawaiiDateDone) return;
      const iso = el.getAttribute('datetime');
      if (!iso) return;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return;

      const fullText = formatDateTime(d);
      el.setAttribute('title', fullText);
      if (!isSameDay(d)) {
        el.textContent = fullText;
      }
      el.dataset.kawaiiDateDone = '1';
    });

    // 2. 匹配所有公开频道转发来源链接，将原发时间渲染到所属消息框右上角
    const cardSelector = 'article, main .post, .post-card, .message, .entry';
    const fwdNodes = Array.from(
      document.querySelectorAll('.tgme_widget_message_forwarded_from, .tgme_widget_message_forwarded_from_name')
    );
    if (!fwdNodes.length) return;

    const tgPostRe = /^https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/(?:s\/)?([a-zA-Z0-9_]{3,64})\/(\d+)(?:[/?#].*)?$/i;
    const inflight = new Map();
    const queue = [];
    let running = 0;
    const MAX_CONCURRENT = 4;

    const renderCornerTime = (card, iso) => {
      if (!card || !iso || card.querySelector('.kawaii-fwd-origin-time')) return;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return;

      card.classList.add('kawaii-has-fwd-time');
      const text = formatDateTime(d);
      const badge = document.createElement('span');
      badge.className = 'kawaii-fwd-origin-time';
      badge.textContent = text;
      badge.setAttribute('title', `原消息发送时间：${text}`);

      // 若消息框顶部左侧已有时间戳，自动与它保持同一水平高度
      const postTime = card.querySelector('time');
      if (postTime) {
        const offsetTop = Math.round(postTime.getBoundingClientRect().top - card.getBoundingClientRect().top);
        if (offsetTop >= 6 && offsetTop <= 42) {
          badge.style.top = `${offsetTop}px`;
        }
      }

      card.appendChild(badge);
    };

    const runQueue = () => {
      while (running < MAX_CONCURRENT && queue.length) {
        const job = queue.shift();
        running += 1;
        job().finally(() => {
          running -= 1;
          runQueue();
        });
      }
    };

    const loadFwdTime = (card, channel, id) => {
      const key = `${channel}/${id}`;
      const cacheKey = `kawaii-fwd-time-v2:${key}`;
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          renderCornerTime(card, cached);
          return;
        }
      } catch (_) {}

      const task = () => {
        if (!inflight.has(key)) {
          const p = fetch(`/api/fwd-time?channel=${encodeURIComponent(channel)}&id=${encodeURIComponent(id)}`)
            .then(r => (r.ok ? r.json() : { datetime: null }))
            .then(data => {
              const dt = data && data.datetime ? data.datetime : '';
              if (dt) {
                try { sessionStorage.setItem(cacheKey, dt); } catch (_) {}
              }
              return dt;
            })
            .catch(() => '');
          inflight.set(key, p);
        }
        return inflight.get(key).then(dt => {
          if (dt) renderCornerTime(card, dt);
        });
      };

      queue.push(task);
      runQueue();
    };

    const seenCards = new Set();
    const targets = [];
    fwdNodes.forEach(node => {
      const card = node.closest(cardSelector);
      if (!card || seenCards.has(card)) return;

      const link = node.matches('a[href]') ? node : node.querySelector('a[href]');
      if (!link) return;
      const m = (link.href || '').match(tgPostRe);
      if (!m) return;

      seenCards.add(card);
      targets.push({ card, channel: m[1], id: m[2] });
    });

    if (!targets.length) return;

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          const item = targets.find(t => t.card === entry.target);
          io.unobserve(entry.target);
          if (item) loadFwdTime(item.card, item.channel, item.id);
        });
      }, { rootMargin: '240px 0px' });
      targets.forEach(t => io.observe(t.card));
    } else {
      targets.forEach(t => loadFwdTime(t.card, t.channel, t.id));
    }
  }

  // === 10. 网页末尾 Material 3 Expressive 渐变半透明圆点装饰 ===
  function initM3FooterDots() {
    if (document.querySelector('.kawaii-m3-dots')) return;
    const wrap = document.createElement('div');
    wrap.className = 'kawaii-m3-dots';
    wrap.setAttribute('aria-hidden', 'true');
    document.body.appendChild(wrap);
  }

  async function initFullPagination() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('q')) return;
    const pagerHost = document.querySelector('main nav, .pagination');
    if (!pagerHost) return;

    const nativeLinks = Array.from(pagerHost.querySelectorAll('a[href]'));
    const nativeNextEl =
      nativeLinks.find(a => /(?:[?&]before=|\/before\/)\d+/i.test(a.getAttribute('href') || '')) ||
      nativeLinks.find(a => a.getAttribute('rel') === 'next' || /\bnext\b/i.test(a.className));
    const nativePrevEl =
      nativeLinks.find(a => /(?:[?&]after=|\/after\/)\d+/i.test(a.getAttribute('href') || '')) ||
      nativeLinks.find(a => a !== nativeNextEl && (a.getAttribute('rel') === 'prev' || /\bprev\b/i.test(a.className)));

    const nativeNextHref = nativeNextEl ? nativeNextEl.getAttribute('href') : null;
    const nativePrevHref = nativePrevEl ? nativePrevEl.getAttribute('href') : null;

    try {
      const data = await getPageIndex();
      if (!data) return;
      const cursors = data.cursors || [];
      const totalPages = cursors.length;
      if (totalPages <= 1) return;

      const usePathMode = Boolean(
        (nativeNextHref && /\/before\/\d+/i.test(nativeNextHref)) ||
        (nativePrevHref && /\/after\/\d+/i.test(nativePrevHref))
      );
      const pageUrl = p => {
        if (p <= 1) return '/';
        const id = cursors[p - 1];
        return usePathMode ? `/before/${id}` : `/?before=${id}`;
      };

      const urlBefore = Number(
        params.get('before') ||
        (window.location.pathname.match(/\/before\/(\d+)/i) || [])[1] ||
        0
      );
      const urlAfter = Number(
        params.get('after') ||
        (window.location.pathname.match(/\/after\/(\d+)/i) || [])[1] ||
        0
      );
      const isHome = urlBefore === 0 && urlAfter === 0;

      // 获取已索引的最新动态 ID，用于识别同步空窗期内连发超过 20 条产生的未索引页
      const latestIndexedId = Number(data?.latest_id || data?.state?.head?.[0]?.id || 0);
      const page2Cursor = Number(cursors[1] || 0);

      let currentPage = 1;
      let isUnindexed = false;

      if (urlBefore > 0) {
        if (
          (latestIndexedId > 0 && urlBefore > latestIndexedId) ||
          (latestIndexedId === 0 && page2Cursor > 0 && urlBefore > page2Cursor)
        ) {
          isUnindexed = true;
          currentPage = 1;
        } else {
          let bestDiff = Infinity;
          cursors.forEach((cid, idx) => {
            if (idx === 0) return;
            const diff = Math.abs(cid - urlBefore);
            if (diff < bestDiff) {
              bestDiff = diff;
              currentPage = idx + 1;
            }
          });
        }
      } else if (urlAfter > 0) {
        if (!nativePrevHref) {
          currentPage = 1;
        } else if (
          (latestIndexedId > 0 && urlAfter >= latestIndexedId) ||
          (latestIndexedId === 0 && page2Cursor > 0 && urlAfter > page2Cursor)
        ) {
          isUnindexed = true;
          currentPage = 1;
        } else {
          let bestDiff = Infinity;
          cursors.forEach((cid, idx) => {
            if (idx === 0) return;
            const diff = Math.abs(cid - urlAfter);
            if (diff < bestDiff) {
              bestDiff = diff;
              currentPage = idx;
            }
          });
          // 若反推为第 1 页但页面仍有更近的上一页链接，说明处于未索引新帖区间
          if (currentPage === 1 && nativePrevHref) {
            isUnindexed = true;
          }
        }
      }

      const isMobile = window.innerWidth <= 768;
      const windowSize = isMobile ? 5 : 10;
      let start = Math.max(1, currentPage - Math.floor((windowSize - 1) / 2));
      let end = start + windowSize - 1;
      if (end > totalPages) {
        end = totalPages;
        start = Math.max(1, end - windowSize + 1);
      }

      const pages = new Set([1, totalPages]);
      for (let p = start; p <= end; p += 1) pages.add(p);
      const sorted = Array.from(pages).sort((a, b) => a - b);

      const bar = document.createElement('div');
      bar.className = 'kawaii-pager-wrap';

      const row1 = document.createElement('div');
      row1.className = 'kawaii-pager-row';

      const makeLink = (label, href, disabled, active = false, isText = false, title = '') => {
        const isOff = disabled || !href;
        const el = document.createElement(isOff ? 'span' : 'a');
        el.className = 'kawaii-pg-btn' + (active ? ' is-active' : '') + (isOff ? ' is-disabled' : '') + (isText ? ' is-pill' : '');
        el.textContent = label;
        if (!isOff) el.href = href;
        if (title) el.title = title;
        return el;
      };

      const prevHref = isHome ? null : (nativePrevHref || (isUnindexed ? '/' : (currentPage > 1 ? pageUrl(currentPage - 1) : null)));
      const nextHref = nativeNextHref || (isUnindexed ? pageUrl(2) : (currentPage < totalPages ? pageUrl(currentPage + 1) : null));

      row1.appendChild(makeLink('«', pageUrl(1), isHome, false, false, '回到最新首页'));
      row1.appendChild(makeLink('‹', prevHref, !prevHref, false, false, nativePrevHref ? '上一页（实时游标）' : '上一页'));

      let prevNum = 0;
      for (const p of sorted) {
        if (prevNum && p - prevNum > 1) {
          const dots = document.createElement('span');
          dots.className = 'kawaii-pg-dots';
          dots.textContent = '…';
          row1.appendChild(dots);
        }
               // 相邻页码优先使用 Telegram 实时游标，避免首页与 KV 同步间隔导致点「2」错位
        let numHref = pageUrl(p);
        if (!isUnindexed && nativeNextHref && p === currentPage + 1) numHref = nativeNextHref;
        if (!isUnindexed && nativePrevHref && p === currentPage - 1) numHref = nativePrevHref;
        // 未索引新帖区间取消数字按钮高亮
        row1.appendChild(makeLink(String(p), numHref, false, !isUnindexed && p === currentPage, p >= 100));
        prevNum = p;
      }

      row1.appendChild(makeLink('›', nextHref, !nextHref, false, false, nativeNextHref ? '下一页（实时游标）' : '下一页'));
      row1.appendChild(makeLink('»', pageUrl(totalPages), !isUnindexed && currentPage >= totalPages && !nativeNextHref, false, false, '跳到最旧末页'));

      const row2 = document.createElement('div');
      row2.className = 'kawaii-pager-jump';

      const numBox = document.createElement('div');
      numBox.className = 'kawaii-pg-numbox';

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(totalPages);
      input.placeholder = isUnindexed ? '新动态' : `${currentPage}/${totalPages}`;
      if (isUnindexed) {
        input.title = '当前为尚未入库的新动态，可直接用左右箭头继续翻页，或输入页码跳转';
      }
      input.className = 'kawaii-pg-input';

      const stepWrap = document.createElement('div');
      stepWrap.className = 'kawaii-pg-steps';

      const stepUp = document.createElement('button');
      stepUp.type = 'button';
      stepUp.className = 'kawaii-pg-step';
      stepUp.setAttribute('aria-label', '页码加 1');
      stepUp.innerHTML = '<svg width="9" height="9" viewBox="0 0 10 10" fill="currentColor"><path d="M5 2.5L9 7.5H1z"/></svg>';

      const stepDown = document.createElement('button');
      stepDown.type = 'button';
      stepDown.className = 'kawaii-pg-step';
      stepDown.setAttribute('aria-label', '页码减 1');
      stepDown.innerHTML = '<svg width="9" height="9" viewBox="0 0 10 10" fill="currentColor"><path d="M5 7.5L1 2.5h8z"/></svg>';

      const stepBy = delta => {
        const cur = parseInt(input.value, 10);
        const base = Number.isNaN(cur) ? (isUnindexed ? 1 : currentPage) : cur;
        input.value = String(Math.min(totalPages, Math.max(1, base + delta)));
      };
      stepUp.addEventListener('click', () => stepBy(1));
      stepDown.addEventListener('click', () => stepBy(-1));

      stepWrap.append(stepUp, stepDown);
      numBox.append(input, stepWrap);

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.textContent = '跳转';
      goBtn.className = 'kawaii-pg-go';
      const doJump = () => {
        const target = Math.min(totalPages, Math.max(1, parseInt(input.value, 10) || 1));
        window.location.href = pageUrl(target);
      };
      goBtn.addEventListener('click', doJump);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') doJump(); });

      const select = document.createElement('select');
      select.className = 'kawaii-pg-select';
      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = '按年月归档跳转';
      select.appendChild(defaultOpt);

      Object.entries(data.months || {}).forEach(([ym, pg]) => {
        const opt = document.createElement('option');
        opt.value = String(pg);
        opt.textContent = `${ym} (第 ${pg} 页)`;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => {
        if (select.value) window.location.href = pageUrl(Number(select.value));
      });

      const dayKeys = Object.keys(data.days || {})
        .filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k))
        .sort();
      const monthKeys = Object.keys(data.months || {})
        .filter(k => /^\d{4}-\d{2}$/.test(k))
        .sort();

      const resolvePageForDate = targetYmd => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(targetYmd)) return null;
        if (data.days && data.days[targetYmd]) return Number(data.days[targetYmd]);

        if (dayKeys.length) {
          const newestDay = dayKeys[dayKeys.length - 1];
          const oldestDay = dayKeys[0];
          if (targetYmd > newestDay) return 1;
          if (targetYmd >= oldestDay) {
            let bestEarlier = null;
            for (let i = dayKeys.length - 1; i >= 0; i -= 1) {
              if (dayKeys[i] <= targetYmd) {
                bestEarlier = dayKeys[i];
                break;
              }
            }
            if (bestEarlier) return Number(data.days[bestEarlier]);
            return Number(data.days[oldestDay]);
          }
        }

        const targetYm = targetYmd.slice(0, 7);
        if (data.months && data.months[targetYm]) return Number(data.months[targetYm]);
        if (monthKeys.length) {
          for (let i = monthKeys.length - 1; i >= 0; i -= 1) {
            if (monthKeys[i] <= targetYm) return Number(data.months[monthKeys[i]]);
          }
          return Number(data.months[monthKeys[0]]);
        }
        return null;
      };

      const dateInput = document.createElement('input');
      dateInput.type = 'date';
      dateInput.className = 'kawaii-pg-date';
      dateInput.setAttribute('aria-label', '按日期跳转');
      if (monthKeys.length || dayKeys.length) {
        dateInput.min = monthKeys.length ? `${monthKeys[0]}-01` : dayKeys[0];
        const lastYm = monthKeys[monthKeys.length - 1];
        const lastYmEnd = lastYm ? `${lastYm}-${String(new Date(Number(lastYm.slice(0, 4)), Number(lastYm.slice(5, 7)), 0).getDate()).padStart(2, '0')}` : '';
        const maxDay = dayKeys.length ? dayKeys[dayKeys.length - 1] : lastYmEnd;
        dateInput.max = maxDay;
      }
      dateInput.title = dayKeys.length
        ? `按日期跳转（已精确索引 ${dayKeys.length} 天，未回填日期自动回退到同月）`
        : '按日期跳转（尚未回填按日锚点，自动回退到同月）';
      if (data.updated_at && !isUnindexed) {
        input.title = `索引更新于 ${data.updated_at}${data.source ? `（${data.source}）` : ''}`;
      }
      dateInput.addEventListener('change', () => {
        if (!dateInput.value) return;
        const target = resolvePageForDate(dateInput.value);
        if (target && target >= 1) {
          window.location.href = pageUrl(Math.min(totalPages, target));
        }
      });

           row2.append(numBox, goBtn, select, dateInput);
      bar.append(row1, row2);
      pagerHost.replaceWith(bar);
    } catch (_) {}
  }

  // === 11. 页头「随机漫步 / 去年同月」入口（紧贴导航栏刷新按钮右侧） ===
  async function initHeaderExplore() {
    const header = document.querySelector('header, #header');
    if (!header || document.querySelector('.kawaii-header-explore')) return;

    const detectedLink = document.querySelector('a[href*="/before/"], a[href*="before="]');
    let usePathMode = /\/(?:before|after)\/\d+/i.test(window.location.pathname);
    if (detectedLink) {
      usePathMode = /\/before\/\d+/i.test(detectedLink.getAttribute('href') || '');
      try { sessionStorage.setItem('kawaii_path_mode', usePathMode ? '1' : '0'); } catch (_) {}
    } else {
      try {
        if (sessionStorage.getItem('kawaii_path_mode') === '1') usePathMode = true;
      } catch (_) {}
    }

    try {
      const data = await getPageIndex();
      if (!data) return;
      const cursors = data.cursors || [];
      const totalPages = cursors.length;
      if (totalPages <= 1) return;

      const pageUrl = p => {
        if (p <= 1) return '/';
        const id = cursors[p - 1];
        return usePathMode ? `/before/${id}` : `/?before=${id}`;
      };

      const urlBefore = Number(
        new URLSearchParams(window.location.search).get('before') ||
        (window.location.pathname.match(/\/before\/(\d+)/i) || [])[1] ||
        0
      );
      let currentPage = 1;
      if (urlBefore > 0) {
        let bestDiff = Infinity;
        cursors.forEach((cid, idx) => {
          if (idx === 0) return;
          const diff = Math.abs(cid - urlBefore);
          if (diff < bestDiff) {
            bestDiff = diff;
            currentPage = idx + 1;
          }
        });
      }

      const pickLastYearMonth = monthsObj => {
        const entries = Object.entries(monthsObj || {}).filter(([ym]) => /^\d{4}-\d{2}$/.test(ym));
        if (!entries.length) return null;

        const now = new Date();
        const curY = now.getFullYear();
        const curM = now.getMonth() + 1;
        const targetY = curY - 1;
        const targetYm = `${targetY}-${String(curM).padStart(2, '0')}`;

        if (monthsObj[targetYm]) {
          return { ym: targetYm, page: Number(monthsObj[targetYm]), exact: true };
        }

        const targetTotal = targetY * 12 + curM;
        const currentTotal = curY * 12 + curM;
        const pastEntries = entries
          .map(([ym, pg]) => {
            const [y, m] = ym.split('-').map(Number);
            return { ym, y, m, total: y * 12 + m, page: Number(pg) };
          })
          .filter(item => item.total < currentTotal);

        if (!pastEntries.length) return null;

        const sameMonthEarlier = pastEntries
          .filter(item => item.m === curM)
          .sort((a, b) => b.y - a.y)[0];
        if (sameMonthEarlier) {
          return { ym: sameMonthEarlier.ym, page: sameMonthEarlier.page, exact: false };
        }

        pastEntries.sort((a, b) => Math.abs(a.total - targetTotal) - Math.abs(b.total - targetTotal));
        return { ym: pastEntries[0].ym, page: pastEntries[0].page, exact: false };
      };

      const bar = document.createElement('div');
      bar.className = 'kawaii-header-explore';

      const randomBtn = document.createElement('button');
      randomBtn.type = 'button';
      randomBtn.className = 'kawaii-explore-btn is-random';
      randomBtn.title = `从全部 ${totalPages} 页中随机抽取一页`;
      randomBtn.setAttribute('aria-label', '随机漫步');
      randomBtn.innerHTML =
        '<svg class="kawaii-explore-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>' +
        '</svg><span class="kawaii-explore-label">随机漫步</span>';

      randomBtn.addEventListener('click', () => {
        let target = Math.floor(Math.random() * totalPages) + 1;
        if (totalPages > 1 && target === currentPage) {
          target = target >= totalPages ? target - 1 : target + 1;
        }
        window.location.href = pageUrl(target);
      });
      bar.appendChild(randomBtn);

      const lastYear = pickLastYearMonth(data.months);
      if (lastYear) {
        const memoryLink = document.createElement('a');
        memoryLink.className = 'kawaii-explore-btn is-memory';
        memoryLink.href = pageUrl(lastYear.page);
        memoryLink.title = lastYear.exact
          ? `直达去年同月：${lastYear.ym}（第 ${lastYear.page} 页）`
          : `去年同月无记录，跳转至 ${lastYear.ym}（第 ${lastYear.page} 页）`;
        memoryLink.setAttribute('aria-label', '去年同月');
        memoryLink.innerHTML =
          '<svg class="kawaii-explore-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>' +
          '</svg><span class="kawaii-explore-label">去年同月</span>';
        bar.appendChild(memoryLink);
      }

      const isVisible = el => {
        if (!el || el.closest('details:not([open])')) return false;
        const st = window.getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden';
      };

      // 优先精准定位图 2 中 Home / Links / Tags / My Channel 右侧的刷新按钮 ↻
      const findRefreshTarget = () => {
        const byAttr = Array.from(header.querySelectorAll('button, a')).find(el => {
          if (!isVisible(el) || el.closest('form')) return false;
          const meta = `${el.id} ${el.className} ${el.getAttribute('title') || ''} ${el.getAttribute('aria-label') || ''}`;
          return /refresh|reload|刷新/i.test(meta);
        });
        if (byAttr) return byAttr;

        const navLink = Array.from(header.querySelectorAll('a')).find(a =>
          isVisible(a) && /^(home|links|tags|my channel)$/i.test((a.textContent || '').trim())
        );
        if (navLink) {
          const navRow = navLink.closest('nav, ul, .nav, [class*="nav"]') || navLink.parentElement;
          if (navRow) {
            const nextBtn = navRow.nextElementSibling;
            if (nextBtn && isVisible(nextBtn) && /^(BUTTON|A)$/.test(nextBtn.tagName)) {
              return nextBtn;
            }
            const items = Array.from(navRow.querySelectorAll('a, button')).filter(isVisible);
            if (items.length) return items[items.length - 1];
          }
        }
        return null;
      };

      const mountBar = () => {
        if (document.querySelector('.kawaii-header-explore')) return true;
        const target = findRefreshTarget();
        if (target) {
          const anchor = target.closest('li') || target;
          if (anchor.parentElement) {
            anchor.parentElement.style.flexWrap = 'wrap';
          }
          anchor.insertAdjacentElement('afterend', bar);
          return true;
        }
        return false;
      };

      if (!mountBar()) {
        setTimeout(() => {
          if (!mountBar()) header.appendChild(bar);
        }, 300);
      }
    } catch (_) {}
  }

  // === 12. 超长单条动态自动折叠（超过 560px + 80px 缓冲自动收起，单帖页不折叠） ===
  function initLongPostCollapse() {
    if (/\/posts?\/\d+/i.test(window.location.pathname)) return;

    const MAX_HEIGHT = 560;
    const MIN_OVERFLOW = 80;

    const getCards = () => {
      const selectors = ['main article', 'main .item', 'main .post', 'main .post-card', 'main .tgme_widget_message_wrap'];
      for (const sel of selectors) {
        const found = Array.from(document.querySelectorAll(sel)).filter(
          el => !el.closest('header, footer, nav, .kawaii-pager-wrap')
        );
        if (found.length) {
          return found.filter(el => !found.some(other => other !== el && other.contains(el)));
        }
      }
      return [];
    };

    const cards = getCards();
    if (cards.length <= 1) return;

    const attachCollapse = card => {
      if (card.dataset.kawaiiCollapseReady === '1') return;

      card.dataset.kawaiiCollapseReady = '1';
      card.classList.add('kawaii-collapsible', 'is-collapsed');

      const bar = document.createElement('div');
      bar.className = 'kawaii-collapse-bar';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kawaii-collapse-btn';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML =
        '<span class="kawaii-collapse-text">展开全文</span>' +
        '<svg class="kawaii-collapse-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

      btn.addEventListener('click', () => {
        const expanding = card.classList.contains('is-collapsed');
        card.classList.toggle('is-collapsed', !expanding);
        card.classList.toggle('is-expanded', expanding);
        btn.setAttribute('aria-expanded', expanding ? 'true' : 'false');
        btn.querySelector('.kawaii-collapse-text').textContent = expanding ? '收起全文' : '展开全文';

        if (!expanding) {
          const rect = card.getBoundingClientRect();
          if (rect.top < 24) {
            window.scrollTo({
              top: Math.max(0, window.scrollY + rect.top - 24),
              behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            });
          }
        }
      });

      bar.appendChild(btn);
      card.appendChild(bar);
    };

    const scanCards = list => {
      const toCollapse = [];
      for (const card of list) {
        if (card.dataset.kawaiiCollapseReady === '1') continue;
        if (card.scrollHeight > MAX_HEIGHT + MIN_OVERFLOW) {
          toCollapse.push(card);
        }
      }
      for (const card of toCollapse) {
        attachCollapse(card);
      }
    };

    const scanAll = () => scanCards(cards);
    scanAll();

    // 等待卡片内图片加载完成后，按帧合并补测高度避免反复强制回流
    const pendingCards = new Set();
    let rafId = 0;
    const scheduleCardScan = card => {
      if (card.dataset.kawaiiCollapseReady === '1') return;
      pendingCards.add(card);
      if (!rafId) {
        const flush = () => {
          rafId = 0;
          const batch = Array.from(pendingCards);
          pendingCards.clear();
          scanCards(batch);
        };
        rafId = typeof window.requestAnimationFrame === 'function'
          ? window.requestAnimationFrame(flush)
          : setTimeout(flush, 0);
      }
    };

    cards.forEach(card => {
      card.querySelectorAll('img').forEach(img => {
        if (!img.complete) {
          img.addEventListener('load', () => scheduleCardScan(card), { once: true });
        }
      });
    });
    window.addEventListener('load', scanAll, { once: true });
  }

  // === 13. 桌面端键盘快捷键（← / → 翻页，/ 聚焦搜索框，Esc 退出输入） ===
  function initKeyboardShortcuts() {
    if (window.__kawaiiShortcutsBound) return;
    window.__kawaiiShortcutsBound = true;

    const isTypingTarget = el => {
      if (!el) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const getOpenPopoverModal = () => {
      try {
        return document.querySelector('dialog.modal:popover-open');
      } catch (_) {
        return null;
      }
    };

    const isOverlayOpen = () => {
      try {
        if (document.querySelector(':popover-open')) return true;
      } catch (_) {}
      return Boolean(
        document.querySelector(
          '.kawaii-pop-overlay.is-open, .pswp--open, .glightbox-open, .fancybox__container, .medium-zoom--opened, .viewer-in, dialog[open], [role="dialog"]:not([hidden]), .modal.is-open, .lightbox.is-open'
        ) || document.body.classList.contains('fancybox-active')
      );
    };

    const findSearchInput = () => {
      const inputs = Array.from(
        document.querySelectorAll(
          'header form input[type="search"], header form input[name="q"], header form input:not([type="hidden"]):not([type="submit"]):not([type="button"])'
        )
      );
      const visible = inputs.find(el => {
        if (el.disabled || el.closest('details:not([open])')) return false;
        const st = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return st.display !== 'none' && st.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      });
      if (visible) return visible;

      // 窄屏兜底：若存在可见的折叠搜索 <details>，自动展开并聚焦
      const detailsInput = inputs.find(el => {
        const d = el.closest('details');
        if (!d) return false;
        const st = window.getComputedStyle(d);
        return st.display !== 'none' && st.visibility !== 'hidden';
      });
      if (detailsInput) {
        detailsInput.closest('details').setAttribute('open', '');
        return detailsInput;
      }
      return null;
    };

    const findPageLink = dir => {
      const symbol = dir === 'prev' ? '‹' : '›';
      const customBtn = Array.from(document.querySelectorAll('.kawaii-pager-wrap a.kawaii-pg-btn'))
        .find(a => (a.textContent || '').trim() === symbol && a.getAttribute('href'));
      if (customBtn) return customBtn.href;

      const nativeLinks = Array.from(document.querySelectorAll('main nav a[href], .pagination a[href]'));
      const pattern = dir === 'prev' ? /(?:[?&]after=|\/after\/)\d+/i : /(?:[?&]before=|\/before\/)\d+/i;
      const relVal = dir === 'prev' ? 'prev' : 'next';
      const nativeEl =
        nativeLinks.find(a => pattern.test(a.getAttribute('href') || '')) ||
        nativeLinks.find(a => a.getAttribute('rel') === relVal || new RegExp(`\\b${relVal}\\b`, 'i').test(a.className));
      return nativeEl ? nativeEl.href : null;
    };

    document.addEventListener('keydown', e => {
      if (e.isComposing) return;
      const active = document.activeElement;

      // Esc：退出搜索框或页码输入框
      if (e.key === 'Escape') {
        if (active && (active.closest('header form') || active.classList.contains('kawaii-pg-input'))) {
          e.preventDefault();
          active.blur();
          const details = active.closest('details[open]');
          if (details) details.removeAttribute('open');
        }
        return;
      }

      // 组合键（如 Cmd/Alt + ← 返回上一页）或正在输入时不拦截
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(active)) return;

      // / 键：聚焦搜索框并亮起流光外环（同时兼容中文输入法下的斜杠键）
      if ((e.key === '/' || (e.code === 'Slash' && !e.shiftKey)) && !isOverlayOpen()) {
        const input = findSearchInput();
        if (!input) return;
        e.preventDefault();
        const rect = input.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
        input.focus({ preventScroll: true });
        if (input.value) input.select();
        return;
      }

      // ← / →：优先切换多图预览，否则整站上下翻页
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
        if (e.repeat) return;
        const openModal = getOpenPopoverModal();
        if (openModal) {
          const navSel = e.key === 'ArrowLeft'
            ? '.modal__radio:checked ~ .modal__nav--prev'
            : '.modal__radio:checked ~ .modal__nav--next';
          const nav = openModal.querySelector(navSel);
          if (nav) {
            e.preventDefault();
            nav.click();
          }
          return;
        }
        if (isOverlayOpen()) return;
        if (active && (active.tagName === 'AUDIO' || active.tagName === 'VIDEO')) return;
        const href = findPageLink(e.key === 'ArrowLeft' ? 'prev' : 'next');
        if (href) {
          e.preventDefault();
          window.location.href = href;
        }
      }
    });
  }

  function cleanRefreshQuery() {
    if (!window.location.search.includes('refresh=')) return;
    const cleanUrl = new URL(window.location.href);
    if (cleanUrl.searchParams.has('refresh')) {
      cleanUrl.searchParams.delete('refresh');
      window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
  }

  function boot() {
    cleanRefreshQuery();
    enhanceUI();
    initExternalPreview();
    initDateAndForwardTime();
    initM3FooterDots();
    initFullPagination();
    initHeaderExplore();
    initLongPostCollapse();
    initKeyboardShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
