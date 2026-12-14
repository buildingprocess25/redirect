// Salinan tipe dari login-sparta apps/shared (api.ts + bagian Handbook di
// sparta.ts). Dipakai bersama oleh halaman web dan Vercel Functions di api/.

export type ApiSuccess<T> = {
  data: T
}

export type ApiError = {
  error: {
    code: string
    message: string
  }
}

/**
 * Cara web membuka materi Handbook: `pdf` dan `image` dibaca di portal,
 * `video` diputar langsung di portal, `download` (Word, Excel, PowerPoint,
 * dll.) diunduh.
 */
export type HandbookFileKind = "pdf" | "image" | "video" | "download"

export type HandbookFileDto = {
  id: string
  /** Judul tanpa ekstensi dan tanpa awalan urutan ("01 - "). */
  name: string
  /** Label jenis file untuk ditampilkan, mis. "PDF" atau "DOCX". */
  format: string
  kind: HandbookFileKind
  /** Nama subfolder bila file berada lebih dalam dari folder bab. */
  folder: string | null
  /** null untuk Google Docs/Slides/Sheets (Drive tidak memberi ukurannya). */
  sizeBytes: number | null
  /** true bila gambar sampul tersedia di /v1/handbook/files/:id/cover. */
  hasCover: boolean
  updatedAt: string
}

export type HandbookChapterDto = {
  id: string
  name: string
  files: HandbookFileDto[]
}

export type HandbookDivisionDto = {
  id: string
  name: string
  chapters: HandbookChapterDto[]
}

/** Isi folder Handbook di Google Drive (GET /v1/handbook). */
export type HandbookDto = {
  divisions: HandbookDivisionDto[]
  syncedAt: string
  /** true bila Drive sedang gagal dibaca dan ini daftar terakhir yang tersimpan. */
  isStale: boolean
}
