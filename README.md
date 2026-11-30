# RadarFormasi

Web app info formasi CPNS 2026 (Seleksi CASN Nasional). Semua yang ada di SSCASN plus kelayakan, peluang lolos, estimasi gaji, syarat tambahan dari pengumuman instansi, pembanding 2024, dan ranking nasional nilai tryout.

**Biaya: Rp0.** Semuanya jalan di layanan gratis:

| Bagian | Pakai apa | Tugasnya |
|---|---|---|
| Website | GitHub Pages | Menyajikan `index.html` + data formasi |
| Sinkron SSCASN | GitHub Actions (tiap 30 menit) | Tarik data formasi, persyaratan, dan jadwal dari SSCASN. File diperbarui cuma kalau isinya berubah |
| Backend | Google Apps Script | Order dan pembayaran, token premium, upload nilai + verifikasi Gemini, ranking, syarat tambahan |
| Database dan panel admin | Google Sheets | Approve pembayaran, cek syarat, isi tukin dan data 2024 |
| Baca bukti tryout dan PDF pengumuman | Gemini API (tier gratis) | |

> Bukan situs resmi BKN. Peluang lolos adalah estimasi, bukan jaminan.

---

## Isi folder

```
index.html              ← website (satu file)
sscasn.json             ← data formasi SSCASN (diperbarui otomatis)
status.json             ← kapan terakhir dicek ke SSCASN
scripts/sync.mjs        ← skrip sinkron yang dijalankan GitHub Actions
.github/workflows/sync.yml
apps-script/Code.gs     ← backend, tempel ke Apps Script
apps-script/appsscript.json
tools/hasil2024.py      ← olah PDF/Excel hasil SKD 2024 jadi data pembanding
opsional-cloudflare/    ← backend versi berbayar, kalau nanti pengguna sudah ribuan
```

---

## Langkah 1: Website + sinkron otomatis (GitHub), ±10 menit

1. Buat akun di github.com, lalu **New repository** dengan nama `radarformasi` dan setel **Public** (Pages gratis hanya untuk repo publik).
2. Upload semua isi folder ini (seret ke halaman repo, termasuk folder `.github`). Kalau folder `.github` tidak ikut terupload lewat browser, buat file baru dengan nama `.github/workflows/sync.yml`, lalu tempel isinya.
3. **Settings → Pages → Source: Deploy from a branch → Branch: `main` / root → Save.** Setelah 1–2 menit website live di `https://USERNAME.github.io/radarformasi/`.
4. **Settings → Actions → General → Workflow permissions → Read and write permissions → Save.** Ini supaya bot bisa menyimpan data baru.
5. Buka tab **Actions → Sinkron SSCASN → Run workflow** untuk tes pertama. Kalau hijau, sinkron otomatis tiap 30 menit sudah jalan.

Sampai sini website sudah bisa dipakai dalam **mode demo**: data formasi asli, tapi pembayaran dan ranking masih simulasi.

## Langkah 2: Backend (Google Sheets + Apps Script), ±15 menit

1. Buat Google Sheet baru, misalnya dengan nama "RadarFormasi Admin".
2. **Extensions → Apps Script.** Hapus isi `Code.gs`, lalu tempel isi `apps-script/Code.gs`.
3. Klik ⚙️ **Project Settings**, centang **Show "appsscript.json"**. Buka file itu, lalu ganti isinya dengan `apps-script/appsscript.json`.
4. Masih di Project Settings, bagian **Script Properties**, tambahkan:

   | Property | Isi |
   |---|---|
   | `BANK_NAME` | nama bank, mis. BCA |
   | `BANK_ACCOUNT` | nomor rekening kamu |
   | `BANK_HOLDER` | nama pemilik rekening |
   | `ADMIN_WA` | nomor WA admin format 62…, untuk tombol konfirmasi |
   | `GEMINI_API_KEY` | API key dari aistudio.google.com |
   | `DATA_URL` | `https://USERNAME.github.io/radarformasi/sscasn.json` |
   | `HARGA` | opsional, default 29000 |
   | `PREMIUM_DAYS` | opsional, default 120 hari |

   Nomor rekening dan API key cukup disimpan di sini. Jangan ditulis di `index.html`, karena file itu bisa dibaca semua orang.
5. Kembali ke Sheet, muat ulang halamannya. Menu **RadarFormasi** muncul. Klik **RadarFormasi → Setup awal**, lalu izinkan aksesnya. Semua tab (Orders, Users, Skor, Syarat, dan lainnya) dibuat otomatis, sekaligus jadwal baca pengumuman tiap 6 jam.
6. Klik **RadarFormasi → Daftarkan link pengumuman dari data SSCASN**, lalu **Baca pengumuman instansi sekarang**.
7. Di Apps Script: **Deploy → New deployment → Web app**. Isi *Execute as: Me* dan *Who has access: Anyone*, lalu tekan **Deploy**. Salin URL yang berakhiran `/exec`.
8. Di GitHub, edit `index.html`. Cari `GAS_URL: ""` lalu isi dengan URL tadi: `GAS_URL: "https://script.google.com/macros/s/…/exec"`. Commit.

