import type {
  ApiSuccess,
  HandbookDivisionDto,
  HandbookDto,
  HandbookFileDto,
} from "@sparta/shared"

import { apiFetch, getApiUrl } from "@/lib/api-client"

export type Handbook = HandbookDto
export type HandbookDivision = HandbookDivisionDto
export type HandbookFile = HandbookFileDto

/** Teks di bawah judul "Handbook" pada sampul buku. */
export const HANDBOOK_COVER_SUBTITLE = "Building & Maintenance Department"

/** Kepanjangan BMES, dipakai sebagai nama divisi BMES. */
export const BMES_FULL_NAME = "Building, Maintenance & Energy System"

/** Nama divisi untuk ditampilkan: folder "BMES" di Drive tampil dengan kepanjangannya. */
export function getDivisionLabel(name: string) {
  return name.trim().toUpperCase() === "BMES" ? BMES_FULL_NAME : name
}

function filePath(fileId: string) {
  return `/v1/handbook/files/${encodeURIComponent(fileId)}`
}

/** `refresh` meminta server membaca Drive lagi, bukan memakai daftar tersimpan. */
export async function getHandbook({ refresh = false } = {}) {
  const result = await apiFetch<ApiSuccess<Handbook>>(
    refresh ? "/v1/handbook?refresh=1" : "/v1/handbook"
  )
  return result.data
}

/** Alamat file untuk tautan unduh atau buka di tab baru. */
export function getHandbookFileUrl(fileId: string) {
  return getApiUrl(filePath(fileId))
}

/** Versi ikut di alamat supaya sampul berganti setelah file diperbarui. */
export function getHandbookCoverUrl(file: HandbookFile) {
  return file.hasCover
    ? getApiUrl(
        `${filePath(file.id)}/cover?v=${encodeURIComponent(file.updatedAt)}`
      )
    : null
}

export function countFiles(division: HandbookDivision) {
  return division.chapters.reduce(
    (total, chapter) => total + chapter.files.length,
    0
  )
}

/** Divisi pembuka: yang pertama punya materi, atau divisi pertama. */
export function getInitialDivisionId(divisions: HandbookDivision[]) {
  return (
    divisions.find((division) => countFiles(division) > 0) ?? divisions[0]
  )?.id
}

/** Kelompokkan materi satu bab per subfolder Drive; folder null = langsung di bab. */
export function groupByFolder(files: HandbookFile[]) {
  const groups = new Map<string | null, HandbookFile[]>()
  for (const file of files) {
    groups.set(file.folder, [...(groups.get(file.folder) ?? []), file])
  }
  return [...groups].map(([folder, items]) => ({ folder, files: items }))
}

export function formatFileSize(bytes: number) {
  const kilobytes = bytes / 1024
  const [value, unit] =
    kilobytes < 1024 ? [kilobytes, "KB"] : [kilobytes / 1024, "MB"]
  return `${value.toLocaleString("id-ID", { maximumFractionDigits: unit === "KB" ? 0 : 1 })} ${unit}`
}
