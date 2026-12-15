# Panduan Setup Galeri MPI Workshop

Waktu: ± 10 menit. Urutannya: Spreadsheet → Apps Script → Netlify.

## A. Pasang Apps Script di Spreadsheet

1. Buka Spreadsheet workshop.
2. Menu **Ekstensi → Apps Script**.
3. Hapus semua isi `Code.gs` di editor, lalu tempel seluruh isi file `apps-script/Code.gs` dari folder ini.
4. Klik **Simpan** (ikon disket).
5. Kembali ke tab Spreadsheet dan **muat ulang** halamannya (F5). Menu baru **MPI Workshop** muncul di sebelah menu Bantuan.
6. Klik **MPI Workshop → 1. Siapkan sheet**.
   - Pertama kali, Google meminta izin: pilih akun Anda → **Lanjutan** → **Buka (tidak aman)** → **Izinkan**. Ini wajar karena skripnya buatan Anda sendiri.
   - Sheet **Karya** otomatis dibuat beserta judul kolomnya.
7. Klik **MPI Workshop → 2. Atur kata sandi admin** (minimal 8 karakter). Kata sandi ini dipakai untuk login di halaman admin.
8. Klik **MPI Workshop → 3. Atur kode akses guru**, misalnya `BOGOR2026`. Kode ini dibagikan ke peserta saat workshop.
   - Untuk menutup pengiriman setelah workshop, jalankan menu 3 lagi dan kosongkan isiannya.

## B. Terbitkan sebagai Web App

1. Di editor Apps Script klik **Terapkan → Deployment baru**.
2. Klik ikon roda gigi → pilih **Aplikasi web**.
3. Isi:
   - Deskripsi: `Galeri MPI`
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
4. Klik **Terapkan** → salin **URL aplikasi web** (berakhiran `/exec`).
5. Buka file `site/config.js` dan tempel URL tersebut di `API_URL`.

Cek cepat: buka URL `/exec` tadi di browser. Kalau muncul `{"ok":true,"items":[]}`, backend sudah jalan.

> **Kalau nanti `Code.gs` diubah:** pakai **Terapkan → Kelola deployment → ikon pensil → Versi: Versi baru → Terapkan**. URL tetap sama. Jangan buat deployment baru, karena URL-nya akan berganti.

## C. Publikasikan di Netlify

1. Masuk ke https://app.netlify.com → **Add new site → Deploy manually**.
2. Seret folder **`site`** (bukan folder `workshop-mpi`) ke kotak upload.
3. Setelah selesai, buka **Site configuration → Change site name** agar alamatnya mudah diingat, misalnya `mpi-smk-bogor.netlify.app`.
4. Untuk memperbarui isi website, seret lagi folder `site` di tab **Deploys**.

## D. Keamanan Spreadsheet

- Atur akses Spreadsheet ke **Dibatasi** (Bagikan → Akses umum → Dibatasi). Website tetap jalan karena Apps Script berjalan atas nama Anda.
- Kata sandi admin dan kode akses tersimpan di **Properti skrip**, tidak ada di file website, jadi tidak bisa dilihat pengunjung.
- Galeri publik hanya menampilkan karya berstatus **disetujui**.

## Isi sheet Karya

| Kolom | Isi |
|---|---|
| id | Kode unik karya (otomatis) |
| waktu | Waktu kirim |
| nama, sekolah, mapel | Data guru |
| kelas | X, XI, XII, atau Semua |
| jenis | Interaktif, Lab Maya, atau Gim Edukasi |
| judul, deskripsi, url | Data karya |
| status | menunggu, disetujui, atau ditolak |
| storyboard | Link storyboard yang diisi peserta (hanya terlihat di halaman admin) |

Status bisa diubah dari halaman admin website, atau langsung di Spreadsheet bila perlu.
