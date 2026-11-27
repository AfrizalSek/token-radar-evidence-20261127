# Token Radar Evidence Monitor — laporan build

Tugas VOL: `vol-token-radar-build-baru-i-001`. **Belum submit.** Status tugas tetap `in_progress` selama repo publik baru dan push belum terverifikasi.

## Hasil lokal

Build Node 22.23.5 berhasil. Ada 269 baris pre-token, seluruh 40 watchlist tercakup, dan 758 input memiliki satu status audit masing-masing. Model menggunakan 119 comps berlabel. Semua 21 tes lulus, termasuk Chromium nyata untuk pencarian, filter gabungan, pemilihan detail, pengurutan dan ekspor. Pengambilan tiga screenshot memakai data produksi, bukan fixture; tidak ada request jaringan atau error browser.

`artifacts/` berisi hasil siap dibuka offline, termasuk `board.json`, `data.js`, dashboard, tiga screenshot dan dossier. Buka `artifacts/dashboard/index.html` dari salinan lokal repo.

Dua build penuh menghasilkan byte identik pada seluruh 10 file. Dashboard beserta proof berukuran 64.565 byte; teks dossier tidak terpotong. Dossier 1.035.265 byte. Tiga PNG 1440×1000 berukuran 256.024 / 272.143 / 197.526 byte. Vendor kit tidak dimodifikasi. Regenerasi `buildDossier` independen menghasilkan hash identik.

## Checklist tujuh unsur

1. **Peer token-record proxy: jadi, dengan batas bukti.** Strata kategori, ukuran dan umur; fallback eksplisit ketika peers kurang dari lima; subjek dikeluarkan. Halaman menunjukkan k/n, smoothing `(k+0.5)/(n+1)` dan interval Wilson. Ini bukan probabilitas peluncuran token di masa depan: snapshot tidak memiliki event launch/censoring, sehingga permintaan probabilitas masa depan yang terkalibrasi belum dapat dipenuhi secara sah.
2. **Dua held-out diagnostik tampil: jadi.** Semua preprocessing/fit dipelajari dari training fold. Halaman menampilkan angka kedua fold dan residual tersedia di ekspor. Penamaan jujur: retrospektif/pascaseleksi, bukan untouched blind test. Fold B lemah; tidak disembunyikan.
3. **Fitted size curve: jadi.** Scatter 119 comps dan OLS `ln(market cap) = 7.788132074315818 + 0.47207595427668425 × ln(TVL)`. Residual scale 2.0700052583329325. Kurva deskriptif, bukan hukum sebab-akibat; model ranking memakai ridge fee+revenue, bukan kurva satu variabel saja.
4. **Farm plan berkalkulasi biaya: jadi sebagai skenario.** Setiap chain memiliki gas, fee allowance, dua jam, capital charge, net/jam, biaya total dan jadwal 28 November–12 Desember 2026. Modal skenario USD500, charge 8%/tahun selama14hari, empat transaksi. Biaya bukan live quote; reward/eligibility tidak diklaim. Zero-reward adalah base case; principal loss/slippage/tax/bridging di luar perhitungan. Tidak ada dana atau transaksi dijalankan.
5. **Integrity strip: jadi.** 758 = 229 qualifying + 40 watchlist-qualifying + 322 token-record/traded + 78 versioned + 33 wrapped/staked + 56 exchange. Board269; watchlist40/40. Klasifikasi berdasarkan rekaman, bukan verifikasi live bahwa suatu token benar-benar sudah diperdagangkan.
6. **Ketidakpastian: jadi, sesuai estimand.** Setiap nilai memiliki band bootstrap fitted-mean (180 resample seeded20261127), peer proxy memiliki interval dan farm memiliki sensitivity envelope. Band tersebut bukan coverage prediksi; perkalian batas marginal bukan interval joint terkalibrasi. Batas model tampil di halaman.
7. **Angka dapat direkonstruksi: jadi.** Kontribusi fitur pada detail berjumlah `ln(implied_value_usd)`, termasuk offsetTVL dan adjustment pembulatan/batas nilai. Rumus biaya/net/jam, strata/counts, fit kurva, seluruh audit dan residual dapat dibaca atau diekspor. Compact proof berasal dari data halaman yang sama.

