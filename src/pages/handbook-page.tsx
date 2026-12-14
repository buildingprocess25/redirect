import * as React from "react"
import { FolderOpen, Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { AppShell } from "@/components/app-shell"
import { BlueprintBackdrop } from "@/components/blueprint-backdrop"
import {
  HandbookChapterMenu,
  HandbookContentsPage,
  HandbookMeasurer,
  HandbookSheetView,
} from "@/components/handbook-book-pages"
import { IndexedBook } from "@/components/indexed-book"
import { ScribbleUnderline } from "@/components/scribble-underline"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { VideoDialog } from "@/components/video-dialog"
import { ApiClientError } from "@/lib/api-client"
import {
  describeFile,
  EMPTY_DIVISION_PAGES,
  fileCountLabel,
  getChapterEntries,
  hasNoFiles,
  type DivisionPages,
  type HandbookChapterEntry,
} from "@/lib/handbook-pages"
import {
  getDivisionLabel,
  getHandbook,
  getHandbookCoverUrl,
  getHandbookFileUrl,
  getInitialDivisionId,
  HANDBOOK_COVER_SUBTITLE,
  type Handbook,
  type HandbookFile,
} from "@/lib/sparta-handbook"
import { cn } from "@/lib/utils"

/** Selang cek materi baru; server juga membaca ulang Drive paling cepat 30 detik. */
const AUTO_REFRESH_MS = 30_000

export function HandbookPage() {
  const [handbook, setHandbook] = React.useState<Handbook | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [page, setPage] = React.useState(0)
  const [isBookOpen, setIsBookOpen] = React.useState(false)
  // Video yang diputar di popup. File disimpan terpisah dari status buka supaya
  // judulnya tidak hilang selama popup menutup.
  const [video, setVideo] = React.useState<HandbookFile | null>(null)
  const [isVideoOpen, setIsVideoOpen] = React.useState(false)
  const playVideo = (file: HandbookFile) => {
    setVideo(file)
    setIsVideoOpen(true)
  }
  // Halaman tiap divisi, disusun HandbookMeasurer sesuai ukuran halaman buku.
  const [divisionPages, setDivisionPages] = React.useState<
    Record<string, DivisionPages>
  >({})
  const [isRefreshing, setIsRefreshing] = React.useState(false)

  const load = React.useCallback(async (refresh = false) => {
    try {
      setHandbook(await getHandbook({ refresh }))
      setError(null)
    } catch (cause) {
      setError(
        cause instanceof ApiClientError
          ? cause.message
          : "Handbook belum bisa dimuat. Periksa koneksi lalu coba lagi."
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // Muat di frame berikutnya: setState tidak dipanggil langsung di effect.
    const frame = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(frame)
  }, [load])

  // Materi yang baru diunggah muncul sendiri. Tab yang tidak dilihat tidak
  // ikut mengecek, tetapi langsung mengecek saat dibuka lagi.
  React.useEffect(() => {
    const refreshQuietly = async () => {
      if (document.hidden) return
      try {
        setHandbook(await getHandbook())
        setError(null)
      } catch {
        // Daftar yang sudah tampil tetap dipakai; dicoba lagi berikutnya.
      }
    }

    const timer = window.setInterval(refreshQuietly, AUTO_REFRESH_MS)
    document.addEventListener("visibilitychange", refreshQuietly)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", refreshQuietly)
    }
  }, [])

  const reload = () => {
    setIsLoading(true)
    void load(true)
  }

  // Muat ulang manual dari buku yang terbuka: server membaca folder Drive
  // lagi, untuk materi yang sudah diunggah tetapi belum terlihat.
  const refreshFromDrive = async () => {
    setIsRefreshing(true)
    try {
      setHandbook(await getHandbook({ refresh: true }))
      setError(null)
      toast.success("Daftar materi diperbarui")
    } catch (cause) {
      toast.error("Materi belum bisa dimuat ulang", {
        description:
          cause instanceof ApiClientError
            ? cause.message
            : "Periksa koneksi lalu coba lagi.",
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  const divisions = React.useMemo(() => handbook?.divisions ?? [], [handbook])
  // Divisi terpilih bisa hilang dari Drive setelah muat ulang.
  const selected = divisions.find((division) => division.id === selectedId)
  const isOpen = isBookOpen && selected !== undefined
  const findDivision = (id: string) =>
    divisions.find((division) => division.id === id)
  const tabs = divisions.map((division) => ({
    id: division.id,
    label: getDivisionLabel(division.name),
  }))

  const pagesOf = (division: Handbook["divisions"][number]) =>
    hasNoFiles(division)
      ? EMPTY_DIVISION_PAGES
      : (divisionPages[division.id] ?? null)
  const getPageCount = (id: string) => {
    const division = findDivision(id)
    return (division && pagesOf(division)?.sheets.length) || 0
  }
  // Ukuran layar bisa berubah dan memperpendek daftar halaman.
  const pageIndex = Math.max(
    0,
    Math.min(page, (selected ? getPageCount(selected.id) : 0) - 1)
  )
  const chapterEntriesOf = (id: string): HandbookChapterEntry[] => {
    const division = findDivision(id)
    return division ? getChapterEntries(division, pagesOf(division)) : []
  }

  const selectDivision = React.useCallback((id: string) => {
    setSelectedId(id)
    setPage(0)
    setIsBookOpen(true)
  }, [])
  const openBook = () => {
    if (selected) setIsBookOpen(true)
    else {
      const id = getInitialDivisionId(divisions)
      if (id) selectDivision(id)
    }
  }
  const closeBook = React.useCallback(() => setIsBookOpen(false), [])
  const navigateTo = (id: string, targetPage: number) => {
    setSelectedId(id)
    setPage(targetPage)
  }
  const goToChapter = (chapter: HandbookChapterEntry) => {
    if (chapter.range) setPage(chapter.range.start)
  }

  return (
    <AppShell
      fitViewport
      backdrop={
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 isolate overflow-hidden"
        >
          <BlueprintBackdrop />
        </div>
      }
    >
      {/* Satu layar: teks di atas dan buku di bawahnya. Mulai xl teks di kiri,
          dan area buku menutupi seluruh section: tertutup, buku di kanan teks;
          terbuka, buku memakai lebar penuh dan teksnya memudar. */}
      <section className="relative flex min-h-0 flex-1 flex-col gap-4 xl:justify-center">
        <div
          className={cn(
            "flex shrink-0 flex-col items-start gap-3 sm:gap-4 xl:w-[34rem] xl:gap-6 xl:transition-opacity xl:duration-500",
            // HP: layar sepenuhnya untuk buku. xl: memberi tempat buku terbuka.
            isOpen && "max-md:hidden xl:pointer-events-none xl:opacity-0"
          )}
        >
          <p className="text-sm font-medium text-primary">Handbook</p>
          {/* HP: "Panduan kerja B&M Department" selalu satu baris (ukuran huruf
              menyusut mengikuti lebar layar), "dalam satu tempat." di baris
              baru. xl: pecah setelah "B&M". */}
          <h1 className="font-heading text-[clamp(1.125rem,calc((100vw_-_2rem)/14.8),1.5rem)] leading-[1.1] font-medium tracking-tight text-balance sm:text-4xl">
            Panduan kerja B&amp;M <br className="max-xl:hidden" />
            Department <br className="sm:hidden" />
            dalam <ScribbleUnderline>satu tempat.</ScribbleUnderline>
          </h1>
          <p className="max-w-xl text-sm leading-6 text-pretty text-muted-foreground sm:text-base sm:leading-7">
            Materi dan panduan dari setiap sub-department, selalu sama dengan
            isi folder Handbook.
          </p>

          {isLoading && !handbook ? (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Loader2 className="size-4 animate-spin" />
              Memuat Handbook...
            </p>
          ) : null}

          {handbook && divisions.length > 0 && !error ? (
            <p className="text-sm text-muted-foreground">
              Klik buku atau salah satu sticky note-nya untuk membuka materi
              sub-department.
            </p>
          ) : null}

          {error ? (
            <Alert variant="destructive" className="max-w-xl">
              <AlertTitle>Handbook gagal dimuat</AlertTitle>
              <AlertDescription>
                <div className="flex flex-col items-start gap-3">
                  <span>{error}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={reload}
                    disabled={isLoading}
                  >
                    Coba lagi
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}

          {handbook?.isStale && !error ? (
            <Alert className="max-w-xl">
              <AlertTitle>Google Drive sedang tidak bisa dibaca</AlertTitle>
              <AlertDescription>
                Ini daftar terakhir yang tersimpan. Materi baru belum terlihat
                dan sebagian file mungkin belum bisa dibuka.
              </AlertDescription>
            </Alert>
          ) : null}

          {handbook && divisions.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <FolderOpen className="size-4 shrink-0" />
              Handbook masih kosong. Sub-department muncul setelah foldernya
              dibuat di dalam folder Handbook.
            </p>
          ) : null}
        </div>

        <IndexedBook
          title="Handbook"
          subtitle={HANDBOOK_COVER_SUBTITLE}
          tabs={tabs}
          activeTabId={selected?.id ?? null}
          pageIndex={pageIndex}
          isOpen={isOpen}
          onOpen={openBook}
          onClose={closeBook}
          onSelectTab={selectDivision}
          onChangePage={setPage}
          onNavigate={navigateTo}
          sectionLabel="Sub-department"
          getPageCount={getPageCount}
          measure={
            <HandbookMeasurer
              divisions={divisions}
              onMeasure={setDivisionPages}
            />
          }
          renderPageHeader={(id, sheetIndex) => {
            const division = findDivision(id)
            if (!division) return null
            const sheet = pagesOf(division)?.sheets[sheetIndex]
            const chapter = division.chapters.find(
              (entry) => entry.id === sheet?.chapterId
            )
            return (
              <>
                <HandbookChapterMenu
                  chapters={chapterEntriesOf(id)}
                  activeChapterId={sheet?.chapterId ?? null}
                  onSelectChapter={goToChapter}
                  className="md:hidden"
                />
                {chapter ? (
                  <span className="hidden text-xs whitespace-nowrap text-muted-foreground md:block">
                    {fileCountLabel(chapter.files.length)}
                  </span>
                ) : null}
              </>
            )
          }}
          headerActions={
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={refreshFromDrive}
                disabled={isRefreshing}
                aria-label="Muat ulang materi"
                className="md:hidden"
              >
                <RefreshCw
                  className={isRefreshing ? "animate-spin" : undefined}
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={refreshFromDrive}
                disabled={isRefreshing}
                title="Baca ulang isi folder Handbook"
                className="max-md:hidden"
              >
                <RefreshCw
                  data-icon="inline-start"
                  className={isRefreshing ? "animate-spin" : undefined}
                />
                Muat ulang
              </Button>
            </>
          }
          renderLeftPage={(id, sheetIndex) => {
            const division = findDivision(id)
            if (!division) return null
            return (
              <HandbookContentsPage
                index={divisions.indexOf(division)}
                title={getDivisionLabel(division.name)}
                chapters={chapterEntriesOf(id)}
                activeChapterId={
                  pagesOf(division)?.sheets[sheetIndex]?.chapterId ?? null
                }
                onSelectChapter={goToChapter}
              />
            )
          }}
          renderRightPage={(id, sheetIndex) => {
            const division = findDivision(id)
            const sheet = division && pagesOf(division)?.sheets[sheetIndex]
            return division && sheet ? (
              <HandbookSheetView
                divisionLabel={getDivisionLabel(division.name)}
                sheet={sheet}
                onPlayVideo={playVideo}
              />
            ) : null
          }}
          className="min-h-72 flex-1 xl:absolute xl:inset-0 xl:min-h-0 xl:[--aside:36.5rem]"
        />
      </section>
      {video ? (
        <VideoDialog
          open={isVideoOpen}
          onOpenChange={setIsVideoOpen}
          title={video.name}
          description={describeFile(video)}
          src={getHandbookFileUrl(video.id)}
          poster={getHandbookCoverUrl(video)}
        />
      ) : null}
    </AppShell>
  )
}
