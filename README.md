# Sistem Informasi Manajemen Bengkel Body Repair — Bengkel Toyota 86

Aplikasi web lokal berbasis **Node.js**, **Express**, **MongoDB**, **HTML**, **Bootstrap 5**, **CSS**, dan **JavaScript** untuk proyek UAS Basis Data (Muh. Taqiy Ananta Fauzan — NIM 25051204166, S1 Teknik Informatika, Universitas Negeri Surabaya).

## Fitur Utama
- **Dashboard Operasional & Peringatan Stok Kritis** (termasuk kode warna dan ukuran kemasan cat/bahan, Mode Terang & Mode Gelap).
- **CRUD Pelanggan & Kendaraan** dengan pencarian `$regex`.
- **Penerimaan Servis & Progress Kendaraan** dengan penugasan multi-teknisi, pembaruan persentase progress, serta lampiran foto dokumentasi bengkel (*hover preview*, *lightbox*, dan unggah foto).
- **Manajemen Teknisi & Absensi Harian** (`Hadir`, `Lembur`, `Izin`, `Sakit`, `Alpa`).
- **Inventaris Material, Supplier Bahan, & Restock Otomatis** (`$inc`).
- **Pencatatan Pembayaran Servis**.
- **6 Laporan Aggregation Pipeline MongoDB** (`GET /api/laporan/agregasi`).

## Cara Menjalankan
1. Pastikan layanan MongoDB berjalan di `mongodb://127.0.0.1:27017` dan database `bengkel_toyota_86` sudah diinisialisasi.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Jalankan server:
   ```bash
   npm start
   ```
4. Buka di browser: `http://localhost:3000`
