import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Ke mana sebuah tombol halaman membawa pembaca: "page" = halaman lain di
 * bagian yang sama, "section" = bagian lain (bernama `label`).
 */
type BookPagerTarget = { kind: "page" } | { kind: "section"; label: string }

type BookPagerProps = {
  /** Halaman yang tampak (mulai 0) dan jumlah halaman di bagiannya. */
  page: number
  pageCount: number
  /** null = tidak ada tujuan (awal atau akhir buku). */
  prev: BookPagerTarget | null
  next: BookPagerTarget | null
  /** Sebutan bagian, mis. "Sub-department". */
  sectionLabel: string
  onPrev: () => void
  onNext: () => void
}

/**
 * Tombol halaman di dasar halaman kanan buku. Pindah halaman di bagian yang
 * sama berupa tombol abu-abu biasa; pindah ke bagian lain berupa tombol merah
 * bertanda panah ganda yang menyebut nama bagian tujuannya.
 */
function BookPager({
  page,
  pageCount,
  prev,
  next,
  sectionLabel,
  onPrev,
  onNext,
}: BookPagerProps) {
  const crossesSection = prev?.kind === "section" || next?.kind === "section"
  // Satu halaman saja: "Halaman 1 dari 1" tidak berguna, ruangnya untuk tombol.
  const hasPages = pageCount > 1

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-1 px-2 md:gap-3 md:px-6">
      <PagerButton
        direction="prev"
        target={prev}
        sectionLabel={sectionLabel}
        showDisabled={hasPages}
        onClick={onPrev}
      />
      {hasPages ? (
        <span
          className={cn(
            // Mengisi ruang di antara kedua tombol, nomornya di tengah.
            "shrink-0 grow text-center text-xs text-muted-foreground tabular-nums",
            // HP: ruangnya dipakai nama bagian tujuan.
            crossesSection && "max-md:hidden"
          )}
        >
          Halaman {page + 1} dari {pageCount}
        </span>
      ) : (
        <span className="grow" />
      )}
      <PagerButton
        direction="next"
        target={next}
        sectionLabel={sectionLabel}
        showDisabled={hasPages}
        onClick={onNext}
      />
    </div>
  )
}

function PagerButton({
  direction,
  target,
  sectionLabel,
  showDisabled,
  onClick,
}: {
  direction: "prev" | "next"
  target: BookPagerTarget | null
  sectionLabel: string
  /** Tampilkan tombol mati bila tidak ada tujuan (supaya tata letak tetap). */
  showDisabled: boolean
  onClick: () => void
}) {
  const isPrev = direction === "prev"

  if (target?.kind === "section") {
    const Icon = isPrev ? ChevronsLeft : ChevronsRight
    const caption = `${sectionLabel} ${isPrev ? "sebelumnya" : "berikutnya"}`
    return (
      <Button
        type="button"
        variant="ghost"
        size="lg"
        onClick={onClick}
        title={`${caption}: ${target.label}`}
        aria-label={`${caption}: ${target.label}`}
        className="min-w-0 shrink text-primary hover:bg-primary/10 hover:text-primary"
      >
        {isPrev ? <Icon data-icon="inline-start" /> : null}
        <span
          className={cn(
            "flex min-w-0 flex-col leading-tight",
            isPrev ? "items-start text-left" : "items-end text-right"
          )}
        >
          <span className="max-w-full truncate text-[0.625rem] font-normal text-primary/70 max-md:hidden">
            {caption}
          </span>
          <span className="max-w-full truncate text-xs font-medium">
            {target.label}
          </span>
        </span>
        {isPrev ? null : <Icon data-icon="inline-end" />}
      </Button>
    )
  }

  if (!target && !showDisabled) return <span />

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={!target}
      onClick={onClick}
      aria-label={isPrev ? "Halaman sebelumnya" : "Halaman berikutnya"}
      className="text-xs"
    >
      {isPrev ? <ChevronLeft data-icon="inline-start" /> : null}
      <span className="max-md:sr-only">
        {isPrev ? "Sebelumnya" : "Berikutnya"}
      </span>
      {isPrev ? null : <ChevronRight data-icon="inline-end" />}
    </Button>
  )
}

export { BookPager }
export type { BookPagerTarget }
