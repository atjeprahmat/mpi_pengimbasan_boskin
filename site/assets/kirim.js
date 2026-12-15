/**
 * Formulir kirim karya: validasi di browser, ringkasan kesalahan, lalu kirim ke Apps Script.
 * Nama, sekolah, dan kode akses diingat di browser agar guru yang mengirim
 * beberapa karya tidak perlu mengetik ulang.
 */
(function () {
    const { api, el } = window.MPI;
    const $ = (id) => document.getElementById(id);
    const form = $('form');
    const REMEMBER = ['code', 'nama', 'sekolah'];
    const STORE = 'kirim-mpi-v1';
    const HTTPS = /^https:\/\/[^\s/$.?#][^\s]*$/i;
    const LINKS = ['url', 'storyboard'];

    const RULES = {
        code: { label: 'Kode akses', check: (v) => v.length >= 4 || 'Kode akses wajib diisi.' },
        nama: { label: 'Nama', check: (v) => v.length >= 3 || 'Nama lengkap wajib diisi.' },
        sekolah: { label: 'Asal sekolah', check: (v) => v.length >= 3 || 'Asal sekolah wajib diisi.' },
        judul: { label: 'Judul', check: (v) => v.length >= 3 || 'Judul MPI wajib diisi.' },
        mapel: { label: 'Mata pelajaran', check: (v) => v.length >= 2 || 'Mata pelajaran wajib diisi.' },
        kelas: { label: 'Kelas', check: (v) => !!v || 'Pilih kelas.' },
        jenis: { label: 'Jenis MPI', check: (v) => !!v || 'Pilih jenis MPI.' },
        url: {
            label: 'Link MPI',
            check: (v) => (!v ? 'Link MPI wajib diisi.' : HTTPS.test(v) || 'Link harus diawali https:// (salin dari address bar browser).'),
        },
        storyboard: {
            label: 'Link storyboard',
            check: (v) => (!v ? 'Link storyboard wajib diisi.' : HTTPS.test(v) || 'Link storyboard harus diawali https:// (salin dari tombol Bagikan).'),
        },
    };

    const value = (name) => {
        const field = form.elements[name];
        return String((field && field.value) || '').trim();
    };

    /** Elemen yang diberi tanda error: input biasa, atau kelompok radio. */
    const target = (name) => (name === 'kelas' || name === 'jenis' ? $(name) : form.elements[name]);

    function setError(name, message) {
        const node = target(name);
        const id = name + '-error';
        let box = $(id);
        if (!message) {
            node.removeAttribute('aria-invalid');
            if (box) box.remove();
            const describedBy = (node.getAttribute('aria-describedby') || '').replace(id, '').trim();
            describedBy ? node.setAttribute('aria-describedby', describedBy) : node.removeAttribute('aria-describedby');
            return;
        }
        node.setAttribute('aria-invalid', 'true');
        if (!box) {
            box = el('p', { id: id, class: 'field-error' }, [window.MPI.icon('error'), el('span')]);
            (node.closest('.input-action') || node).after(box);
            node.setAttribute('aria-describedby', ((node.getAttribute('aria-describedby') || '') + ' ' + id).trim());
        }
        box.lastChild.textContent = message;
    }

    function validate(name) {
        const result = RULES[name].check(value(name));
        setError(name, result === true ? '' : result);
        return result === true ? null : { name, message: result };
    }

    function showSummary(errors) {
        $('summary-list').replaceChildren(
            ...errors.map((e) => el('li', {}, [el('a', { href: '#' + (e.name === 'kelas' || e.name === 'jenis' ? form.elements[e.name][0].id || e.name : e.name), text: e.message, onclick: (ev) => {
                ev.preventDefault();
                (e.name === 'kelas' || e.name === 'jenis' ? form.elements[e.name][0] : form.elements[e.name]).focus();
            } })])),
        );
        $('summary').hidden = false;
        $('summary').focus();
    }

    function serverError(message) {
        if (/sudah pernah dikirim/i.test(message)) {
            message += ' Jika Anda baru saja mengirimnya, karya sudah diterima dan sedang menunggu persetujuan pemateri.';
        }
        $('summary-list').replaceChildren(el('li', { text: message }));
        $('summary').hidden = false;
        $('summary').focus();
        if (/kode akses/i.test(message)) setError('code', message);
    }

    async function submit(event) {
        event.preventDefault();
        const errors = Object.keys(RULES).map(validate).filter(Boolean);
        if (errors.length) return showSummary(errors);
        $('summary').hidden = true;

        const data = {};
        ['nama', 'sekolah', 'judul', 'mapel', 'kelas', 'jenis', 'url', 'storyboard', 'deskripsi'].forEach((k) => (data[k] = value(k)));

        $('submit').disabled = true;
        $('submit-text').textContent = 'Mengirim…';
        try {
            await api.post({ action: 'submit', code: value('code'), data });
            try {
                localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(REMEMBER.map((k) => [k, value(k)]))));
            } catch (e) {}
            $('done-title').textContent = '“' + data.judul + '”';
            form.hidden = true;
            $('done').hidden = false;
            $('done').focus();
            window.scrollTo({ top: 0 });
        } catch (e) {
            serverError(e.message);
        } finally {
            $('submit').disabled = false;
            $('submit-text').textContent = 'Kirim karya';
        }
    }

    function again() {
        ['judul', 'mapel', 'url', 'storyboard', 'deskripsi'].forEach((k) => (form.elements[k].value = ''));
        form.querySelectorAll('input[type=radio]').forEach((r) => (r.checked = false));
        updateUrlTest();
        updateCounter();
        $('done').hidden = true;
        form.hidden = false;
        form.elements.judul.focus();
    }

    /** Tempelan tanpa awalan (mis. "www.canva.com/...") otomatis diberi https://. */
    function normalizeUrl() {
        LINKS.forEach((name) => {
            const field = form.elements[name];
            const v = field.value.trim();
            if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s/]+\.[^\s/]{2,}/.test(v)) {
                field.value = 'https://' + v.replace(/^\/+/, '');
            } else if (v !== field.value) {
                field.value = v;
            }
        });
        updateUrlTest();
    }

    /** Peringatan (tidak menghalangi) bila yang ditempel adalah link edit, bukan link tampilan. */
    const EDIT_LINKS = /canva\.com\/design\/[^?#]*\/edit|docs\.google\.com\/[^?#]*\/edit|sites\.google\.com\/d\/|app\.genial\.ly\/editor|view\.genial\.ly\/[^?#]*\/edit/i;

    function updateUrlWarning() {
        $('url-warn').hidden = !EDIT_LINKS.test(value('url'));
    }

    /** Tombol "Cek link" aktif hanya bila link valid. */
    function updateUrlTest() {
        updateUrlWarning();
        LINKS.forEach((name) => {
            const link = $(name + '-test');
            if (RULES[name].check(value(name)) === true) {
                link.href = value(name);
                link.removeAttribute('aria-disabled');
            } else {
                link.removeAttribute('href');
                link.setAttribute('aria-disabled', 'true');
            }
        });
    }

    function updateCounter() {
        $('deskripsi-count').textContent = value('deskripsi').length + ' / 500';
    }

    async function fillSuggestions() {
        try {
            const items = await api.list();
            const fill = (id, key) =>
                $(id).replaceChildren(...[...new Set(items.map((i) => i[key]))].sort().map((v) => el('option', { value: v })));
            fill('list-sekolah', 'sekolah');
            fill('list-mapel', 'mapel');
        } catch (e) {}
    }

    function init() {
        window.MPI.demoBanner();
        try {
            const saved = JSON.parse(localStorage.getItem(STORE)) || {};
            REMEMBER.forEach((k) => saved[k] && (form.elements[k].value = saved[k]));
        } catch (e) {}

        // Validasi saat kolom ditinggalkan; error hilang begitu diperbaiki.
        Object.keys(RULES).forEach((name) => {
            const fields = name === 'kelas' || name === 'jenis' ? [...form.elements[name]] : [form.elements[name]];
            fields.forEach((f) => {
                f.addEventListener('blur', () => value(name) && validate(name));
                f.addEventListener(f.type === 'radio' ? 'change' : 'input', () => f.closest('form') && target(name).hasAttribute('aria-invalid') && validate(name));
            });
        });
        form.elements.code.addEventListener('input', (e) => (e.target.value = e.target.value.toUpperCase()));
        LINKS.forEach((name) => {
            form.elements[name].addEventListener('input', updateUrlTest);
            // Normalisasi dulu, baru validasi saat kolom ditinggalkan / form dikirim.
            form.elements[name].addEventListener('blur', normalizeUrl, true);
        });
        form.addEventListener('submit', normalizeUrl, true);
        form.elements.deskripsi.addEventListener('input', updateCounter);
        form.addEventListener('submit', submit);
        $('again').addEventListener('click', again);
        updateUrlTest();
        fillSuggestions();
    }

    init();
})();
