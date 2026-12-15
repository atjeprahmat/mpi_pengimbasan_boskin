/**
 * Galeri karya MPI: pencarian, filter (kelas, jenis, mapel, sekolah), tampilkan bertahap.
 * Data disimpan sementara di browser agar galeri langsung tampil saat dibuka lagi,
 * lalu diperbarui dari Spreadsheet di belakang layar.
 */
(function () {
    const { api, el, icon, safeUrl, kelasLabel, JENIS } = window.MPI;
    const PAGE = 12;
    const CACHE = 'galeri-mpi-v1';
    const PARAMS = { q: 'q', kelas: 'kelas', jenis: 'jenis', mapel: 'mapel', sekolah: 'sekolah' };

    const $ = (id) => document.getElementById(id);
    const state = { q: '', kelas: '', jenis: '', mapel: '', sekolah: '', limit: PAGE };
    let items = [];

    const normalize = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

    function readUrl() {
        const url = new URLSearchParams(location.search);
        for (const key in PARAMS) state[key] = url.get(PARAMS[key]) || '';
    }

    function writeUrl() {
        const url = new URL(location.href);
        for (const key in PARAMS) {
            if (state[key]) url.searchParams.set(PARAMS[key], state[key]);
            else url.searchParams.delete(PARAMS[key]);
        }
        history.replaceState(null, '', url);
    }

    function matches(item, except) {
        const words = normalize(state.q).split(/\s+/).filter(Boolean);
        return (
            words.every((w) => item._text.includes(w)) &&
            (except === 'kelas' || !state.kelas || item.kelas === state.kelas || item.kelas === 'Semua') &&
            (except === 'jenis' || !state.jenis || item.jenis === state.jenis) &&
            (except === 'mapel' || !state.mapel || item.mapel === state.mapel) &&
            (except === 'sekolah' || !state.sekolah || item.sekolah === state.sekolah)
        );
    }

    function fillSelect(select, values, allLabel, current) {
        const sorted = [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'id'));
        select.replaceChildren(el('option', { value: '', text: allLabel }), ...sorted.map((v) => el('option', { value: v, text: v })));
        select.value = sorted.includes(current) ? current : '';
    }

    function setData(list) {
        items = list.map((item) => Object.assign({}, item, {
            _text: normalize([item.judul, item.deskripsi, item.nama, item.sekolah, item.mapel, item.jenis].join(' ')),
        }));
        fillSelect($('f-mapel'), items.map((i) => i.mapel), 'Semua Mata Pelajaran', state.mapel);
        fillSelect($('f-sekolah'), items.map((i) => i.sekolah), 'Semua Sekolah', state.sekolah);
        state.mapel = $('f-mapel').value;
        state.sekolah = $('f-sekolah').value;

        $('stat-karya').textContent = items.length;
        $('stat-guru').textContent = new Set(items.map((i) => normalize(i.nama))).size;
        $('stat-sekolah').textContent = new Set(items.map((i) => normalize(i.sekolah))).size;
        render();
    }

    function card(item, index) {
        const jenis = JENIS[item.jenis] || JENIS.Interaktif;
        const url = safeUrl(item.url);
        return el('li', { class: 'card-enter', style: '--i:' + Math.min(index, 12) }, [
            el('article', { class: 'card mpi ' + jenis.cls }, [
                el('div', { class: 'mpi-banner' }, [
                    el('span', { class: 'mpi-badge' }, [icon(jenis.icon), item.jenis]),
                    el('span', { class: 'mpi-mark', 'aria-hidden': 'true' }, [icon(jenis.icon)]),
                    el('span', { class: 'icon mpi-watermark', 'aria-hidden': 'true', text: jenis.icon }),
                ]),
                el('div', { class: 'mpi-body' }, [
                    el('p', { class: 'mpi-meta', text: kelasLabel(item.kelas) + ' • ' + item.mapel }),
                    el('h3', { class: 'mpi-title', text: item.judul }),
                    el('p', { class: 'mpi-author' }, [icon('person'), el('span', {}, [el('span', { class: 'sr-only', text: 'Oleh: ' }), item.nama + ' · ' + item.sekolah])]),
                    item.deskripsi ? el('p', { class: 'mpi-desc', text: item.deskripsi }) : null,
                ]),
                el('div', { class: 'mpi-foot' }, [
                    url
                        ? el('a', { class: 'btn btn-primary btn-block', href: url, target: '_blank', rel: 'noopener noreferrer' }, [
                              icon('play_circle', 'fill'), 'Mulai Belajar', el('span', { class: 'sr-only', text: ' ' + item.judul + ' (tab baru)' }),
                          ])
                        : el('span', { class: 'btn btn-secondary btn-block', 'aria-disabled': 'true', text: 'Tautan tidak tersedia' }),
                ]),
            ]),
        ]);
    }

    function render() {
        const found = items.filter((i) => matches(i));
        const shown = found.slice(0, state.limit);

        document.querySelectorAll('[data-kelas]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kelas === state.kelas)));
        document.querySelectorAll('[data-jenis]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.jenis === state.jenis));
            const count = items.filter((i) => matches(i, 'jenis') && (!b.dataset.jenis || i.jenis === b.dataset.jenis)).length;
            b.querySelector('.count').textContent = count;
        });

        $('list').replaceChildren(...shown.map(card));
        $('list').hidden = !found.length;
        $('empty').hidden = found.length > 0 || !items.length;
        $('none').hidden = items.length > 0;

        $('result').replaceChildren('Menampilkan ', el('strong', { text: String(shown.length) }), found.length > shown.length ? ' dari ' + found.length : '', ' karya');
        const dirty = state.q || state.kelas || state.jenis || state.mapel || state.sekolah;
        $('reset').hidden = !dirty;

        const rest = found.length - shown.length;
        $('more').hidden = rest <= 0;
        if (rest > 0) {
            $('more-text').textContent = shown.length + ' dari ' + found.length + ' karya ditampilkan';
            $('more-bar').style.width = (shown.length / found.length) * 100 + '%';
            $('more-btn-text').textContent = 'Tampilkan ' + Math.min(rest, PAGE) + ' karya lagi';
        }
        writeUrl();
    }

    function update(change) {
        Object.assign(state, change, { limit: PAGE });
        render();
    }

    function showError(message) {
        $('loading').hidden = true;
        $('error').hidden = false;
        $('error-text').textContent = message;
    }

    async function load() {
        $('error').hidden = true;
        let cached = null;
        try {
            cached = JSON.parse(localStorage.getItem(CACHE));
        } catch (e) {}
        if (cached && !api.demo) {
            $('loading').hidden = true;
            setData(cached);
        }
        try {
            const list = await api.list();
            try {
                if (!api.demo) localStorage.setItem(CACHE, JSON.stringify(list));
            } catch (e) {}
            $('loading').hidden = true;
            setData(list);
        } catch (e) {
            if (!cached) showError(e.message);
        }
    }

    function init() {
        window.MPI.demoBanner();
        readUrl();
        $('q').value = state.q;

        let timer;
        $('q').addEventListener('input', (e) => {
            clearTimeout(timer);
            timer = setTimeout(() => update({ q: e.target.value.trim() }), 150);
        });
        document.querySelectorAll('[data-kelas]').forEach((b) => b.addEventListener('click', () => update({ kelas: b.dataset.kelas })));
        document.querySelectorAll('[data-jenis]').forEach((b) =>
            b.addEventListener('click', () => update({ jenis: state.jenis === b.dataset.jenis ? '' : b.dataset.jenis })),
        );
        $('f-mapel').addEventListener('change', (e) => update({ mapel: e.target.value }));
        $('f-sekolah').addEventListener('change', (e) => update({ sekolah: e.target.value }));
        const reset = () => {
            $('q').value = '';
            $('f-mapel').value = '';
            $('f-sekolah').value = '';
            update({ q: '', kelas: '', jenis: '', mapel: '', sekolah: '' });
        };
        $('reset').addEventListener('click', reset);
        $('empty-reset').addEventListener('click', reset);
        $('more-btn').addEventListener('click', () => {
            state.limit += PAGE;
            render();
        });
        $('retry').addEventListener('click', () => {
            $('loading').hidden = false;
            load();
        });
        load();
    }

    init();
})();
