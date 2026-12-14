// Isi folder Handbook di Drive menjadi Divisi > Bab > Materi. Folder tingkat 1
// = divisi, tingkat 2 = bab, file di dalamnya = materi. Daftar disimpan di
// memori (tanpa database) dan dibaca ulang paling lama tiap CACHE_TTL_MS.
import type {
  HandbookChapterDto,
  HandbookDivisionDto,
  HandbookDto,
  HandbookFileDto,
  HandbookFileKind,
} from "../../src/shared/index.js"

import { HandbookError } from "./errors.js"
import {
  type DriveItem,
  type HandbookDrive,
  HandbookDriveError,
} from "./handbook-drive.js"

const CACHE_TTL_MS = 30_000
/** Tombol "Muat ulang" membaca Drive lagi, kecuali daftarnya baru saja dibaca. */
const MANUAL_REFRESH_MS = 10_000
/** Jeda sebelum mencoba Drive lagi setelah gagal, selama masih ada daftar lama. */
const RETRY_DELAY_MS = 30_000
const MAX_DEPTH = 6
const FOLDER_MIME = "application/vnd.google-apps.folder"
const GOOGLE_MIME_PREFIX = "application/vnd.google-apps."
const PDF_MIME = "application/pdf"
const GENERAL_NAME = "Umum"

/** File Google tidak punya isi biner, jadi diekspor. Jenis lain (Form, shortcut) dilewati. */
const GOOGLE_EXPORTS: Record<
  string,
  { format: string; mimeType: string; extension: string }
> = {
  document: { format: "Google Docs", mimeType: PDF_MIME, extension: "pdf" },
  presentation: {
    format: "Google Slides",
    mimeType: PDF_MIME,
    extension: "pdf",
  },
  drawing: { format: "Google Drawings", mimeType: PDF_MIME, extension: "pdf" },
  spreadsheet: {
    format: "Google Sheets",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: "xlsx",
  },
}

/** Format video yang bisa diputar langsung oleh browser. */
const VIDEO_MIMES = ["video/mp4", "video/webm", "video/ogg", "video/quicktime"]

/** Hanya jenis ini yang boleh tampil inline; SVG/HTML bisa memuat skrip. */
const INLINE_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]

type HandbookFile = {
  dto: HandbookFileDto
  fileName: string
  contentType: string
  exportMimeType: string | null
  thumbnailLink: string | null
}

type Snapshot = {
  divisions: HandbookDivisionDto[]
  files: Map<string, HandbookFile>
  syncedAt: number
}

const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" })
const byName = (a: DriveItem, b: DriveItem) => collator.compare(a.name, b.name)

/** Buang awalan urutan: "01 - Pondasi", "2. Atap", "3_Lantai". "3.1 Atap" tetap. */
export function displayName(name: string) {
  const trimmed = name.trim()
  return (
    trimmed.replace(/^\d{1,3}\s*(?:[-_)]|\.(?!\d))\s*/, "").trim() || trimmed
  )
}

function toFile(item: DriveItem, folder: string | null): HandbookFile | null {
  let title = item.name
  let fileName = item.name
  let format: string
  let contentType = item.mimeType
  let exportMimeType: string | null = null

  if (item.mimeType.startsWith(GOOGLE_MIME_PREFIX)) {
    const target =
      GOOGLE_EXPORTS[item.mimeType.slice(GOOGLE_MIME_PREFIX.length)]
    if (!target) return null
    format = target.format
    fileName = `${item.name}.${target.extension}`
    contentType = target.mimeType
    exportMimeType = target.mimeType
  } else {
    const extension = /\.([a-z0-9]{1,5})$/i.exec(item.name)
    if (extension) title = item.name.slice(0, extension.index)
    format = extension?.[1].toUpperCase() ?? "File"
  }

  const kind: HandbookFileKind =
    contentType === PDF_MIME
      ? "pdf"
      : INLINE_IMAGE_MIMES.includes(contentType)
        ? "image"
        : VIDEO_MIMES.includes(contentType)
          ? "video"
          : "download"

  return {
    dto: {
      id: item.id,
      name: displayName(title),
      format,
      kind,
      folder,
      sizeBytes: item.size ? Number(item.size) : null,
      hasCover: Boolean(item.thumbnailLink),
      updatedAt: item.modifiedTime,
    },
    fileName,
    contentType: kind === "download" ? "application/octet-stream" : contentType,
    exportMimeType,
    thumbnailLink: item.thumbnailLink ?? null,
  }
}

