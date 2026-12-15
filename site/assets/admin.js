/**
 * Halaman admin: login dengan kata sandi (token disimpan di sessionStorage,
 * hilang saat tab ditutup), lalu setujui / tolak / hapus karya.
 */
(function () {
    const { api, el, icon, safeUrl, kelasLabel, JENIS } = window.MPI;
    const $ = (id) => document.getElementById(id);
    const TOKEN = 'admin-mpi-token';
    const LABEL = { menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' };
    const PILL = { menunggu: 'pill-warning', disetujui: 'pill-success', ditolak: 'pill-danger' };

    let items = [];
    let tab = 'menunggu';
    let q = '';
    let toastTimer;
    let loading = false;

    function token() {
        try {
            const t = JSON.parse(sessionStorage.getItem(TOKEN));
            return t && t.exp > Date.now() ? t.token : null;
        } catch (e) {
            return null;
        }
    }

    function view(name) {
        $('login-view').hidden = name !== 'login';
        $('admin-view').hidden = name !== 'admin';
        $('session').hidden = name !== 'admin';
    }

    function toast(message, type) {
        const box = $('toast');
        box.className = 'toast alert alert-' + (type || 'success');
        box.replaceChildren(icon(type === 'error' ? 'error' : 'check_circle'), el('span', { text: message }));
        box.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => (box.hidden = true), 4000);
    }

    /** Semua panggilan admin lewat sini: sesi habis → kembali ke login. */
    async function call(body) {
        try {
            return await api.post(Object.assign({ token: token() }, body));
        } catch (e) {
            if (e.auth) {
                logout('Sesi berakhir. Silakan login lagi.');
                throw new Error('');
            }
            throw e;
        }
    }

    async function login(event) {
        event.preventDefault();
        const password = $('password').value;
        if (!password) return showLoginError('Kata sandi wajib diisi.');
        $('login-btn').disabled = true;
        $('login-text').textContent = 'Memeriksa…';
        try {
            const res = await api.post({ action: 'login', password });
            sessionStorage.setItem(TOKEN, JSON.stringify({ token: res.token, exp: res.exp }));
            $('password').value = '';
            $('login-error').hidden = true;
            start();
        } catch (e) {
            showLoginError(e.message);
        } finally {
            $('login-btn').disabled = false;
            $('login-text').textContent = 'Masuk';
        }
    }

    function showLoginError(message) {
        $('login-error').hidden = false;
        $('login-error-text').textContent = message;
        $('password').setAttribute('aria-invalid', 'true');
        $('password').focus();
    }

    function logout(message) {
        sessionStorage.removeItem(TOKEN);
        items = [];
        view('login');
        if (message) showLoginError(message);
        else $('password').focus();
    }

    /** silent: muat ulang otomatis di latar, tanpa toast bila gagal. */
    async function load(silent) {
        if (loading) return;
        loading = true;
        $('admin-loading').hidden = !!items.length;
        $('refresh').disabled = true;
        try {
            const res = await call({ action: 'admin_list' });
            items = res.items.reverse(); // terbaru dulu
            $('updated').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            render();
        } catch (e) {
            if (e.message && silent !== true) toast(e.message, 'error');
        } finally {
            loading = false;
            $('admin-loading').hidden = true;
            $('refresh').disabled = false;
        }
    }

    function start() {
        view('admin');
        load();
    }

    function filtered() {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        return items.filter((i) => {
            const text = [i.judul, i.nama, i.sekolah, i.mapel].join(' ').toLowerCase();
            return (!tab || i.status === tab) && words.every((w) => text.includes(w));
        });
    }

    function actionButton(item, status, label, iconName, cls) {
        return el('button', { type: 'button', class: 'btn ' + cls, onclick: (e) => setStatus(item, status, e.currentTarget) }, [
            icon(iconName), label, el('span', { class: 'sr-only', text: ' ' + item.judul }),
        ]);
    }

    function row(item) {
        const jenis = JENIS[item.jenis] || JENIS.Interaktif;
        const url = safeUrl(item.url);
        const storyboard = safeUrl(item.storyboard);
        const when = item.waktu ? new Date(item.waktu) : null;
        const actions = [];
        if (item.status !== 'disetujui') actions.push(actionButton(item, 'disetujui', 'Setujui', 'check_circle', 'btn-success'));
        if (item.status !== 'ditolak') actions.push(actionButton(item, 'ditolak', item.status === 'disetujui' ? 'Turunkan' : 'Tolak', 'cancel', 'btn-secondary'));
        actions.push(el('button', { type: 'button', class: 'btn btn-ghost danger', onclick: () => remove(item) }, [icon('delete'), 'Hapus', el('span', { class: 'sr-only', text: ' ' + item.judul })]));

        return el('li', { class: 'card admin-item ' + jenis.cls }, [
            el('div', { class: 'admin-item-main' }, [
                el('div', { class: 'admin-item-tags' }, [
                    el('span', { class: 'pill pill-jenis' }, [icon(jenis.icon), item.jenis]),
                    el('span', { class: 'pill ' + PILL[item.status], text: LABEL[item.status] || item.status }),
                ]),
                el('h3', { text: item.judul }),
                el('p', { class: 'admin-meta' }, [el('strong', { text: item.nama }), ' · ' + item.sekolah + ' · ' + item.mapel + ' · ' + kelasLabel(item.kelas)]),
                item.deskripsi ? el('p', { class: 'admin-desc', text: item.deskripsi }) : null,
                url ? el('a', { class: 'admin-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, [icon('open_in_new'), el('span', { class: 'admin-link-label', text: 'MPI' }), url]) : el('p', { class: 'field-error', text: 'Link tidak valid' }),
                storyboard
                    ? el('a', { class: 'admin-link', href: storyboard, target: '_blank', rel: 'noopener noreferrer' }, [icon('open_in_new'), el('span', { class: 'admin-link-label', text: 'Storyboard' }), storyboard])
                    : el('p', { class: 'admin-missing' }, [icon('info'), 'Storyboard belum dilampirkan']),
                when ? el('p', { class: 'admin-time', text: 'Dikirim ' + when.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) }) : null,
            ]),
            el('div', { class: 'admin-actions' }, actions),
        ]);
    }

    function render() {
        document.querySelectorAll('[data-status]').forEach((b) => {
            b.setAttribute('aria-selected', String(b.dataset.status === tab));
            b.querySelector('.count').textContent = items.filter((i) => !b.dataset.status || i.status === b.dataset.status).length;
        });
        const list = filtered();
        $('items').replaceChildren(...list.map(row));
        $('items').hidden = !list.length;
        $('admin-empty').hidden = !!list.length;
        if (!list.length) {
            $('admin-empty-title').textContent = q ? 'Tidak ada yang cocok' : tab === 'menunggu' ? 'Semua karya sudah diperiksa' : 'Belum ada karya';
            $('admin-empty-text').textContent = q ? 'Coba kata kunci lain.' : tab === 'menunggu' ? 'Karya baru dari guru akan muncul di sini. Tekan "Muat ulang" untuk memeriksa.' : '';
        }
        $('status').textContent = list.length + ' karya ditampilkan';
    }

    async function setStatus(item, status, button) {
        button.closest('.admin-actions').querySelectorAll('button').forEach((b) => (b.disabled = true));
        try {
            await call({ action: 'set_status', id: item.id, status });
            // Data bisa sudah dimuat ulang otomatis selama menunggu: cari berdasarkan id.
            const demoted = item.status === 'disetujui' && status === 'ditolak';
            items.forEach((i) => i.id === item.id && (i.status = status));
            toast('“' + item.judul + '” ' + (demoted ? 'diturunkan dari galeri' : LABEL[status].toLowerCase()) + '.');
            render();
        } catch (e) {
            if (e.message) toast(e.message, 'error');
            render();
        }
    }

    function remove(item) {
        const dialog = $('confirm');
        $('confirm-text').textContent = '“' + item.judul + '” dari ' + item.nama + ' akan dihapus permanen dari Spreadsheet.';
        dialog.returnValue = '';
        dialog.showModal();
        dialog.addEventListener('close', async function handler() {
            dialog.removeEventListener('close', handler);
            if (dialog.returnValue !== 'ya') return;
            try {
                await call({ action: 'delete', id: item.id });
                items = items.filter((i) => i.id !== item.id);
                toast('Karya dihapus.');
                render();
            } catch (e) {
                if (e.message) toast(e.message, 'error');
            }
        });
    }

    function init() {
        window.MPI.demoBanner();
        $('login').addEventListener('submit', login);
        $('password').addEventListener('input', () => $('password').removeAttribute('aria-invalid'));
        $('toggle-password').addEventListener('click', (e) => {
            const show = $('password').type === 'password';
            $('password').type = show ? 'text' : 'password';
            e.currentTarget.setAttribute('aria-pressed', String(show));
            e.currentTarget.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
            e.currentTarget.querySelector('.icon').textContent = show ? 'visibility_off' : 'visibility';
        });
        $('logout').addEventListener('click', () => logout());
        $('refresh').addEventListener('click', () => load());
        document.querySelectorAll('[data-status]').forEach((b) =>
            b.addEventListener('click', () => {
                tab = b.dataset.status;
                render();
            }),
        );
        $('q').addEventListener('input', (e) => {
            q = e.target.value;
            render();
        });
        // Muat ulang otomatis tiap 60 detik saat tab sedang dilihat, agar kiriman baru langsung terlihat.
        setInterval(() => !document.hidden && token() && !$('admin-view').hidden && !$('confirm').open && load(true), 60000);

        token() ? start() : logout();
    }

    init();
})();
