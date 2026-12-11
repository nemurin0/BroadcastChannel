(() => {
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
        window.location.href = '/';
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
    const savedTheme = localStorage.getItem('kawaii-theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme = savedTheme || (prefersDark ? 'dark' : 'light');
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
        localStorage.setItem('kawaii-theme', next);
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhanceUI);
  } else {
    enhanceUI();
  }
})();
