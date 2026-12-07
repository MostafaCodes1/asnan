/* Interactions for the clinic page. Plain script, no build step needed:
   it runs inside the hosted app and is inlined into the standalone HTML file. */
(function () {
    /* theme: apply a stored choice before the first paint so there is no flash */
    var THEME_KEY = 'mai2-theme';
    function storedTheme() {
        try {
            var t = window.localStorage.getItem(THEME_KEY);
            return t === 'dark' || t === 'light' ? t : null;
        } catch (e) { return null; }
    }
    var saved = storedTheme();
    if (saved) document.documentElement.setAttribute('data-theme', saved);

    function whenPage(fn) {
        if (document.querySelector('.m2-page')) return fn();
        var tries = 0;
        (function loop() {
            if (document.querySelector('.m2-page')) return fn();
            if (tries++ > 600) return;
            requestAnimationFrame(loop);
        })();
    }

    function init() {
        var page = document.querySelector('.m2-page');
        if (!page || page.getAttribute('data-m2-ready') === '1') return;
        page.setAttribute('data-m2-ready', '1');
        page.classList.add('is-js');

        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var header = page.querySelector('[data-header]');
        var nav = page.querySelector('#m2-nav');
        var burger = page.querySelector('[data-menu-toggle]');
        var topBtn = page.querySelector('[data-top]');
        var themeBtn = page.querySelector('[data-theme-toggle]');
        var fabs = page.querySelector('.m2-fabs');

        /* --- service tabs: fade the edge that still has more tabs behind it --- */
        page.querySelectorAll('.m2-tabs').forEach(function (bar) {
            function paintFade() {
                var max = bar.scrollWidth - bar.clientWidth;
                if (max <= 2) { bar.style.setProperty('--fade-l', '1'); bar.style.setProperty('--fade-r', '1'); return; }
                var pos = Math.abs(bar.scrollLeft);
                var rtl = window.getComputedStyle(bar).direction === 'rtl';
                var moreLeft = rtl ? pos < max - 2 : bar.scrollLeft > 2;
                var moreRight = rtl ? pos > 2 : bar.scrollLeft < max - 2;
                bar.style.setProperty('--fade-l', moreLeft ? '0' : '1');
                bar.style.setProperty('--fade-r', moreRight ? '0' : '1');
            }
            bar.addEventListener('scroll', paintFade, { passive: true });
            window.addEventListener('resize', paintFade);
            paintFade();
        });

        /* --- light / dark toggle --- */
        if (themeBtn) {
            var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
            function effective() {
                var attr = document.documentElement.getAttribute('data-theme');
                if (attr === 'dark' || attr === 'light') return attr;
                return mq && mq.matches ? 'dark' : 'light';
            }
            function paint() {
                var mode = effective();
                themeBtn.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
                themeBtn.setAttribute('aria-label', mode === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي');
            }
            themeBtn.addEventListener('click', function () {
                var next = effective() === 'dark' ? 'light' : 'dark';
                document.documentElement.setAttribute('data-theme', next);
                try { window.localStorage.setItem(THEME_KEY, next); } catch (e) {}
                paint();
            });
            if (mq) {
                var onChange = function () { if (!storedTheme()) paint(); };
                if (mq.addEventListener) mq.addEventListener('change', onChange);
                else if (mq.addListener) mq.addListener(onChange);
            }
            paint();
        }

        /* --- header state + back to top visibility --- */
        function onScroll() {
            var y = window.scrollY || document.documentElement.scrollTop || 0;
            if (header) header.classList.toggle('is-scrolled', y > 12);
            if (topBtn) topBtn.classList.toggle('is-visible', y > 700);
            if (fabs) fabs.classList.toggle('is-visible', y > 480);
        }
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();

        /* --- parallax pattern layers: transform fallback where background-attachment:fixed is not used --- */
        var pxEls = page.querySelectorAll('.m2-px, .m2-bgphoto');
        function isFixedLayer(el) {
            return window.getComputedStyle(el).backgroundAttachment === 'fixed';
        }
        function updateParallax() {
            var vh = window.innerHeight || 800;
            pxEls.forEach(function (el) {
                if (isFixedLayer(el)) return;
                var host = el.parentElement;
                if (!host) return;
                var r = host.getBoundingClientRect();
                if (r.bottom < -240 || r.top > vh + 240) return;
                var delta = ((r.top + r.height / 2) - vh / 2) / vh;
                el.style.setProperty('--m2-px', (delta * 70).toFixed(1) + 'px');
            });
        }
        if (!reduce && pxEls.length) {
            var pxTick = false;
            var onPx = function () {
                if (pxTick) return;
                pxTick = true;
                requestAnimationFrame(function () { pxTick = false; updateParallax(); });
            };
            window.addEventListener('scroll', onPx, { passive: true });
            window.addEventListener('resize', onPx);
            updateParallax();
        }

        /* --- mobile menu --- */
        function setMenu(open) {
            if (!nav || !burger) return;
            if (open && header) nav.style.top = Math.round(header.getBoundingClientRect().bottom) + 'px';
            nav.classList.toggle('is-open', open);
            burger.setAttribute('aria-expanded', open ? 'true' : 'false');
            burger.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
            document.documentElement.classList.toggle('m2-menu-open', open);
        }
        if (burger) burger.addEventListener('click', function () {
            setMenu(!nav.classList.contains('is-open'));
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') setMenu(false);
        });

        /* --- in-page links: close menu, scroll with header offset --- */
        page.addEventListener('click', function (e) {
            var link = e.target.closest ? e.target.closest('a[href^="#"]') : null;
            if (!link) return;
            var id = link.getAttribute('href');
            if (!id || id === '#') return;
            var target = page.querySelector(id);
            if (!target) return;
            e.preventDefault();
            setMenu(false);
            target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
            if (history.replaceState) history.replaceState(null, '', id);
        });

        /* --- scroll reveal --- */
        var reveals = page.querySelectorAll('[data-reveal]');
        if ('IntersectionObserver' in window && !reduce) {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add('is-in');
                    io.unobserve(entry.target);
                });
            }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
            reveals.forEach(function (el, i) {
                el.style.transitionDelay = (i % 4) * 70 + 'ms';
                io.observe(el);
            });
            /* safety net: anything already in view is shown even if the observer never reports */
            window.setTimeout(function () {
                reveals.forEach(function (el) {
                    var r = el.getBoundingClientRect();
                    if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-in');
                });
            }, 1200);
        } else {
            reveals.forEach(function (el) { el.classList.add('is-in'); });
        }

        /* --- service tabs --- */
        var tabButtons = page.querySelectorAll('.m2-tab');
        var cards = page.querySelectorAll('.m2-service');
        tabButtons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                var cat = btn.getAttribute('data-cat');
                tabButtons.forEach(function (b) {
                    b.classList.remove('is-active');
                    b.setAttribute('aria-pressed', 'false');
                });
                btn.classList.add('is-active');
                btn.setAttribute('aria-pressed', 'true');
                cards.forEach(function (card) {
                    var show = cat === 'كل الخدمات' || card.getAttribute('data-cat') === cat;
                    card.classList.toggle('is-hidden', !show);
                });
            });
        });

        /* --- service expand --- */
        page.querySelectorAll('[data-service-toggle]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var card = btn.closest('.m2-service');
                var open = card.classList.toggle('is-open');
                btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
        });

        /* --- doctor cards: tap / click to reveal, tap again or elsewhere to close --- */
        var docs = page.querySelectorAll('[data-doc]');
        function closeDocs(except) {
            docs.forEach(function (d) {
                if (d === except) return;
                d.classList.remove('is-open');
                d.setAttribute('aria-expanded', 'false');
            });
        }
        docs.forEach(function (doc) {
            doc.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = !doc.classList.contains('is-open');
                closeDocs(doc);
                doc.classList.toggle('is-open', open);
                doc.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
        });
        document.addEventListener('click', function (e) {
            var inside = e.target.closest ? e.target.closest('[data-doc]') : null;
            if (!inside) closeDocs(null);
        });

        /* --- today's hours --- */
        var today = new Date().getDay();
        page.querySelectorAll('[data-hours] .m2-hours-row').forEach(function (row) {
            if (Number(row.getAttribute('data-day')) === today) row.classList.add('is-today');
        });

        /* --- back to top --- */
        if (topBtn) topBtn.addEventListener('click', function () {
            var top = page.querySelector('#top') || page;
            top.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        });

        /* --- current section in the nav --- */
        var sections = page.querySelectorAll('main section[id]');
        var navLinks = page.querySelectorAll('.m2-nav a[href^="#"]');
        if ('IntersectionObserver' in window && sections.length) {
            var spy = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    var id = '#' + entry.target.id;
                    navLinks.forEach(function (a) {
                        a.classList.toggle('is-current', a.getAttribute('href') === id);
                    });
                });
            }, { rootMargin: '-45% 0px -50% 0px' });
            sections.forEach(function (s) { spy.observe(s); });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { whenPage(init); });
    } else {
        whenPage(init);
    }
    window.mai2Init = function () { whenPage(init); };
})();
