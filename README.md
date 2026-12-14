# SPARTA Handbook (mandiri)

Halaman Handbook dari `login-sparta`, dipisah supaya bisa jalan sendiri di
Vercel tanpa login dan tanpa VPS. Tampilan, komponen, dan style disalin persis
dari `apps/web` (versi paket juga disamakan dengan lockfile login-sparta).

- `src/` — halaman React (Vite + Tailwind v4 + shadcn).
- `api/` — Vercel Functions, pengganti modul `handbook` di `apps/api`.
  Membaca folder Handbook di Google Drive lewat OAuth refresh token.
  File di `api/_lib/` bukan endpoint (awalan `_`).
- `vercel.json` — memetakan `/v1/handbook...` ke `api/handbook/*` supaya
  kode frontend sama dengan aslinya.

| Jalur di browser                   | Function            |
| ---------------------------------- | ------------------- |
| `/v1/handbook`                     | `api/handbook/index.ts` |
| `/v1/handbook/files/:id`           | `api/handbook/file.ts`  |
| `/v1/handbook/files/:id/cover`     | `api/handbook/cover.ts` |

## Jalankan di lokal

```bash
cp .env.example .env.local   # isi 4 nilai Drive
pnpm install
pnpm dev
```

`pnpm dev` menjalankan handler API yang sama lewat middleware Vite, jadi tidak
perlu `vercel dev`.

## Deploy ke Vercel

1. Push folder ini ke repo GitHub, lalu **Add New Project** di Vercel dan pilih
   repo-nya (atau jalankan `vercel` dari folder ini). Framework terdeteksi Vite.
2. Di **Settings > Environment Variables**, isi (Production + Preview):
   - `DRIVE_CDN_CLIENT_ID`
   - `DRIVE_CDN_CLIENT_SECRET`
   - `DRIVE_CDN_REFRESH_TOKEN`
   - `HANDBOOK_DRIVE_FOLDER_ID`
3. Deploy (atau Redeploy setelah env diisi).

## Catatan

- **Tanpa login.** Siapa pun yang punya link bisa membaca dan mengunduh
  materi di folder Handbook. Hanya file yang tercatat di folder Handbook yang
  bisa dibuka; ID file lain ditolak 404.
- **Token Drive punya akses tulis ke seluruh Drive kantor.** Simpan hanya di
  env Vercel, jangan di-commit. `api/_lib/handbook-drive.ts` hanya boleh
  berisi operasi GET.
- File dan video diteruskan sebagai stream, jadi tidak kena batas 4,5 MB
  respons Vercel. Durasi function maksimal 300 detik (Hobby); video panjang
  tetap jalan karena browser meminta potongan berikutnya.
- Daftar materi disimpan CDN Vercel 30 detik (`s-maxage=30`), tombol
  "Muat ulang" selalu membaca Drive lagi.
- Region function `sin1` (Singapura) supaya dekat dengan pengguna di Indonesia.
