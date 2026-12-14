import * as React from "react"
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  List,
  MousePointerClick,
} from "lucide-react"

import { DocumentCard } from "@/components/document-card"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  assembleDivisionPages,
  buildChapterRows,
  describeFile,
  fileCountLabel,
  formatPageRange,
  hasNoFiles,
  paginateRows,
  type DivisionPages,
  type HandbookChapterEntry,
  type HandbookRow,
  type HandbookSheet,
} from "@/lib/handbook-pages"
import {
  getDivisionLabel,
  getHandbookCoverUrl,
  getHandbookFileUrl,
  type HandbookDivision,
  type HandbookFile,
} from "@/lib/sparta-handbook"
import { cn } from "@/lib/utils"

/** Sisa tinggi yang disisakan di dasar halaman: bayangan dan cincin fokus kartu. */
const PAGE_SLACK_PX = 4

function padIndex(value: number) {
  return String(value).padStart(2, "0")
}

function SheetRow({
  row,
  withCover,
  onPlayVideo,
}: {
  row: HandbookRow
  withCover: boolean
  onPlayVideo?: (file: HandbookFile) => void
}) {
  if (row.type === "empty") {
    return (
      <li className="text-sm text-muted-foreground">
        Belum ada materi di bab ini.
      </li>
    )
  }

  if (row.type === "folder") {
    return (
      <li className="flex items-center gap-2">
        <Folder aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <h5 className="min-w-0 truncate text-sm font-medium">{row.name}</h5>
        <span className="shrink-0 text-xs text-muted-foreground">
          {row.continued ? "lanjutan" : `${row.count} materi`}
        </span>
      </li>
    )
  }

  return (
    <DocumentCard
      title={row.file.name}
      details={describeFile(row.file)}
      kind={row.file.kind}
      href={getHandbookFileUrl(row.file.id)}
      coverUrl={withCover ? getHandbookCoverUrl(row.file) : null}
      onPlay={onPlayVideo && (() => onPlayVideo(row.file))}
    />
  )
}

type HandbookSheetViewProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Nama divisi, tampil kecil di atas judul bab hanya di HP. */
  divisionLabel: string
  sheet: HandbookSheet
  /** false untuk salinan pengukur: tidak perlu memuat gambar sampul. */
  withCover?: boolean
  /** Dipanggil saat kartu video diklik; video diputar di popup, bukan tab baru. */
  onPlayVideo?: (file: HandbookFile) => void
}

/**
 * Satu halaman kanan buku: judul bab lalu materinya. Dipakai untuk menampilkan
 * halaman sungguhan dan, dengan HandbookMeasurer, untuk mengukur tingginya.
 */
function HandbookSheetView({
  divisionLabel,
  sheet,
  withCover = true,
  onPlayVideo,
  className,
  ...props
}: HandbookSheetViewProps) {
  if (sheet.chapterId === "") {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-muted-foreground">Belum ada materi</p>
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col gap-3", className)} {...props}>
      <div data-sheet-title className="flex flex-col gap-0.5">
        <span className="truncate text-xs text-muted-foreground md:hidden">
          {divisionLabel}
        </span>
        <h4 className="font-heading text-lg leading-snug font-medium">
          {sheet.chapterName}
        </h4>
      </div>
      <ul className="flex flex-col gap-2.5">
        {sheet.rows.map((row) => (
          <SheetRow
            key={row.key}
            row={row}
            withCover={withCover}
            onPlayVideo={onPlayVideo}
          />
        ))}
      </ul>
    </div>
  )
}

type HandbookMeasurerProps = {
  divisions: HandbookDivision[]
  onMeasure: (pages: Record<string, DivisionPages>) => void
}

/**
 * Menyusun halaman buku. Memasang salinan tak terlihat dari semua bab di dalam
 * badan halaman kanan (lihat prop `measure` IndexedBook), mengukur tinggi tiap
 * barisnya, lalu membaginya ke halaman-halaman yang tingginya persis tinggi
 * badan halaman. Diukur ulang saat ukuran layar atau isi daftar berubah.
 */
