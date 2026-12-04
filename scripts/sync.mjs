// Sinkron data SSCASN 2026 -> sscasn.json (dibaca web app di GitHub Pages).
// Dijalankan GitHub Actions tiap 30 menit (.github/workflows/sync.yml). Bisa juga manual: node scripts/sync.mjs
// Sumber: API publik yang dipakai halaman sscasn.bkn.go.id/daftar-formasi (bukan API resmi yang dipublikasikan).

import fs from 'node:fs';
import crypto from 'node:crypto';

const API = process.env.SSCASN_API || 'https://api-rekrutmen.bkn.go.id/portal/api';
const EVENT = process.env.SSCASN_EVENT || 'Seleksi CASN Nasional 2026';
const OUT = process.env.OUT || 'sscasn.json';
const HDR = { Origin: 'https://sscasn.bkn.go.id', Referer: 'https://sscasn.bkn.go.id/', Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (RadarFormasi sync)' };

async function ambil(path, mockEnv) {
  if (process.env[mockEnv]) return JSON.parse(fs.readFileSync(process.env[mockEnv], 'utf8')); // untuk tes
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(`${API}/${path}`, { headers: HDR });
      if (!r.ok) throw new Error(`${path} HTTP ${r.status}`);
      const j = await r.json();
      if (j.error || !Array.isArray(j.data)) throw new Error(`${path}: ${j.message || 'format tidak dikenal'}`);
      return j;
    } catch (e) {
      console.error(`Percobaan ${i} gagal: ${e.message}`);
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 5000 * i));
    }
  }
}

