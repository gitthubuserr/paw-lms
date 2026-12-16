# PAW LMS — Learning Management System

Aplikasi web Learning Management System (LMS) modern untuk pengelolaan kelas, peserta, materi pembelajaran, penilaian tugas, serta dashboard akademik berbasis peran (**Administrator**, **Dosen**, dan **Mahasiswa**).

---

## Teknologi Utama

| Lapisan | Teknologi |
| --- | --- |
| **Frontend** | Next.js 16 (App Router, `output: 'standalone'`), React 19, TypeScript, Tailwind CSS v4, Motion, Recharts, Lucide, Sonner, `cmdk` |
| **Backend** | NestJS 12 dengan adapter Express (`@nestjs/platform-express`), TypeScript, Passport JWT, `class-validator`, Swagger/OpenAPI |
| **ORM & Database** | Prisma ORM 6, PostgreSQL 17 dengan 7 tabel relasional (`users`, `classes`, `enrollments`, `materials`, `assignments`, `submissions`, `grades`) |
| **Kontainerisasi & Infrastruktur** | Docker & Docker Compose (`docker-compose.yml` untuk lokal, `docker-compose.prod.yml` untuk produksi), Reverse Proxy Nginx + HTTPS/TLS |

---

## Peran Pengguna & Modul Utama

1. **Administrator (`ADMIN`)**
   - Dashboard komposisi pengguna (Mahasiswa Aktif, Dosen Aktif, Administrator Aktif, Akun Nonaktif).
   - Manajemen pengguna penuh (buat akun dosen/mahasiswa/admin, ubah profil/peran, aktifkan/nonaktifkan, hapus).
   - Manajemen mata kuliah & dosen pengampu (`POST`/`PATCH`/`DELETE /api/classes`) serta pendaftaran peserta massal (`Kelola Mahasiswa`).
   - Akses pemantauan materi, peserta kelas, dan rekap penilaian seluruh kelas.

2. **Dosen (`LECTURER`)**
   - Dashboard pengajaran: ringkasan kelas diampu, total mahasiswa unik, total materi, antrean & progres penilaian aktual, dan materi terbaru.
   - Akses detail kelas yang diampu, pengelolaan peserta kelas di tab Peserta, unggah/edit/hapus materi (file lokal hingga 25 MB atau tautan eksternal), serta input/edit/hapus nilai & umpan balik mahasiswa beserta grafik distribusi huruf mutu (`A`–`E`).

3. **Mahasiswa (`STUDENT`)**
   - Dashboard belajar: kelas yang diikuti, tugas dengan tenggat terdekat, tren nilai terbaru, dan materi terbaru.
   - Halaman **Kelas Saya** (`/my-classes`), pratinjau & unduh materi terautentikasi, serta **Rekap Nilai** (`/grades`).

---

## Aspek Keamanan Aplikasi

- **Hashing Kata Sandi:** Menggunakan `bcryptjs` dengan cost factor **12** (`BCRYPT_ROUNDS = 12`).
- **Autentikasi & Cookie JWT:** Token JWT disimpan pada cookie `httpOnly` dengan atribut `SameSite=Lax` dan `Secure` (aktif otomatis pada produksi via `COOKIE_SECURE=true` dan `TRUST_PROXY=true`), serta mendukung header `Authorization: Bearer`.
- **Otorisasi Berlapis (RBAC & Ownership):** Global `JwtAuthGuard` dan `RolesGuard` aktif secara default untuk seluruh endpoint (kecuali endpoint `@Public()` seperti login/register/health), dilengkapi pengecekan kepemilikan kelas & kepesertaan (`enrollments`) di lapisan service.
- **Validasi Input Ketat:** Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) mencegah properti liar dan injeksi parameter tak terduga.
- **Keamanan Query Database:** Menggunakan Prisma ORM berparameter untuk seluruh akses PostgreSQL (terlindung dari SQL injection).
- **Keamanan Upload & Unduhan Berkas:**
  - Static serving publik `/uploads/` ditutup; seluruh file lokal diakses melalui endpoint terautentikasi (`/api/materials/:id/download` & `?inline=1`).
  - Validasi ekstensi/MIME file dan batas ukuran maksimal **25 MB**, proteksi anti *path traversal*, serta pembersihan otomatis *orphan file* melalui `CleanupUploadedFileInterceptor` bila validasi gagal.
- **Rate Limiting & Header Keamanan:** Proteksi `helmet` dan `@nestjs/throttler` (global + batas ketat khusus endpoint autentikasi).
- **Data Seed Aman:** Data bawaan pada `backend/prisma/seed.ts` sepenuhnya menggunakan akun dan data fiktif tanpa informasi pribadi nyata, serta bersifat idempoten (`upsert`).

---

## Cara Menjalankan di Lokal (Development)

