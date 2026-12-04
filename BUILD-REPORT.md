# Token Radar Evidence Monitor — candidate fix

Tugas `vol-token-radar-fix-score-001`. Kandidat lokal memperbaiki regresi klasifikasi. **Tidak submit/resubmit atau mengubah final-entry.** Kandidat harus melalui preview final dan SETUJUI Afrizal via Mus Mus.

## Perubahan

- Kategori Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC dan CEX serta nama berawalan exchange dikeluarkan dari kandidat. WBTC/USDT0 tidak lagi di-ranking. Identifier token tetap dikecualikan walaupun market cap null; bukan rollback universe radar-4 secara buta.
- Board 269 → **198**; watchlist tetap **40/40**. Seluruh **758** input mendapat satu audit state:158 qualifying,40 watchlist-qualifying,244 traded,33 wrapped-or-staked,78 versioned,62 exchange,143 other-excluded. Prioritas exclusion mengubah distribusi state, bukan fakta trading live.
- Lima kategori mendapat checkpoint riset spesifik:Risk Curators,Onchain Capital Allocator,Basis Trading,Prediction Market,Insurance. Dari198candidate,63memakai jalur baru; fallback generik tersisa28. Perbandingan162/269lama→28/198baru mencakup perubahan universe juga; bukan seluruh penurunan disebabkan teks farm.
- Biaya/eligibility tetap asumsi, bukan quote/fakta live.82/198masih memakai gas default uncertain. Jadwal28Nov–12Des2026dan horizon14hari adalah skenario historis beku, bukan jadwal personal baru atau tanda transaksi dilakukan.
- Proof menghindari duplikasi assumptions/parameters dan alternatif chain. Perwakilan mekanisme, jadwal, terms dan biaya tetap ada; ekspor menyimpan seluruh data.

## Model tidak diubah

Parent membandingkan keluaran dengan4835bb3pada input resmi identik:koefisien/model,validasi,curve dan nilai titik setiap kandidat yang dipertahankan **exact unchanged**. Pemilihan peer proxy berubah mengikuti universe audit; ini bukan probabilitas launch.

LOO fee+revenue1.1467603188865378. HoldoutA0.9516862764190035(n27);B1.6836253018399723(n29). Semuanya diagnostik retrospektif pascaseleksi, bukan skor judge. **Tidak ada skor dev baru**, tidak ada klaim mengalahkan87.4207%.

## Verifikasi lokal

- Strict RED→GREEN untuk kategori/prefix,5kategori farm dan proof compaction; log asli disimpan di scratch implementasi.
- **31tes PASS,0FAIL,0SKIP** pada Node22.23.5dan24.22.2, termasuk Chromium nyata dan source permission0444/0555.
- Tiga screenshot nyata dari198rows/758audit. File:// browser:cakupan watchlist,filter gabungan,sort,detail,CSV/evidence export; tanpa request eksternal/errorJS.
- Dua full build Node22 pada input resmi:10file byte-identik. Vendor tidak diubah.
- Dashboard source60.935byte; dossier text61.278/65.536byte,headroom4.258byte,semua source utuh.
- Dossier1.040.887byte,SHA256`26c0565a18afa8fa8bd33da1cfcc32fc0817c5b5a0808d612c8f33781e0c35e3`.
- PNG1440×1000:262.388/272.965/197.478byte. Vision API tidak tersedia; tidak mengklaim persetujuan visual independen.

## Pemeriksaan dan gate

`makefun check --commit <exact-sha> --json` wajib dijalankan tanpa bundle sesuai instruksi. Baseline pada kit terbaru gagal hanya`transcripts_present`; ini kondisi tanpa transkrip, bukan scorer/model failure. Hasil kandidat final disimpan di VOL result dan scratch, bukan dipalsukan sebagai full PASS. Tidak membuat bundle placeholder atau mengubah log/usage.

Review independen atas working-tree diff terhadap4835bb3dan generated exports sudah **PASS**:tidak ada security concern,logic error atau suggestion; bukti`independent-review.json`di scratch. Commit dan check exact-SHA dilaporkan di result VOL setelah dijalankan. Repo remote belum dipublikasikan dari sesi ini; autentikasi gh tidak ada. Tidak ada perintah login baru atau submit. Buka`artifacts/dashboard/index.html`untuk preview offline lengkap.

Input resmi SHA256`42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`;fixture tetap data-identik,whitespace berbeda.Vendor SHA256`9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e`.

Bukti lokal:`/home/ubuntu/.hermes/cache/scratch/token-radar-score-implementation-20261205/`(`verification-summary.json`,`integration-tests-node22.log`,`integration-tests-node24.log`,`capture.log`,RED/GREEN logs). Deadline menurut kit14Des2026 17:00WIB.