const normUrl = (u) => { u = String(u || '').trim(); if (!u) return ''; return /^https?:\/\//i.test(u) ? u : 'https://' + u; };

function dict(vals) { const idx = new Map(), arr = [], out = []; for (const v of vals) { if (!idx.has(v)) { idx.set(v, arr.length); arr.push(v); } out.push(idx.get(v)); } return [arr, out]; }

// Sejak Desember 2026 SSCASN memakai dua langkah: daftar seleksi (/event), lalu formasi per seleksi (/spf/<event_id>).
// Kalau /event tidak tersedia, kembali ke alamat lama /spf.
async function ambilFormasi() {
  if (process.env.SSCASN_MOCK_SPF) return ambil('spf', 'SSCASN_MOCK_SPF');
  let ev = null;
  try { ev = await ambil('event', 'SSCASN_MOCK_EVENT'); } catch (e) { console.error(`Daftar seleksi tidak bisa diambil (${e.message}), mencoba alamat lama.`); }
  if (ev) {
    const pilih = ev.data.find((x) => String(x.nama_event).trim() === EVENT);
    if (!pilih) throw new Error(`Seleksi "${EVENT}" tidak ada di daftar seleksi SSCASN. File lama tidak ditimpa.`);
    return ambil(`spf/${pilih.event_id}`, 'SSCASN_MOCK_SPF_EVENT');
  }
  return ambil('spf', 'SSCASN_MOCK_SPF');
}
const [spf, tah] = await Promise.all([ambilFormasi(), ambil('tahapan', 'SSCASN_MOCK_TAHAPAN')]);
const F = spf.data.filter((x) => String(x.nama_event).trim() === EVENT);
if (!F.length) throw new Error(`Tidak ada formasi untuk "${EVENT}". Struktur SSCASN mungkin berubah, file lama tidak ditimpa.`);

// persyaratan administrasi: kamus unik + set per formasi
const reqIds = [], reqIdx = new Map(), req = [];
for (const x of F) for (const p of x.persyaratan || []) if (!reqIdx.has(p.id)) { reqIdx.set(p.id, req.length); reqIds.push(p.id); req.push({ n: p.nama, m: p.mandatory ? 1 : 0, j: p.jenis_formasi_nama || null }); }
const [reqsetsStr, Ireq] = dict(F.map((x) => (x.persyaratan || []).map((p) => reqIdx.get(p.id)).join(',')));
const reqsets = reqsetsStr.map((s) => (s ? s.split(',').map(Number) : []));

const cols = { ev: (x) => x.nama_event, jp: (x) => x.jenis_pengadaan, ins: (x) => x.instansi, jab: (x) => x.nama_jabatan, jf: (x) => x.jenis_formasi, pend: (x) => x.nama_pendidikan, gp: (x) => x.group_pendidikan, jd: (x) => x.jobdesc };
const d = {}, I = {};
for (const [k, f] of Object.entries(cols)) [d[k], I[k]] = dict(F.map(f));

const rows = F.map((x, n) => [String(x.id), I.ev[n], I.jp[n], I.ins[n], x.jabatan_kode, I.jab[n], I.jf[n], Number(x.jumlah) || 0, x.lokasi_formasi, I.pend[n], I.gp[n],
  x.penghasilan_min ?? null, x.penghasilan_max ?? null, x.usia_min ?? null, x.usia_max ?? null, String(x.is_butuh_str) === '1' ? 1 : 0, String(x.is_disabilitas) === '1' ? 1 : 0, I.jd[n], Ireq[n],
  x.jumlah_pelamar ?? x.jumlah_daftar ?? x.jumlah_pendaftar ?? x.total_pelamar ?? null, x.jumlah_ms ?? x.jumlah_memenuhi_syarat ?? null]); // pelamar/ms: belum ada di SSCASN 2026, otomatis terisi kalau BKN menambahkannya

const tahapan = tah.data.filter((e) => String(e.event_nama).trim() === EVENT).map((e) => ({ ev: String(e.event_nama).trim(), ins: e.rekrutmen_instansi_nama, jp: e.jenis_pengadaan_nama,
  tahap: (e.rekrutmen_tahapan || []).map((t) => ({ u: t.urutan, n: t.nama, a: t.tanggal_mulai, b: t.tanggal_akhir, l: normUrl(t.link) })) }));

const isi = { sumber: `${API}/spf`, event: EVENT, d, req, reqsets, cols: ['id', 'ev', 'jp', 'ins', 'kode', 'jab', 'jf', 'kuota', 'lok', 'pend', 'gp', 'gmin', 'gmax', 'umin', 'umax', 'str', 'dis', 'jd', 'req', 'pelamar', 'ms'], rows, tahapan };
const hash = crypto.createHash('sha256').update(JSON.stringify(isi)).digest('hex').slice(0, 16);

let lama = null;
try { lama = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
const sekarang = new Date().toISOString();
// sscasn.json hanya ditulis ulang kalau isi SSCASN berubah; status.json (kecil) selalu diperbarui
if (lama?.hash !== hash) fs.writeFileSync(OUT, JSON.stringify({ snapshot: sekarang, hash, ...isi }));
// Pantau kolom baru di SSCASN (misalnya jumlah pelamar). Kalau ada, workflow membuat GitHub Issue supaya pemilik dapat email.
let stLama = null; try { stLama = JSON.parse(fs.readFileSync(process.env.STATUS_OUT || 'status.json', 'utf8')); } catch {}
const kolom = { spf: [...new Set(F.flatMap((x) => Object.keys(x)))].sort(), tahapan: [...new Set(tah.data.flatMap((x) => Object.keys(x)))].sort() };
const kolomBaru = stLama?.kolom ? [...kolom.spf.filter((k) => !stLama.kolom.spf.includes(k)).map((k) => 'formasi.' + k), ...kolom.tahapan.filter((k) => !stLama.kolom.tahapan.includes(k)).map((k) => 'jadwal.' + k)] : [];
const adaPelamar = rows.filter((r) => r[19] != null || r[20] != null).length;
const status = { dicek: sekarang, berubah: lama?.hash === hash ? lama.snapshot : sekarang, hash, formasi: rows.length, kolom, formasi_dengan_pelamar: adaPelamar,
  pemberitahuan: [...(kolomBaru.length ? [`SSCASN menambah kolom baru: ${kolomBaru.join(', ')}`] : []), ...(adaPelamar && !stLama?.formasi_dengan_pelamar ? [`Jumlah pelamar mulai muncul di ${adaPelamar} formasi`] : [])] };
fs.writeFileSync(process.env.STATUS_OUT || 'status.json', JSON.stringify(status));
const kuota = rows.reduce((a, r) => a + r[7], 0);
if (status.pemberitahuan.length) console.log('PEMBERITAHUAN: ' + status.pemberitahuan.join(' | '));
console.log(`${rows.length} formasi, kebutuhan ${kuota}, ${new Set(rows.map((r) => r[3])).size} instansi, ${tahapan.length} jadwal. ${lama?.hash === hash ? 'Tidak ada perubahan isi.' : 'ISI BERUBAH.'}`);
