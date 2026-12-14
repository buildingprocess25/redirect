# Backup

`migration-notice/` berisi isi repo ini sebelum diganti Handbook (commit
`4385af4`, tag `backup/migration-notice`): halaman "Halaman Telah Dipindahkan".
Folder ini tidak ikut build Vite, jadi tidak tampil di situs.

Untuk mengembalikan halaman notice:

```bash
git checkout backup/migration-notice -- index.html README.md
```

atau salin `migration-notice/index.html` ke root repo dan hapus file Handbook.
