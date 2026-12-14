import { describe, expect, it } from "vitest"

import {
  assembleDivisionPages,
  buildChapterRows,
  EMPTY_DIVISION_PAGES,
  formatPageRange,
  getChapterEntries,
  paginateRows,
  type HandbookRow,
} from "@/lib/handbook-pages"
import type { HandbookDivision, HandbookFile } from "@/lib/sparta-handbook"

function file(id: string, folder: string | null = null): HandbookFile {
  return {
    id,
    name: id,
    format: "PDF",
    kind: "pdf",
    folder,
    sizeBytes: 1024,
    hasCover: false,
    updatedAt: "2026-12-10T02:38:47.256Z",
  }
}

const FILE_HEIGHT = 60
const FOLDER_HEIGHT = 20
const GAP = 10

function heightsOf(rows: HandbookRow[]) {
  return rows.map((row) =>
    row.type === "folder" ? FOLDER_HEIGHT : FILE_HEIGHT
  )
}

/** Ringkas halaman menjadi daftar kode: "F:A" judul subfolder, "F:A*" lanjutan. */
function summarize(pages: HandbookRow[][]) {
  return pages.map((page) =>
    page.map((row) => {
      if (row.type === "folder")
        return `F:${row.name}${row.continued ? "*" : ""}`
      return row.type === "file" ? row.file.id : "kosong"
    })
  )
}

describe("buildChapterRows", () => {
  it("menaruh judul subfolder sebelum materinya", () => {
    const rows = buildChapterRows({
      id: "c",
      name: "Bab",
      files: [file("a"), file("b", "ADVANCE"), file("c", "ADVANCE")],
    })
    expect(summarize([rows])).toEqual([["a", "F:ADVANCE", "b", "c"]])
  })

  it("memberi satu baris pesan untuk bab tanpa materi", () => {
    const rows = buildChapterRows({ id: "c", name: "Bab", files: [] })
    expect(rows.map((row) => row.type)).toEqual(["empty"])
  })
})

describe("paginateRows", () => {
  const rowsOf = (files: HandbookFile[]) =>
    buildChapterRows({ id: "c", name: "Bab", files })

  it("memuat semua baris di satu halaman bila muat", () => {
    const rows = rowsOf([file("a"), file("b")])
    const pages = paginateRows(rows, heightsOf(rows), 200, GAP)
    expect(summarize(pages)).toEqual([["a", "b"]])
  })

  it("membagi ke halaman baru bila tinggi melebihi kapasitas", () => {
    const rows = rowsOf([file("a"), file("b"), file("c")])
    // Dua materi = 130, tiga = 200.
    const pages = paginateRows(rows, heightsOf(rows), 150, GAP)
    expect(summarize(pages)).toEqual([["a", "b"], ["c"]])
  })

  it("tidak membiarkan judul subfolder sendirian di dasar halaman", () => {
    const rows = rowsOf([file("a", "A"), file("b", "A"), file("c", "B")])
    // Halaman 1: F:A + a + b = 20+60+60+20 = 160. Judul B + c tidak muat lagi.
    const pages = paginateRows(rows, heightsOf(rows), 180, GAP)
    expect(summarize(pages)).toEqual([
      ["F:A", "a", "b"],
      ["F:B", "c"],
    ])
  })

  it("mengulang judul subfolder bertanda lanjutan di halaman berikutnya", () => {
    const rows = rowsOf([file("a", "A"), file("b", "A"), file("c", "A")])
    // Tiap halaman hanya muat satu materi (+ judul subfolder).
    const pages = paginateRows(rows, heightsOf(rows), 100, GAP)
    expect(summarize(pages)).toEqual([
      ["F:A", "a"],
      ["F:A*", "b"],
      ["F:A*", "c"],
    ])
    const continued = pages[1][0]
    expect(continued.type === "folder" && continued.count).toBe(3)
  })

  it("tetap menaruh satu satuan di halaman meski lebih tinggi dari kapasitas", () => {
    const rows = rowsOf([file("a")])
    expect(summarize(paginateRows(rows, heightsOf(rows), 30, GAP))).toEqual([
      ["a"],
    ])
  })

  it("mengembalikan satu halaman kosong bila tidak ada baris", () => {
    expect(paginateRows([], [], 100, GAP)).toEqual([[]])
  })
})

describe("assembleDivisionPages", () => {
  const division: HandbookDivision = {
    id: "d",
    name: "Divisi",
    chapters: [
      { id: "satu", name: "Satu", files: [file("a")] },
      { id: "dua", name: "Dua", files: [file("b"), file("c")] },
    ],
  }

  it("mencatat halaman awal dan akhir tiap bab", () => {
    const pages = assembleDivisionPages(division, [
      [[buildChapterRows(division.chapters[0])[0]]],
      [
        [buildChapterRows(division.chapters[1])[0]],
        [buildChapterRows(division.chapters[1])[1]],
      ],
    ])
    expect(pages.sheets.map((sheet) => sheet.chapterId)).toEqual([
      "satu",
      "dua",
      "dua",
    ])
    expect(pages.chapterRanges).toEqual({
      satu: { start: 0, end: 0 },
      dua: { start: 1, end: 2 },
    })
  })

  it("menyusun daftar isi dengan nomor halaman", () => {
    const pages = assembleDivisionPages(division, [
      [[buildChapterRows(division.chapters[0])[0]]],
      [[], []],
    ])
    expect(
      getChapterEntries(division, pages).map((entry) => [
        entry.name,
        formatPageRange(entry.range),
      ])
    ).toEqual([
      ["Satu", "hal. 1"],
      ["Dua", "hal. 2–3"],
    ])
    expect(
      formatPageRange(getChapterEntries(division, null)[0].range)
    ).toBeNull()
  })

  it("memakai halaman kosong bila divisi tidak punya bab", () => {
    expect(
      assembleDivisionPages({ id: "x", name: "X", chapters: [] }, [])
    ).toBe(EMPTY_DIVISION_PAGES)
  })
})