### Prasyarat
- **Node.js** versi `20.19+` atau `22 LTS`
- **PostgreSQL 17** (disarankan melalui **Docker** menggunakan `docker-compose.yml`)

### 1. Clone Repo & Nyalakan Database
```bash
git clone https://github.com/gitthubuserr/paw-lms.git
cd paw-lms
docker compose up -d
```
> `docker-compose.yml` menjalankan PostgreSQL 17 dengan user `postgres`, password `postgres`, dan database `paw_lms` pada port `5432` (selaras dengan default `backend/.env.example`).
> Jika menggunakan `docker-compose.dev.yml` (`lms:lms_password@localhost:5432/lms_db`) atau PostgreSQL lokal lain, sesuaikan `DATABASE_URL` pada `backend/.env`.

### 2. Jalankan Backend (NestJS + Prisma 6)
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run start:dev
```
Buka `http://localhost:3001/api/health` dan pastikan respons menampilkan `"status": "ok"`. Dokumentasi Swagger tersedia di `http://localhost:3001/api/docs` (khusus non-produksi).

### 3. Jalankan Frontend (Next.js)
Buka terminal baru dari folder root repo:
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```
Pastikan `frontend/.env.local` memuat `NEXT_PUBLIC_API_URL=http://localhost:3001/api`, lalu buka `http://localhost:3000`.

### Utilitas Pengembangan
- **GUI Database:** `npx prisma studio` di folder `backend/` (`http://localhost:5555`).
- **Hentikan Database Lokal:** `docker compose down` dari root repo.
- **Pengujian & Validasi:**
  - Backend: `npm run lint`, `npm test`, `npm run build`
  - Frontend: `npm run check:all` (ESLint + `tsc --noEmit` + `next build`)

---

## Panduan Deployment Docker Produksi

Stack produksi menggunakan `docker-compose.prod.yml` dengan file konfigurasi `.env.prod` (di luar Git).

### Catatan Arsitektur & Keamanan Produksi
- **PostgreSQL Terisolasi:** Service `postgres` tidak memetakan port ke host/internet dan hanya dapat diakses dari jaringan internal Docker (`lms_net`).
- **Bind Loopback untuk Reverse Proxy:** `paw-lms-frontend` (`127.0.0.1:3000`) dan `paw-lms-backend` (`127.0.0.1:3001`) hanya dibuka di loopback host untuk diteruskan oleh Reverse Proxy **Nginx + HTTPS/TLS** (atau Cloudflare Tunnel).
- **Volume Persisten:** Data database disimpan di volume `postgres_prod_data` dan file unggahan disimpan di volume `lms_uploads`, sehingga aman saat container di-rebuild.
- **Ketahanan Layanan:** Seluruh service memakai `restart: unless-stopped` dan healthcheck (`postgres` & `backend`).

### 1. Siapkan Environment Produksi
```bash
cp .env.prod.example .env.prod
```
Edit `.env.prod` dan pastikan seluruh nilai rahasia (`POSTGRES_PASSWORD`, `JWT_SECRET` minimal 32 karakter acak, `CORS_ORIGIN`, dan kredensial seed admin) sudah diganti dengan nilai produksi yang kuat.

### 2. Build & Jalankan Container Produksi
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

### 3. Jalankan Migrasi & Seed Database
```bash
# Terapkan migrasi Prisma
docker compose --env-file .env.prod -f docker-compose.prod.yml exec backend npx prisma migrate deploy

# (Opsional, idempoten) Inisialisasi akun admin awal & data demo
docker compose --env-file .env.prod -f docker-compose.prod.yml exec backend npx prisma db seed
```

### 4. Memantau Status & Logs
```bash
# Cek status dan health container
docker compose --env-file .env.prod -f docker-compose.prod.yml ps

# Lihat log secara real-time
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f backend frontend
```

### 5. Menghentikan Layanan Produksi
```bash
# Menghentikan container tanpa menghapus volume data (postgres_prod_data & lms_uploads tetap aman)
docker compose --env-file .env.prod -f docker-compose.prod.yml down
```
> Hindari menjalankan `down -v` di server produksi karena akan menghapus volume database dan seluruh berkas unggahan.

---

## Aturan Kolaborasi Git

- Buat branch terpisah untuk setiap fitur atau perbaikan (`git checkout -b feat/nama-modul` atau `fix/nama-perbaikan`), lalu ajukan perubahan ke `main` melalui Pull Request.
- **Jangan pernah commit** file rahasia (`.env`, `.env.local`, `.env.prod`) maupun artefak build/sementara.
- Koordinasikan terlebih dahulu sebelum mengubah `backend/prisma/schema.prisma`, migrasi database, atau versi Prisma (`6.x`).
- Pastikan seluruh pengecekan (`backend`: `npm run lint`, `npm test`, `npm run build`; `frontend`: `npm run check:all`) lulus tanpa error sebelum commit/push.