export class HandbookService {
  private readonly drive: HandbookDrive | null
  private readonly rootFolderId: string
  private readonly now: () => number
  private snapshot: Snapshot | null = null
  private refreshing: Promise<Snapshot> | null = null
  private retryAt = 0

  constructor(
    drive: HandbookDrive | null,
    rootFolderId: string,
    now: () => number = Date.now
  ) {
    this.drive = drive
    this.rootFolderId = rootFolderId
    this.now = now
  }

  async getHandbook({ refresh = false } = {}): Promise<HandbookDto> {
    const { snapshot, isStale } = await this.load(
      refresh ? MANUAL_REFRESH_MS : CACHE_TTL_MS
    )
    return {
      divisions: snapshot.divisions,
      syncedAt: new Date(snapshot.syncedAt).toISOString(),
      isStale,
    }
  }

  /**
   * Hanya file yang tercatat di dalam folder Handbook yang dibuka. Tanpa cek
   * ini, ID apa pun bisa membaca seluruh Drive kantor lewat token server.
   */
  async openFile(fileId: string, range: string | null = null) {
    const { snapshot } = await this.load()
    const file = snapshot.files.get(fileId)
    if (!this.drive || !file) throw this.fileNotFound()

    const isVideo = file.dto.kind === "video"
    try {
      // Hanya video yang dibaca sebagian-sebagian (memutar dan melompat).
      const response = await this.drive.openFile(
        fileId,
        file.exportMimeType,
        isVideo ? range : null
      )
      return {
        response,
        fileName: file.fileName,
        contentType: file.contentType,
        inline: file.dto.kind !== "download",
        isVideo,
      }
    } catch (error) {
      if (error instanceof HandbookDriveError) {
        if (error.status === 404) throw this.fileNotFound()
        if (error.status === 416) {
          throw new HandbookError(
            "Bagian video yang diminta tidak ada.",
            416,
            "HANDBOOK_RANGE_INVALID"
          )
        }
        if (
          error.status === 403 &&
          error.message.includes("exportSizeLimitExceeded")
        ) {
          throw new HandbookError(
            "Dokumen Google ini terlalu besar untuk dibuka di portal. Minta pengunggah menyimpannya sebagai PDF.",
            422,
            "HANDBOOK_FILE_TOO_LARGE"
          )
        }
      }
      console.error("[handbook] gagal membuka file:", error)
      throw this.unavailable()
    }
  }

  /**
   * Gambar halaman pertama. Tautan asli Drive bisa dibuka tanpa login, jadi
   * diteruskan lewat sini dan tidak pernah dikirim ke browser.
   */
  async openCover(fileId: string) {
    const { snapshot } = await this.load()
    const thumbnailLink = snapshot.files.get(fileId)?.thumbnailLink
    if (!this.drive || !thumbnailLink) throw this.fileNotFound()

    try {
      const response = await this.drive.openCover(thumbnailLink)
      const contentType = response.headers.get("content-type") ?? ""
      if (!INLINE_IMAGE_MIMES.includes(contentType)) throw this.fileNotFound()
      return { response, contentType }
    } catch (error) {
      if (error instanceof HandbookError) throw error
      console.error("[handbook] gagal membuka sampul:", error)
      throw this.unavailable()
    }
  }