function HandbookMeasurer({ divisions, onMeasure }: HandbookMeasurerProps) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const lastResult = React.useRef("")
  const onMeasureRef = React.useRef(onMeasure)

  React.useEffect(() => {
    onMeasureRef.current = onMeasure
  }, [onMeasure])

  const measured = React.useMemo(
    () => divisions.filter((division) => !hasNoFiles(division)),
    [divisions]
  )

  const measure = React.useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const capacity = root.clientHeight - PAGE_SLACK_PX
    if (capacity <= 0) return

    const chapterEls = root.querySelectorAll<HTMLElement>(
      "[data-measure-chapter]"
    )
    const result: Record<string, DivisionPages> = {}
    let cursor = 0

    for (const division of measured) {
      const chapterPages = division.chapters.map((chapter) => {
        const chapterEl = chapterEls[cursor]
        cursor += 1
        const listEl = chapterEl?.querySelector("ul")
        if (!chapterEl || !listEl) return [[]]

        const rows = buildChapterRows(chapter)
        const heights = Array.from(
          listEl.children,
          (child) => child.getBoundingClientRect().height
        )
        const gap = parseFloat(getComputedStyle(listEl).rowGap) || 0
        // Ruang untuk baris = tinggi halaman dikurangi judul bab di atasnya.
        const listTop =
          listEl.getBoundingClientRect().top -
          chapterEl.getBoundingClientRect().top
        return paginateRows(rows, heights, capacity - listTop, gap)
      })
      result[division.id] = assembleDivisionPages(division, chapterPages)
    }

    const signature = JSON.stringify(result)
    if (signature === lastResult.current) return
    lastResult.current = signature
    onMeasureRef.current(result)
  }, [measured])

  React.useEffect(() => {
    const root = rootRef.current
    if (!root) return

    let timer: number | undefined
    const schedule = (delay: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, delay)
    }

    const frame = requestAnimationFrame(measure)
    // Ukuran layar atau isi berubah (mis. huruf selesai dimuat): ukur ulang
    // setelah perubahannya tenang.
    const observer = new ResizeObserver(() => schedule(120))
    observer.observe(root)
    if (root.firstElementChild) observer.observe(root.firstElementChild)
    void document.fonts?.ready.then(() => schedule(0))

    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [measure])

  return (
    <div ref={rootRef} className="h-full">
      <div className="flex flex-col gap-6">
        {measured.flatMap((division) =>
          division.chapters.map((chapter) => (
            <HandbookSheetView
              key={`${division.id}:${chapter.id}`}
              data-measure-chapter=""
              divisionLabel={getDivisionLabel(division.name)}
              sheet={{
                chapterId: chapter.id,
                chapterName: chapter.name,
                rows: buildChapterRows(chapter),
              }}
              withCover={false}
            />
          ))
        )}
      </div>
    </div>
  )
}

type ContentsProps = {
  chapters: HandbookChapterEntry[]
  /** Bab dari halaman yang sedang terbuka. */
  activeChapterId: string | null
  onSelectChapter: (chapter: HandbookChapterEntry) => void
}

/**
 * Halaman kiri buku sebagai daftar isi: nomor, nama divisi, lalu bab-bab yang
 * bisa diklik untuk melompat ke halamannya.
 */