## Validasi numerik

- Hash holdout A, seed17: n27; median absolute log error **0.9516862764190035**; within3× **0.5555555555555556**.
- Hash holdout B, seed43: n29; median absolute log error **1.6836253018399723**; within3× **0.4482758620689655**.
- LOO kontrol fee+revenue direproduksi **1.1467603188865378**, dibanding referensi **1.1467603188865363**. Selisih floating-point **1.5543122344752192e-15**; ini informasi kontrol, bukan target baru atau skor judge.
- Mutasi label held-out tidak mengubah prediksinya. Transformasi sidecar menggunakan statistik train-only; snapshot tidak dimutasi.
- Metadata vintage tidak terbukti point-in-time; pemilihan model sebelumnya tetap menimbulkan bias pascaseleksi. Tidak ada klaim untouched temporal validation atau kalibrasi skor judge.

## Pemeriksaan dan batasnya

- Tes:21pass,0fail,0skip pada Node22, termasuk satu tes Chromium nyata dan regresi median genap.
- Pemeriksaan lokal bentuk output:dashboard/board/order/coverage/farm_steps/screenshots lulus; exact dossier regeneration lulus. Ini bukan scorer resmi.
- `makefun check --worktree` dengan bundle harness asli: **ok=true,13pass,0fail,7skip,5submission-only**. Bukti tersimpan di scratch `token-radar-resume-check.json`. Ini preflight awal sebelum commit/review final; akan diulang atas commit final. Repo-public/owner/creation/commit/duplicate adalah pemeriksaan saat submission, bukan telah lolos.
- Bundle berasal dari log Hermes asli, mencakup14sesi, bukan transkrip sintetis. Peringatan provider `custom` masih ada; identitas vendor nyata tidak ditebak. Tidak ada usage record untuk dihargai; check menyatakannya, bukan biayaUSD0.
- API vision gagal400 `Model unavailable`; tidak ada klaim review visual independen. DOM/layout Chromium, screenshot nyata dan metadata gambar telah diperiksa.
- Review kode independen pertama terputus gateway tanpa verdict. Reviewer pengganti menemukan satu bug umum: median untuk residual berjumlah genap memakai upper-middle, bukan rata-rata dua nilai tengah. Dataset resmi memiliki119comps serta27/29holdouts (ganjil), sehingga angka resminya tidak terkena. Fixer terpisah sedang menambah tes RED-GREEN dan memperbaiki median; **belum ada persetujuan final**. Saran portabilitas path input tes juga sedang dibenahi dengan fixture byte-identik.
- 8.427 file riset/cache terlindungi tidak berubah. Tidak mengubah konfigurasi provider, membeli data atau menggunakan dana.

## Publikasi dan rekomendasi

SSH key sekarang terautentikasi sebagai `AfrizalSek`. Namun `gh` belum login dan SSH tidak memberi kemampuan membuat repository lewat API. Repo baru `AfrizalSek/token-radar-evidence-20261127` belum ada; belum ada push/SHA remote terverifikasi. Repo lama radar4 tidak diubah. Persyaratan badge README dan GitHub About menunggu identitas repo baru yang benar.

**Rekomendasi: JANGAN SUBMIT sekarang.** Build lokal mengimplementasikan resep dashboard dengan batas ilmiah jujur, tetapi foldB menunjukkan ketidakstabilan, probabilitas launch belum teridentifikasi, skor judge belum diukur, publikasi/review final belum selesai dan persetujuan eksplisit submission tidak ada. Skor/rank radar4 historis pada teardown bukan hasil build ini. Judul para pemimpin hanya menjadi referensi desain; source pemenang disembunyikan dan tidak pernah diklaim telah dibaca.

## Hash artefak

- Board: `8d5fa10c69c62ab22027848ea057f9d9e71dd606991374ab0bcd8b271bda985d`.
- Dossier: `cab396c9035e7f8d038475325894e5d60ba2199de885b0af2e1b056c151db495`.
- Input resmi: `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`.
- Vendor kit: `9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e`.

Bukti detail lokal: `evidence/local-verification.json`, tes dan artefak. Deadline menurut kit:14Desember2026 17:00WIB. Tidak ada submission dari build ini.
