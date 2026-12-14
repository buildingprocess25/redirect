import {
  countFiles,
  formatFileSize,
  groupByFolder,
  type HandbookDivision,
  type HandbookFile,
} from "@/lib/sparta-handbook"

type HandbookChapter = HandbookDivision["chapters"][number]

const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" })

/** Keterangan satu materi: jenis, ukuran, dan tanggal pembaruan. */
export function describeFile(file: HandbookFile) {
  return [
    file.format,
    file.sizeBytes === null ? null : formatFileSize(file.sizeBytes),
    `Diperbarui ${dateFormat.format(new Date(file.updatedAt))}`,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** Satu baris di halaman kanan buku: judul subfolder, satu materi, atau pesan kosong. */
export type HandbookRow =
  | {
      type: "folder"
      key: string
      name: string
      count: number
      /** true bila subfolder ini sudah dimulai di halaman sebelumnya. */
      continued: boolean
    }
  | { type: "file"; key: string; file: HandbookFile }
  | { type: "empty"; key: string }

/** Satu halaman kanan buku: isinya selalu muat tanpa digulir. */
export type HandbookSheet = {
  chapterId: string
  chapterName: string
  rows: HandbookRow[]
}

export type HandbookChapterRange = { start: number; end: number }

/** Semua halaman satu divisi, bab demi bab, dan halaman awal tiap bab. */
export type DivisionPages = {
  sheets: HandbookSheet[]
  chapterRanges: Record<string, HandbookChapterRange>
}

/** Baris bab di daftar isi: nama, jumlah materi, dan halamannya. */
export type HandbookChapterEntry = {
  id: string
  name: string
  fileCount: number
  /** null selama halaman belum selesai disusun. */
  range: HandbookChapterRange | null
}

/** Divisi tanpa materi satu pun: satu halaman berisi pesan "Belum ada materi". */
export const EMPTY_DIVISION_PAGES: DivisionPages = {
  sheets: [{ chapterId: "", chapterName: "", rows: [] }],
  chapterRanges: {},
}

export function fileCountLabel(count: number) {
  return count === 0 ? "Belum ada materi" : `${count} materi`
}

/** Daftar baris satu bab: judul subfolder (bila ada) diikuti materinya. */
export function buildChapterRows(chapter: HandbookChapter): HandbookRow[] {
  if (chapter.files.length === 0) {
    return [{ type: "empty", key: `${chapter.id}:empty` }]
  }

  return groupByFolder(chapter.files).flatMap(({ folder, files }) => [
    ...(folder === null
      ? []
      : [
          {
            type: "folder" as const,
            key: `${chapter.id}:folder:${folder}`,
            name: folder,
            count: files.length,
            continued: false,
          },
        ]),
    ...files.map((file) => ({
      type: "file" as const,
      key: file.id,
      file,
    })),
  ])
}

/**
 * Bagi baris-baris satu bab ke halaman-halaman setinggi `capacity`.
 * `heights` = tinggi tiap baris, `gap` = jarak antarbaris. Aturannya:
 * - judul subfolder tidak pernah sendirian di dasar halaman (ikut materi pertamanya);
 * - materi subfolder yang berlanjut ke halaman berikutnya diberi judul subfolder
 *   lagi bertanda "lanjutan", setinggi judul subfolder lain di bab itu;
 * - halaman paling sedikit berisi satu satuan, sepanjang apa pun.
 */
export function paginateRows(
  rows: HandbookRow[],
  heights: number[],
  capacity: number,
  gap: number
): HandbookRow[][] {
  const folderHeight =
    heights[rows.findIndex((row) => row.type === "folder")] ?? 0
  const folderCounts = new Map<string, number>()
  for (const row of rows) {
    if (row.type === "folder") folderCounts.set(row.name, row.count)
  }

  // Satuan yang tidak dipisah: judul subfolder + materi pertamanya.
  const units: number[][] = []
  for (let index = 0; index < rows.length; index += 1) {
    if (rows[index].type === "folder" && index + 1 < rows.length) {
      units.push([index, index + 1])
      index += 1
    } else {
      units.push([index])
    }
  }

  const pages: HandbookRow[][] = []
  let page: HandbookRow[] = []
  let used = 0

  const layOut = (unit: number[]) => {
    const items = unit.map((index) => rows[index])
    const itemHeights = unit.map((index) => heights[index])
    const first = items[0]
    if (
      page.length === 0 &&
      pages.length > 0 &&
      first.type === "file" &&
      first.file.folder !== null
    ) {
      items.unshift({
        type: "folder",
        key: `${first.key}:lanjutan`,
        name: first.file.folder,
        count: folderCounts.get(first.file.folder) ?? 0,
        continued: true,
      })
      itemHeights.unshift(folderHeight)
    }
    const height =
      itemHeights.reduce((total, value) => total + value, 0) +
      gap * (items.length - 1)
    return { items, height }
  }

  for (const unit of units) {
    let { items, height } = layOut(unit)
    if (page.length > 0 && used + gap + height > capacity) {
      pages.push(page)
      page = []
      used = 0
      ;({ items, height } = layOut(unit))
    }
    used += (page.length > 0 ? gap : 0) + height
    page.push(...items)
  }
  if (page.length > 0) pages.push(page)

  return pages.length > 0 ? pages : [[]]
}

/** Susun halaman satu divisi dari halaman-halaman tiap babnya (berurutan). */
export function assembleDivisionPages(
  division: HandbookDivision,
  chapterPages: HandbookRow[][][]
): DivisionPages {
  const sheets: HandbookSheet[] = []
  const chapterRanges: Record<string, HandbookChapterRange> = {}

  division.chapters.forEach((chapter, index) => {
    const start = sheets.length
    for (const rows of chapterPages[index] ?? [[]]) {
      sheets.push({ chapterId: chapter.id, chapterName: chapter.name, rows })
    }
    chapterRanges[chapter.id] = { start, end: sheets.length - 1 }
  })

  return sheets.length > 0 ? { sheets, chapterRanges } : EMPTY_DIVISION_PAGES
}

/** Daftar isi sebuah divisi; halamannya diisi bila sudah disusun. */
export function getChapterEntries(
  division: HandbookDivision,
  pages: DivisionPages | null
): HandbookChapterEntry[] {
  return division.chapters.map((chapter) => ({
    id: chapter.id,
    name: chapter.name,
    fileCount: chapter.files.length,
    range: pages?.chapterRanges[chapter.id] ?? null,
  }))
}

/** Nomor halaman bab untuk daftar isi ("hal. 2–3"); null bila belum disusun. */
export function formatPageRange(range: HandbookChapterRange | null) {
  if (!range) return null
  return range.start === range.end
    ? `hal. ${range.start + 1}`
    : `hal. ${range.start + 1}–${range.end + 1}`
}

/** Divisi yang halamannya tidak perlu diukur karena tidak punya materi. */
export function hasNoFiles(division: HandbookDivision) {
  return countFiles(division) === 0
}