function HandbookContentsPage({
  index,
  title,
  chapters,
  activeChapterId,
  onSelectChapter,
}: ContentsProps & {
  /** Nomor urut divisi di buku (mulai 0). */
  index: number
  title: string
}) {
  const totalFiles = chapters.reduce(
    (sum, chapter) => sum + chapter.fileCount,
    0
  )
  const isInteractive = chapters.some((chapter) => chapter.range !== null)

  return (
    <div className="flex h-full flex-col gap-5 py-8 pr-10 pl-8">
      <span
        aria-hidden="true"
        className="font-heading text-6xl leading-none font-medium text-transparent tabular-nums [-webkit-text-stroke:2px_rgb(29_34_38/0.18)]"
      >
        {padIndex(index + 1)}
      </span>
      <div className="flex flex-col gap-1.5">
        <h3 className="font-heading text-2xl leading-tight font-medium tracking-tight text-balance">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">
          {chapters.length > 0
            ? `${chapters.length} bab, ${fileCountLabel(totalFiles).toLowerCase()}`
            : fileCountLabel(0)}
        </p>
      </div>

      {chapters.length > 0 ? (
        <nav
          aria-label="Daftar isi"
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <p className="text-[0.68rem] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
            Daftar isi
          </p>
          <ol className="scrollbar-none flex min-h-0 flex-col overflow-y-auto border-t">
            {chapters.map((chapter, chapterIndex) => {
              const isActive = chapter.id === activeChapterId
              const page = formatPageRange(chapter.range)
              return (
                <li key={chapter.id}>
                  <button
                    type="button"
                    disabled={chapter.range === null}
                    onClick={() => onSelectChapter(chapter)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative flex w-full items-start gap-3 border-b py-2.5 pr-1 pl-3 text-left text-sm transition-colors duration-200 outline-none motion-reduce:transition-none",
                      "focus-visible:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset enabled:cursor-pointer enabled:hover:bg-primary/5",
                      isActive && "bg-primary/[0.06]"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary opacity-0 transition-opacity duration-200",
                        isActive && "opacity-100"
                      )}
                    />
                    <span className="w-5 shrink-0 pt-px text-xs text-primary tabular-nums">
                      {padIndex(chapterIndex + 1)}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span
                        className={cn(
                          "leading-snug",
                          isActive && "font-medium"
                        )}
                      >
                        {chapter.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {fileCountLabel(chapter.fileCount)}
                      </span>
                    </span>
                    {/* Titik-titik penghubung nama bab dengan nomor halamannya. */}
                    <span
                      aria-hidden="true"
                      className="mt-2.5 h-px min-w-3 flex-1 border-b border-dotted border-foreground/25"
                    />
                    <span className="shrink-0 pt-px text-xs text-muted-foreground tabular-nums">
                      {page}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 size-4 shrink-0 text-muted-foreground/50 transition duration-200 group-enabled:group-hover:translate-x-0.5 group-enabled:group-hover:text-primary motion-reduce:transition-none",
                        isActive && "text-primary"
                      )}
                    />
                  </button>
                </li>
              )
            })}
          </ol>
          {isInteractive ? (
            <p className="mt-auto flex items-center gap-2 pt-2 text-xs text-muted-foreground">
              <MousePointerClick
                aria-hidden="true"
                className="size-3.5 shrink-0"
              />
              Klik salah satu bab untuk melompat ke halamannya.
            </p>
          ) : null}
        </nav>
      ) : null}
    </div>
  )
}

/**
 * Daftar isi versi HP: halaman kiri buku tidak muat, jadi bab-bab dibuka dari
 * menu di bagian atas halaman.
 */
function HandbookChapterMenu({
  chapters,
  activeChapterId,
  onSelectChapter,
  className,
}: ContentsProps & { className?: string }) {
  if (chapters.every((chapter) => chapter.range === null)) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className={className}>
          <List data-icon="inline-start" />
          Daftar isi
          <ChevronDown data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[min(18rem,calc(100vw-2rem))]">
        <DropdownMenuLabel>Daftar isi</DropdownMenuLabel>
        {chapters.map((chapter, chapterIndex) => (
          <DropdownMenuItem
            key={chapter.id}
            disabled={chapter.range === null}
            onSelect={() => onSelectChapter(chapter)}
          >
            <span className="w-5 shrink-0 text-xs text-primary tabular-nums">
              {padIndex(chapterIndex + 1)}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 leading-snug",
                chapter.id === activeChapterId && "font-medium"
              )}
            >
              {chapter.name}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {formatPageRange(chapter.range)}
            </span>
            {chapter.id === activeChapterId ? (
              <Check aria-hidden="true" className="text-primary" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export {
  HandbookChapterMenu,
  HandbookContentsPage,
  HandbookMeasurer,
  HandbookSheetView,
}