Selesai. Website sekarang **mode live**.

> Kalau nanti `Code.gs` diubah: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. URL-nya tetap sama.

---

## Pekerjaan admin harian

**Approve pembayaran.** Tiap order masuk ke tab **Orders** dengan nominal unik (mis. Rp29.247). Cocokkan dengan mutasi rekening, lalu ubah kolom `status` jadi `paid`. Bisa juga dengan memilih barisnya, lalu **RadarFormasi → Approve order di baris terpilih**. Token dibuat otomatis dan halaman pembeli langsung berubah ke Premium dalam ±15 detik. Order yang tidak dibayar kedaluwarsa setelah 24 jam.

**Pembeli ganti HP.** Pembeli bisa pulihkan sendiri lewat tombol "Pulihkan akses" dengan email + kode order.

**Syarat tambahan instansi (tab Syarat).** Gemini membaca PDF pengumuman tiap instansi (IPK, akreditasi, tinggi badan, sertifikat, dan lainnya).
- `cocok`: isinya sejalan dengan data SSCASN, jadi langsung tampil.
- `perlu_review`: belum tampil. Buka `sumber_url` di halaman yang tertulis, perbaiki kalau perlu, lalu ubah status jadi `disetujui`.
- Kalau pengumuman direvisi, sistem membaca ulang otomatis. Baris yang sudah `disetujui` tidak ditimpa selama isi dokumennya tidak berubah.

**Tukin (tab Tukin).** Satu baris per instansi: `instansi_id`, `kelas_cpns`, `nominal`, `persen_cpns` (biasanya 80), `sumber` (Perpres-nya). Estimasi gaji otomatis memasukkan tukin.

**Data pembanding 2024 (tab Hasil2024).** Dari PDF/Excel hasil SKD 2024 tiap instansi:
```
pip install pdfplumber openpyxl
python tools/hasil2024.py hasil-skd-kemenkeu-2024.pdf --instansi "Kementerian Keuangan" --sumber "Pengumuman Hasil SKD Kemenkeu 2024" --csv > kemenkeu.csv
```
Buka `kemenkeu.csv`, lalu salin dan tempel ke tab Hasil2024 di bawah baris judul. Nama peserta tidak disimpan; yang disimpan hanya angka rekap per jabatan/lokasi. Begitu ada data 2024, model peluang otomatis dikalibrasi.

**Ranking.** Tidak perlu dicek manual. Bukti tryout dibaca Gemini, dan nilainya harus sama persis dengan yang diisi. Bukti yang sama tidak bisa dipakai dua kali, dan tiap akun maksimal 5 upload per hari. Kalau ada nilai mencurigakan, ubah kolom `aktif` di tab Skor jadi 0.

---

## Batas layanan gratis (cukup untuk tahap validasi)

- **Apps Script:** ±20.000 panggilan per hari dan ±30 pengguna bersamaan. Respons 1–3 detik. Data formasi tidak lewat Apps Script (dibaca langsung dari GitHub), jadi yang terpakai hanya fitur premium.
- **Gemini gratis:** cukup untuk ratusan verifikasi nilai per hari.
- **GitHub Pages:** 100 GB bandwidth per bulan. Data formasi ±2 MB (dikompres ±300 KB), cukup untuk puluhan ribu kunjungan.
- Kalau pengguna sudah ribuan per hari, pindah ke `opsional-cloudflare/` (ada panduannya di dalam).

## Kalau sinkron gagal

Buka tab **Actions** dan lihat run yang merah. Kalau isinya error 403/timeout terus-menerus, kemungkinan server BKN menolak akses dari GitHub. Website tetap jalan dengan data terakhir. Untuk sinkron manual dari komputer sendiri:
```
node scripts/sync.mjs
git add sscasn.json status.json && git commit -m "sinkron manual" && git push
```

## Catatan jujur

- **Data jumlah pelamar.** SSCASN 2026 saat ini tidak menampilkan jumlah pelamar per formasi. Kalau BKN menambahkannya, sync otomatis ikut menarik dan model peluang langsung memakainya. Sementara itu yang ditampilkan adalah jumlah pengguna RadarFormasi yang memilih formasi tersebut.
- **Persyaratan administrasi.** Datanya publik di SSCASN, jadi file `sscasn.json` bisa dibaca siapa saja. Yang benar-benar dikunci server adalah syarat tambahan hasil olahan, ranking, peluang dengan nilai terverifikasi, dan data 2024.
- **API SSCASN** yang dipakai adalah API yang dipakai halaman daftar-formasi SSCASN sendiri, bukan API resmi yang dipublikasikan. Kalau BKN mengubahnya, `scripts/sync.mjs` perlu disesuaikan.
