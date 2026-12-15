/*
 * Slide materi: tombol, keyboard / clicker presentasi, geser (PID & HP),
 * layar penuh, daftar slide, dan nomor slide di URL (#12 atau #bab-3).
 */
(function () {
    'use strict';

    var deck = document.getElementById('deck');
    var stage = document.getElementById('stage');
    var slides = Array.prototype.slice.call(stage.querySelectorAll('.slide'));
    var total = slides.length;
    var btnPrev = document.getElementById('btn-prev');
    var btnNext = document.getElementById('btn-next');
    var btnFs = document.getElementById('btn-fs');
    var btnToc = document.getElementById('btn-toc');
    var toc = document.getElementById('toc');
    var tocList = document.getElementById('toc-list');
    var chapterEl = document.getElementById('deck-chapter');
    var countEl = document.getElementById('deck-count');
    var announce = document.getElementById('announce');
    var progress = document.getElementById('progress');

    var BAB_NAMA = { 0: 'Pembuka', 6: 'Penutup' };
    var current = -1;

    // ---------- Kumpulkan bab ----------
    var chapters = [];
    slides.forEach(function (s, i) {
        var bab = s.getAttribute('data-bab');
        var last = chapters[chapters.length - 1];
        if (!last || last.bab !== bab) {
            var name = BAB_NAMA[bab] || ('Bab ' + bab + ' · ' + s.getAttribute('data-title'));
            last = { bab: bab, name: name, start: i, slides: [] };
            chapters.push(last);
        }
        last.slides.push(i);
        s.setAttribute('role', 'group');
        s.setAttribute('aria-roledescription', 'slide');
        s.setAttribute('aria-label', (i + 1) + ' dari ' + total + ': ' + s.getAttribute('data-title'));
        s.hidden = true;
    });

    function chapterOf(i) {
        for (var c = chapters.length - 1; c >= 0; c--) {
            if (i >= chapters[c].start) return chapters[c];
        }
        return chapters[0];
    }

    // ---------- Progres per bab ----------
    var segs = chapters.map(function (c) {
        var seg = document.createElement('span');
        seg.setAttribute('data-bab', c.bab);
        seg.style.flexGrow = c.slides.length;
        seg.appendChild(document.createElement('i'));
        progress.appendChild(seg);
        return seg;
    });

    // ---------- Daftar slide ----------
    var tocButtons = [];
    chapters.forEach(function (c) {
        var group = document.createElement('section');
        group.className = 'toc-group';
        group.setAttribute('data-bab', c.bab);
        var h = document.createElement('h3');
        h.textContent = c.name;
        var ol = document.createElement('ol');
        c.slides.forEach(function (i) {
            var li = document.createElement('li');
            var b = document.createElement('button');
            b.type = 'button';
            var n = document.createElement('span');
            n.className = 'n';
            n.textContent = i + 1;
            var t = document.createElement('span');
            t.textContent = slides[i].getAttribute('data-title');
            b.appendChild(n);
            b.appendChild(t);
            b.addEventListener('click', function () {
                closeToc();
                go(i);
            });
            tocButtons[i] = b;
            li.appendChild(b);
            ol.appendChild(li);
        });
        group.appendChild(h);
        group.appendChild(ol);
        tocList.appendChild(group);
    });

    // ---------- Pindah slide ----------
    function go(i, opts) {
        opts = opts || {};
        i = Math.max(0, Math.min(total - 1, i));
        if (i === current) return;
        var dir = i > current ? 'enter-next' : 'enter-prev';
        if (current >= 0) slides[current].hidden = true;
        var s = slides[i];
        s.hidden = false;
        s.scrollTop = 0;
        s.classList.remove('enter-next', 'enter-prev');
        if (current >= 0) {
            void s.offsetWidth; // ulang animasi
            s.classList.add(dir);
        }
        current = i;

        var c = chapterOf(i);
        deck.setAttribute('data-bab', c.bab);
        chapterEl.textContent = c.name;
        countEl.textContent = (i + 1) + ' / ' + total;
        btnPrev.disabled = i === 0;
        btnNext.disabled = i === total - 1;

        segs.forEach(function (seg, k) {
            var ch = chapters[k];
            var done = i < ch.start ? 0 : Math.min(1, (i - ch.start + 1) / ch.slides.length);
            seg.style.setProperty('--fill', done);
        });
        tocButtons.forEach(function (b, k) {
            if (k === i) b.setAttribute('aria-current', 'true');
            else b.removeAttribute('aria-current');
        });

        if (!opts.silent) {
            announce.textContent = 'Slide ' + (i + 1) + ' dari ' + total + ': ' + s.getAttribute('data-title');
        }
        if (!opts.noHash) {
            var hash = '#' + (i + 1);
            if (location.hash !== hash) history.replaceState(null, '', hash);
        }
    }

    function next() { go(current + 1); }
    function prev() { go(current - 1); }

    function fromHash() {
        var h = decodeURIComponent(location.hash.slice(1));
        var m = /^bab-?(\d+)$/i.exec(h);
        if (m) {
            var c = chapters.filter(function (x) { return x.bab === m[1]; })[0];
            return c ? c.start : 0;
        }
        var n = parseInt(h, 10);
        return n >= 1 && n <= total ? n - 1 : 0;
    }

    btnPrev.addEventListener('click', prev);
    btnNext.addEventListener('click', next);

    stage.addEventListener('click', function (e) {
        var b = e.target.closest('[data-go-bab]');
        if (!b) return;
        var c = chapters.filter(function (x) { return x.bab === b.getAttribute('data-go-bab'); })[0];
        if (c) go(c.start);
    });

    window.addEventListener('hashchange', function () {
        var i = fromHash();
        go(i, { noHash: true });
        // Rapikan alamat bila nomor yang diketik tidak valid (mis. #999 → #1).
        if (location.hash !== '#' + (i + 1)) history.replaceState(null, '', '#' + (i + 1));
    });

    // ---------- Keyboard & clicker presentasi ----------
    document.addEventListener('keydown', function (e) {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        if (toc.open) return;
        var t = e.target;
        var tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
        var onControl = tag === 'BUTTON' || tag === 'A';

        switch (e.key) {
            case 'ArrowRight':
            case 'PageDown':
                e.preventDefault(); next(); break;
            case 'ArrowLeft':
            case 'PageUp':
                e.preventDefault(); prev(); break;
            case ' ':
                if (onControl) return;
                e.preventDefault();
                if (e.shiftKey) prev(); else next();
                break;
            case 'Home':
                e.preventDefault(); go(0); break;
            case 'End':
                e.preventDefault(); go(total - 1); break;
            case 'f':
            case 'F':
                toggleFs(); break;
            case 't':
            case 'T':
                openToc(); break;
        }
    });

    // ---------- Geser (sentuh & pena) ----------
    var sx = 0, sy = 0, st = 0, tracking = false;

    stage.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' || !e.isPrimary) return;
        if (e.target.closest('.sb-wrap')) return; // tabel yang bisa digulir ke samping
        tracking = true;
        sx = e.clientX; sy = e.clientY; st = Date.now();
    });

    stage.addEventListener('pointerup', function (e) {
        if (!tracking || !e.isPrimary) return;
        tracking = false;
        var dx = e.clientX - sx;
        var dy = e.clientY - sy;
        if (Date.now() - st > 800) return;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        if (dx < 0) next(); else prev();
    });

    stage.addEventListener('pointercancel', function () { tracking = false; });

    // ---------- Layar penuh ----------
    var fsApi = !!(deck.requestFullscreen || deck.webkitRequestFullscreen);

    function isFs() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement) || deck.classList.contains('is-fs');
    }

    function syncFs() {
        var on = isFs();
        btnFs.querySelector('.icon').textContent = on ? 'fullscreen_exit' : 'fullscreen';
        btnFs.querySelector('.hide-sm').textContent = on ? 'Keluar layar penuh' : 'Layar penuh';
        btnFs.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function toggleFs() {
        if (fsApi) {
            if (document.fullscreenElement || document.webkitFullscreenElement) {
                (document.exitFullscreen || document.webkitExitFullscreen).call(document);
            } else {
                var req = deck.requestFullscreen || deck.webkitRequestFullscreen;
                var p = req.call(deck);
                if (p && p.catch) p.catch(function () { deck.classList.toggle('is-fs'); syncFs(); });
            }
        } else {
            deck.classList.toggle('is-fs');
            syncFs();
        }
    }

    btnFs.addEventListener('click', toggleFs);
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && deck.classList.contains('is-fs') && !toc.open) {
            deck.classList.remove('is-fs');
            syncFs();
        }
    });

    // Dialog harus berada di dalam elemen layar penuh agar tetap terlihat.
    document.addEventListener('fullscreenchange', function () {
        var host = document.fullscreenElement === deck ? deck : document.body;
        if (toc.parentNode !== host) host.appendChild(toc);
    });

    // ---------- Dialog daftar slide ----------
    function openToc() {
        if (toc.open) return;
        toc.showModal();
        var cur = tocButtons[current];
        if (cur) {
            cur.focus();
            cur.scrollIntoView({ block: 'center' });
        }
    }

    function closeToc() {
        if (toc.open) toc.close();
    }

    btnToc.addEventListener('click', openToc);
    toc.addEventListener('click', function (e) {
        if (e.target === toc || e.target.closest('[data-close]')) closeToc();
    });
    toc.addEventListener('close', function () { btnToc.focus(); });

    // ---------- Tab Storyboard | Prompt ----------
    stage.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sp]');
        if (!b) return;
        var slide = b.closest('.slide');
        slide.querySelectorAll('[data-sp]').forEach(function (x) {
            x.setAttribute('aria-pressed', String(x === b));
        });
        slide.querySelectorAll('[data-panel]').forEach(function (p) {
            p.hidden = p.getAttribute('data-panel') !== b.getAttribute('data-sp');
        });
    });

    // ---------- Salin prompt ----------
    stage.addEventListener('click', function (e) {
        var b = e.target.closest('.copy');
        if (!b) return;
        // Pertahankan baris baru (prompt storyboard per scene), rapikan spasi di tiap baris.
        var text = b.closest('.prompt').querySelector('.prompt-body').textContent
            .split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
            .filter(Boolean).join('\n');
        var label = b.querySelector('span:last-child');
        function done(ok) {
            label.textContent = ok ? 'Tersalin' : 'Gagal menyalin';
            b.querySelector('.icon').textContent = ok ? 'check' : 'content_copy';
            setTimeout(function () {
                label.textContent = 'Salin';
                b.querySelector('.icon').textContent = 'content_copy';
            }, 2000);
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
        } else {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
            ta.remove();
            done(ok);
        }
    });

    // ---------- QR alamat situs (slide pembuka) ----------
    // Dibuat dari alamat yang sedang dibuka, jadi selalu cocok dengan situs Netlify.
    (function () {
        var box = document.getElementById('site-qr');
        var holder = document.getElementById('site-qr-code');
        if (!box || !holder || typeof window.qrcode !== 'function' || !/^https?:$/.test(location.protocol)) return;
        var url = location.origin + '/';
        var qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        var n = qr.getModuleCount();
        var q = 4; // zona tenang
        var d = '';
        for (var r = 0; r < n; r++) {
            for (var c = 0; c < n; c++) {
                if (qr.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
            }
        }
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', (-q) + ' ' + (-q) + ' ' + (n + q * 2) + ' ' + (n + q * 2));
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Kode QR menuju ' + url);
        svg.setAttribute('shape-rendering', 'crispEdges');
        var bg = document.createElementNS(NS, 'rect');
        bg.setAttribute('x', -q); bg.setAttribute('y', -q);
        bg.setAttribute('width', n + q * 2); bg.setAttribute('height', n + q * 2);
        bg.setAttribute('fill', '#fff');
        var path = document.createElementNS(NS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', '#0f172a');
        svg.appendChild(bg);
        svg.appendChild(path);
        holder.appendChild(svg);
        document.getElementById('site-qr-host').textContent = location.host;
        box.hidden = false;
    })();

    // ---------- Mulai ----------
    syncFs();
    go(fromHash(), { silent: true });
})();
