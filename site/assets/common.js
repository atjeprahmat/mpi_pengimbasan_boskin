/**
 * Fungsi bersama: komunikasi ke Apps Script, pembuat elemen aman, data jenis MPI.
 * Semua teks dari Spreadsheet dimasukkan lewat textContent (bukan innerHTML)
 * agar isian guru tidak bisa menyisipkan kode ke halaman.
 */
(function () {
    const API = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || '';
    const DEMO = !/^https:\/\/script\.google(usercontent)?\.com\//.test(API);

    const JENIS = {
        Interaktif: { cls: 'jenis-interaktif', icon: 'touch_app' },
        'Lab Maya': { cls: 'jenis-labmaya', icon: 'science' },
        'Gim Edukasi': { cls: 'jenis-gim', icon: 'sports_esports' },
    };
    const KELAS = ['X', 'XI', 'XII', 'Semua'];

    /** Data contoh, hanya dipakai saat config.js belum berisi URL Apps Script. */
    const DEMO_ITEMS = [
        ['Kuis Interaktif Sistem Persamaan Linear', 'Matematika', 'X', 'Interaktif', 'Latihan soal bertingkat dengan umpan balik langsung.'],
        ['Lab Maya Rangkaian Listrik Seri & Paralel', 'Fisika', 'XI', 'Lab Maya', 'Simulasi mengukur arus dan tegangan pada rangkaian.'],
        ['Petualangan Kosakata Bahasa Inggris', 'Bahasa Inggris', 'X', 'Gim Edukasi', 'Gim tebak kata untuk memperkaya kosakata.'],
        ['Simulasi Jaringan Komputer Sederhana', 'Teknik Jaringan', 'XI', 'Lab Maya', 'Merakit topologi dan menguji koneksi antarperangkat.'],
        ['Modul Interaktif Teks Prosedur', 'Bahasa Indonesia', 'X', 'Interaktif', 'Membaca, menyusun, dan menilai teks prosedur.'],
        ['Escape Room Akuntansi Dasar', 'Akuntansi', 'XII', 'Gim Edukasi', 'Pecahkan teka-teki jurnal umum untuk keluar ruangan.'],
        ['Storyboard Animasi 12 Prinsip', 'Desain Komunikasi Visual', 'Semua', 'Interaktif', 'Contoh storyboard dan penerapan prinsip animasi.'],
        ['Lab Maya K3 Bengkel Otomotif', 'Teknik Otomotif', 'X', 'Lab Maya', 'Mengenali alat pelindung diri dan prosedur aman.'],
    ].map(function (r, i) {
        return {
            id: 'contoh' + i, waktu: '', judul: r[0], mapel: r[1], kelas: r[2], jenis: r[3], deskripsi: r[4],
            nama: 'Guru Contoh ' + String.fromCharCode(65 + i), sekolah: 'SMK Contoh ' + ((i % 3) + 1), url: 'https://example.com/', storyboard: 'https://example.com/storyboard',
        };
    });

    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        for (const key in attrs || {}) {
            const value = attrs[key];
            if (value == null || value === false) continue;
            if (key === 'class') node.className = value;
            else if (key === 'text') node.textContent = value;
            else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
            else node.setAttribute(key, value === true ? '' : value);
        }
        [].concat(children || []).forEach(function (child) {
            if (child != null && child !== false) node.append(child);
        });
        return node;
    }

    function icon(name, extra) {
        return el('span', { class: 'icon' + (extra ? ' ' + extra : ''), 'aria-hidden': 'true', text: name });
    }

    /** Hanya tautan https yang boleh dibuka dari halaman. */
    function safeUrl(url) {
        return /^https:\/\//i.test(String(url || '')) ? url : null;
    }

    function kelasLabel(kelas) {
        return kelas === 'Semua' ? 'Semua Kelas' : 'Kelas ' + kelas;
    }

    async function request(options) {
        let res;
        // Batas waktu agar tombol tidak tertahan saat Wi-Fi tersendat.
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctrl && setTimeout(function () { ctrl.abort(); }, 30000);
        try {
            res = await fetch(API + (options.query || ''), Object.assign({}, options.init, ctrl ? { signal: ctrl.signal } : {}));
        } catch (e) {
            if (e && e.name === 'AbortError') {
                const err = new Error('Server terlalu lama menjawab. Periksa koneksi internet lalu coba lagi.');
                err.timeout = true;
                throw err;
            }
            throw new Error('Tidak tersambung ke server. Periksa koneksi internet lalu coba lagi.');
        } finally {
            if (timer) clearTimeout(timer);
        }
        let data;
        try {
            data = await res.json();
        } catch (e) {
            throw new Error('Server tidak memberi jawaban yang benar. Coba lagi sebentar.');
        }
        if (!data.ok) {
            const err = new Error(data.error || 'Terjadi kesalahan.');
            err.auth = data.auth;
            throw err;
        }
        return data;
    }

    const api = {
        demo: DEMO,

        async list() {
            if (DEMO) return DEMO_ITEMS;
            return (await request({ query: '?action=list' })).items;
        },

        /** POST sebagai text/plain: browser tidak melakukan preflight, Apps Script tetap bisa membaca isinya. */
        async post(body) {
            if (DEMO) return demoPost(body);
            return request({ init: { method: 'POST', body: JSON.stringify(body) } });
        },
    };

    const demoStore = DEMO_ITEMS.map(function (item, i) {
        return Object.assign({}, item, { status: i < 6 ? 'disetujui' : 'menunggu', waktu: new Date(Date.now() - i * 3600e3).toISOString() });
    });

    async function demoPost(body) {
        await new Promise(function (done) { setTimeout(done, 400); });
        if (body.action === 'login') {
            if (body.password !== 'contoh123') throw new Error('Mode contoh: kata sandinya contoh123');
            return { ok: true, token: 'contoh', exp: Date.now() + 3600e3 };
        }
        if (body.action === 'submit') {
            if (String(body.code).toUpperCase() !== 'CONTOH') throw new Error('Mode contoh: kode aksesnya CONTOH');
            demoStore.push(Object.assign({ id: 'baru' + Date.now(), waktu: new Date().toISOString(), status: 'menunggu' }, body.data));
            return { ok: true };
        }
        if (body.action === 'admin_list') return { ok: true, items: demoStore.slice() };
        const i = demoStore.findIndex(function (r) { return r.id === body.id; });
        if (body.action === 'set_status') demoStore[i].status = body.status;
        if (body.action === 'delete') demoStore.splice(i, 1);
        return { ok: true };
    }

    /** Spanduk kecil penanda mode contoh. */
    function demoBanner() {
        if (!DEMO) return;
        document.body.prepend(el('div', { class: 'alert alert-warning', style: 'border-radius:0;justify-content:center' }, [
            icon('info'),
            el('span', { text: 'Mode contoh: data belum tersambung ke Spreadsheet. Isi API_URL di config.js.' }),
        ]));
    }

    window.MPI = { api: api, el: el, icon: icon, safeUrl: safeUrl, kelasLabel: kelasLabel, JENIS: JENIS, KELAS: KELAS, demoBanner: demoBanner };
})();