  private async load(
    maxAgeMs = CACHE_TTL_MS
  ): Promise<{ snapshot: Snapshot; isStale: boolean }> {
    const cached = this.snapshot
    const now = this.now()
    if (cached && now - cached.syncedAt < maxAgeMs) {
      return { snapshot: cached, isStale: false }
    }
    if (cached && now < this.retryAt) {
      return { snapshot: cached, isStale: true }
    }
    if (!this.drive) {
      throw new HandbookError(
        "Handbook belum diatur di server. Hubungi admin SPARTA.",
        503,
        "HANDBOOK_NOT_CONFIGURED"
      )
    }

    try {
      // Permintaan bersamaan berbagi satu pembacaan Drive.
      this.refreshing ??= this.readDrive(this.drive).finally(() => {
        this.refreshing = null
      })
      this.snapshot = await this.refreshing
      return { snapshot: this.snapshot, isStale: false }
    } catch (error) {
      console.error("[handbook] gagal membaca Drive:", error)
      if (!cached) throw this.unavailable()
      this.retryAt = this.now() + RETRY_DELAY_MS
      return { snapshot: cached, isStale: true }
    }
  }

  private async readDrive(drive: HandbookDrive): Promise<Snapshot> {
    const children = new Map<string, DriveItem[]>()
    let level = [this.rootFolderId]
    for (let depth = 0; depth < MAX_DEPTH && level.length > 0; depth += 1) {
      const items = await drive.listChildren(level)
      for (const item of items) {
        const parent = item.parents?.find((id) => level.includes(id))
        if (!parent) continue
        children.set(parent, [...(children.get(parent) ?? []), item])
      }
      level = items
        .filter((item) => item.mimeType === FOLDER_MIME)
        .map((item) => item.id)
    }

    const files = new Map<string, HandbookFile>()
    const foldersIn = (id: string) =>
      (children.get(id) ?? [])
        .filter((item) => item.mimeType === FOLDER_MIME)
        .sort(byName)
    const filesIn = (id: string, folder: string | null) =>
      (children.get(id) ?? []).sort(byName).flatMap((item) => {
        const file = toFile(item, folder)
        if (!file) return []
        files.set(item.id, file)
        return [file.dto]
      })
    // Subfolder di dalam bab diratakan supaya tidak ada materi yang hilang.
    const filesDeep = (id: string, path: string[]): HandbookFileDto[] => [
      ...filesIn(id, path.length ? path.join(" / ") : null),
      ...foldersIn(id).flatMap((folder) =>
        filesDeep(folder.id, [...path, displayName(folder.name)])
      ),
    ]
    const general = (id: string): HandbookChapterDto[] => {
      const loose = filesIn(id, null)
      return loose.length
        ? [{ id: `umum-${id}`, name: GENERAL_NAME, files: loose }]
        : []
    }

    const divisions: HandbookDivisionDto[] = foldersIn(this.rootFolderId).map(
      (division) => ({
        id: division.id,
        name: displayName(division.name),
        chapters: [
          ...general(division.id),
          ...foldersIn(division.id).map((chapter) => ({
            id: chapter.id,
            name: displayName(chapter.name),
            files: filesDeep(chapter.id, []),
          })),
        ],
      })
    )
    const rootChapters = general(this.rootFolderId)
    if (rootChapters.length) {
      divisions.unshift({
        id: "umum",
        name: GENERAL_NAME,
        chapters: rootChapters,
      })
    }

    return { divisions, files, syncedAt: this.now() }
  }

  private fileNotFound() {
    return new HandbookError(
      "Materi tidak ditemukan. Mungkin sudah dipindahkan atau dihapus.",
      404,
      "HANDBOOK_FILE_NOT_FOUND"
    )
  }

  private unavailable() {
    return new HandbookError(
      "Google Drive sedang tidak bisa dibaca. Coba lagi beberapa saat.",
      503,
      "HANDBOOK_UNAVAILABLE"
    )
  }
}
