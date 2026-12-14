import * as React from "react"
import { X } from "lucide-react"

import alfamartLogo from "@/assets/alfamart-logo.png"
import spartaLogo from "@/assets/Building-Logo.png"
import { BookPager, type BookPagerTarget } from "@/components/book-pager"
import { FasciaStripe } from "@/components/fascia-stripe"
import { StorefrontElevation } from "@/components/storefront-elevation"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type IndexedBookTab = {
  id: string
  label: string
}

type IndexedBookProps = {
  title: string
  subtitle: string
  /** Sticky note di sisi kanan buku, satu per bagian, berurutan. */
  tabs: IndexedBookTab[]
  /** Bagian yang sedang dibuka; kosong = belum ada yang dipilih. */
  activeTabId: string | null
  /** Halaman yang terbuka di dalam bagian itu (mulai 0). */
  pageIndex: number
  isOpen: boolean
  /** Klik pada sampul buku yang masih tertutup. */
  onOpen: () => void
  onClose: () => void
  onSelectTab: (id: string) => void
  /** Pindah halaman di dalam bagian yang terbuka. */
  onChangePage: (page: number) => void
  /** Pindah ke halaman tertentu di bagian lain (tombol halaman di ujung bagian). */
  onNavigate: (tabId: string, page: number) => void
  /** Sebutan satu bagian untuk tombol halaman, mis. "Sub-department". */
  sectionLabel?: string
  /** Jumlah halaman kanan sebuah bagian; 0 = belum diketahui. */
  getPageCount: (tabId: string) => number
  /** Halaman kiri (sisi dalam sampul) untuk satu halaman. Hanya di layar md+. */
  renderLeftPage: (tabId: string, page: number) => React.ReactNode
  /** Isi halaman kanan. Harus muat di badan halaman tanpa digulir. */
  renderRightPage: (tabId: string, page: number) => React.ReactNode
  /** Teks pendek di bagian atas halaman kanan. */
  renderPageHeader?: (tabId: string, page: number) => React.ReactNode
  /** Tombol tambahan di bagian atas halaman kanan, sebelum tombol tutup. */
  headerActions?: React.ReactNode
  /**
   * Konten tak terlihat yang dipasang di badan halaman kanan dengan ukuran
   * badan halaman terbuka (lebar dan tingginya tetap, tidak ikut animasi
   * buka-tutup). Untuk mengukur tinggi isi saat membagi halaman.
   */
  measure?: React.ReactNode
  className?: string
}

/** Sepasang halaman yang tampak: bagian dan halaman di dalamnya. */
type BookSpread = { tabId: string; page: number }

type PageTurn = {
  from: BookSpread
  to: BookSpread
  direction: "forward" | "backward"
  key: number
}

const PAGE_SHADOW =
  "shadow-[0_1px_2px_rgb(16_24_32/0.08),0_20px_40px_-16px_rgb(16_24_32/0.4),0_56px_96px_-40px_rgb(16_24_32/0.5)]"

/** Tebal tumpukan kertas di tepi buku: tiap lapis sedikit bergeser. */
const STACK_LAYERS = [
  { offset: "6px", tone: "bg-[#dde1e4]", shadow: PAGE_SHADOW },
  { offset: "4px", tone: "bg-white", shadow: "" },
  { offset: "2px", tone: "bg-[#eef0f1]", shadow: "" },
]

/**
 * Buku panduan bersampul gambar kerja toko ala SPARTA, dengan sticky note
 * yang terselip di antara halamannya. Klik sampul atau sticky note: sampul
 * terbuka, lalu halaman menampilkan bagian terkait. Pindah sticky note atau
 * halaman saat buku terbuka membalik lembar ke depan atau ke belakang sesuai
 * urutannya. Halaman kanan tidak pernah digulir: isi yang panjang dibagi ke
 * beberapa halaman (lihat `measure`), dengan tombol halaman di dasarnya.
 *
 * Ukuran dan posisi diatur kelas .indexed-book di index.css (container query):
 * - md ke atas: dua halaman, sampul tertutup tepat di tengah wadah.
 * - Di bawah md: satu halaman yang memenuhi wadah saat terbuka.
 */
function IndexedBook({
  title,
  subtitle,
  tabs,
  activeTabId,
  pageIndex,
  isOpen,
  onOpen,
  onClose,
  onSelectTab,
  onChangePage,
  onNavigate,
  sectionLabel = "Bagian",
  getPageCount,
  renderLeftPage,
  renderRightPage,
  renderPageHeader,
  headerActions,
  measure,
  className,
}: IndexedBookProps) {
  const [turn, setTurn] = React.useState<PageTurn | null>(null)
  const [shown, setShown] = React.useState({
    tabId: activeTabId,
    page: pageIndex,
    isOpen,
  })

  // Bagian atau halaman berganti saat buku sudah terbuka: balik lembar. Baru
  // dibuka dari sampul tertutup: cukup sampulnya yang terbuka.
  if (
    shown.tabId !== activeTabId ||
    shown.page !== pageIndex ||
    shown.isOpen !== isOpen
  ) {
    setShown({ tabId: activeTabId, page: pageIndex, isOpen })
    if (isOpen && shown.isOpen && shown.tabId && activeTabId) {
      const order = tabs.map((tab) => tab.id)
      const distance =
        order.indexOf(activeTabId) - order.indexOf(shown.tabId) ||
        pageIndex - shown.page
      // Halaman lama bisa sudah tidak ada setelah susunannya berubah (mis.
      // layar diputar): ganti tanpa membalik lembar.
      const fromExists = shown.page < getPageCount(shown.tabId)
      if (distance !== 0 && fromExists) {
        setTurn({
          from: { tabId: shown.tabId, page: shown.page },
          to: { tabId: activeTabId, page: pageIndex },
          direction: distance > 0 ? "forward" : "backward",
          key: (turn?.key ?? 0) + 1,
        })
      }
    } else if (!isOpen) {
      setTurn(null)
    }
  }

  // Selama lembar dibalik, halaman di bawahnya sudah atau masih menampilkan
  // halaman lama/baru, persis seperti buku sungguhan.
  const activeSpread: BookSpread | null = activeTabId
    ? { tabId: activeTabId, page: pageIndex }
    : null
  const isForward = turn?.direction === "forward"
  const leftSpread = turn ? (isForward ? turn.from : turn.to) : activeSpread
  const rightSpread = turn ? (isForward ? turn.to : turn.from) : activeSpread
  const leafFront = turn ? (isForward ? turn.from : turn.to) : null
  const leafBack = turn ? (isForward ? turn.to : turn.from) : null

  // Tombol halaman: selama masih ada halaman di bagian ini, geser satu halaman;
  // di ujung bagian, lanjut ke bagian berikutnya/sebelumnya.
  const findNeighbor = (tabId: string, direction: 1 | -1) =>
    tabs[tabs.findIndex((tab) => tab.id === tabId) + direction] ?? null
  const getPagerTargets = (spread: BookSpread) => {
    const prevTab = spread.page > 0 ? null : findNeighbor(spread.tabId, -1)
    const nextTab =
      spread.page < getPageCount(spread.tabId) - 1
        ? null
        : findNeighbor(spread.tabId, 1)
    const asTarget = (
      isPage: boolean,
      tab: IndexedBookTab | null
    ): BookPagerTarget | null =>
      isPage ? { kind: "page" } : tab && { kind: "section", label: tab.label }
    return {
      prevTab,
      nextTab,
      prev: asTarget(spread.page > 0, prevTab),
      next: asTarget(spread.page < getPageCount(spread.tabId) - 1, nextTab),
    }
  }
  const step = (spread: BookSpread, direction: 1 | -1) => {
    const { prevTab, nextTab } = getPagerTargets(spread)
    const tab = direction === 1 ? nextTab : prevTab
    if (tab) {
      onNavigate(
        tab.id,
        direction === 1 ? 0 : Math.max(getPageCount(tab.id) - 1, 0)
      )
    } else if (
      direction === 1
        ? spread.page < getPageCount(spread.tabId) - 1
        : spread.page > 0
    ) {
      onChangePage(spread.page + direction)
    }
  }

  // Papan ketik: Esc menutup, panah kiri/kanan membalik halaman.
  const stepActiveRef = React.useRef<(direction: 1 | -1) => void>(() => {})
  React.useEffect(() => {
    stepActiveRef.current = (direction) => {
      if (activeSpread) step(activeSpread, direction)
    }
  })
  React.useEffect(() => {
    if (!isOpen) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      // Papan ketik milik popup (mis. pemutar video) dan kolom isian.
      if (
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], video, input, textarea')
      ) {
        return
      }
      if (event.key === "Escape") onClose()
      else if (event.key === "ArrowLeft") stepActiveRef.current(-1)
      else if (event.key === "ArrowRight") stepActiveRef.current(1)
    }
    document.addEventListener("keydown", handleKey)
    return () => document.removeEventListener("keydown", handleKey)
  }, [isOpen, onClose])

  const renderRightFace = (spread: BookSpread | null) => {
    if (!spread) return null
    const pageCount = getPageCount(spread.tabId)
    const targets = getPagerTargets(spread)
    return (
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 pr-2 pl-4 md:pr-3 md:pl-8">
          <div className="min-w-0 flex-1">
            {renderPageHeader?.(spread.tabId, spread.page)}
          </div>
          {headerActions}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Tutup buku"
          >
            <X />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-4 md:px-8">
          {renderRightPage(spread.tabId, spread.page)}
        </div>
        <BookPager
          page={spread.page}
          pageCount={pageCount}
          prev={targets.prev}
          next={targets.next}
          sectionLabel={sectionLabel}
          onPrev={() => step(spread, -1)}
          onNext={() => step(spread, 1)}
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        // Wadah boleh menutupi konten lain (lihat --aside); hanya bukunya yang bisa diklik.
        "indexed-book-stage pointer-events-none relative min-h-0 min-w-0",
        // HP: lembar yang dibalik keluar ke kiri layar, jangan sampai terlihat.
        isOpen && "max-md:overflow-hidden",
        className
      )}
    >
      <div
        data-open={isOpen}
        className="indexed-book group/book pointer-events-auto absolute top-1/2 left-1/2 [perspective:2400px]"
      >
        {/* Tebal halaman di kanan-bawah buku. */}
        {STACK_LAYERS.map((layer) => (
          <span
            key={layer.offset}
            aria-hidden="true"
            style={{ translate: `${layer.offset} ${layer.offset}` }}
            className={cn(
              "absolute inset-0 rounded-r-2xl ring-1 ring-black/5",
              layer.tone,
              layer.shadow
            )}
          />
        ))}
        {/* Tebal halaman di kiri, hanya saat terbuka dua halaman. */}
        {STACK_LAYERS.map((layer) => (
          <span
            key={`kiri-${layer.offset}`}
            aria-hidden="true"
            style={{ translate: `-${layer.offset} ${layer.offset}` }}
            className={cn(
              "absolute inset-y-0 right-full w-full rounded-l-2xl opacity-0 ring-1 ring-black/5 transition-opacity duration-200 group-data-[open=true]/book:opacity-100 group-data-[open=true]/book:delay-500 max-md:hidden",
              layer.tone,
              layer.shadow
            )}
          />
        ))}

        {/* Sticky note: pangkalnya terselip di bawah halaman, hanya ujungnya
            yang menonjol keluar dari tepi kanan. Ukuran hurufnya mengecil
            mengikuti tinggi buku (lihat .indexed-book-tabs) supaya semua
            sticky note selalu muat tanpa terpotong. */}
        <nav
          aria-label="Sub-department Handbook"
          style={
            { "--tab-count": Math.max(tabs.length, 1) } as React.CSSProperties
          }
          className="indexed-book-tabs absolute top-[3%] left-[calc(100%-1.5rem)] z-[5] scrollbar-none max-h-[94%] touch-pan-y overflow-y-auto overscroll-contain py-1 pr-2"
        >
          <ul className="flex flex-col gap-[var(--tab-gap)]">
            {tabs.map((tab, index) => {
              const isActive = isOpen && tab.id === activeTabId
              return (
                <li key={tab.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    aria-pressed={isActive}
                    title={tab.label}
                    className={cn(
                      "flex min-h-[min(2.5rem,var(--tab-share))] w-[calc(var(--tab-w)+1.5rem)] items-center rounded-r-lg py-1 pr-2 pl-8 text-left leading-[1.15] font-medium shadow-[0_1px_1px_rgb(16_24_32/0.06),0_6px_14px_-8px_rgb(16_24_32/0.45)] ring-1 ring-black/5 transition-[translate,background-color,color] duration-300 outline-none hover:translate-x-1 focus-visible:ring-2 focus-visible:ring-ring md:py-1.5 md:pr-3 md:pl-9",
                      isActive
                        ? "translate-x-1.5 bg-primary text-primary-foreground"
                        : index % 2 === 0
                          ? "bg-white text-foreground"
                          : "bg-[#ffe9a8] text-foreground"
                    )}
                  >
                    <span className="line-clamp-3">{tab.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Halaman kanan. */}
        <div
          inert={!isOpen}
          className="absolute inset-0 z-10 overflow-hidden rounded-r-2xl bg-white ring-1 ring-black/5"
        >
          {renderRightFace(rightSpread)}
          {/* Badan halaman tak terlihat untuk mengukur isi; ukurannya selalu
              ukuran buku terbuka (lihat --book-w-open di index.css). */}
          {measure ? (
            <div
              aria-hidden="true"
              inert
              className="pointer-events-none invisible absolute top-14 left-0 h-[calc(var(--book-h-open)-7rem)] w-[var(--book-w-open)] px-4 md:px-8"
            >
              {measure}
            </div>
          ) : null}
          {/* Lekuk kertas di dekat punggung buku. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-black/[0.09] via-black/[0.03] to-transparent"
          />
          {turn ? (
            <span
              key={turn.key}
              aria-hidden="true"
              className="book-page-shade absolute inset-0 bg-gradient-to-r from-black/20 via-black/5 to-transparent"
            />
          ) : null}
        </div>

        {/* Sampul: terbuka berputar pada punggung buku di sisi kiri. Sedikit
            terangkat saat disorot, seperti mengintip isinya. */}
        <div
          className={cn(
            "absolute inset-0 z-20 origin-left [transform-style:preserve-3d]",
            "transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(0.55,0.05,0.25,1)] motion-reduce:transition-none",
            "group-data-[open=false]/book:hover:[transform:rotateY(-12deg)]",
            "group-data-[open=true]/book:[transform:rotateY(-180deg)]",
            "max-md:group-data-[open=true]/book:opacity-0"
          )}
        >
          <button
            type="button"
            onClick={onOpen}
            disabled={isOpen || tabs.length === 0}
            aria-label={`Buka ${title}`}
            className={cn(
              "absolute inset-0 flex cursor-pointer flex-col overflow-hidden rounded-l-md rounded-r-2xl bg-panel text-left text-panel-foreground outline-none [backface-visibility:hidden] focus-visible:ring-4 focus-visible:ring-ring/60 disabled:cursor-default",
              "shadow-[inset_-3px_0_0_rgb(0_0_0/0.08),inset_0_-2px_0_rgb(0_0_0/0.06),0_1px_2px_rgb(16_24_32/0.1),0_20px_40px_-16px_rgb(16_24_32/0.45),0_56px_96px_-40px_rgb(16_24_32/0.55)]"
            )}
          >
            {/* Kisi tipis seperti kertas gambar kerja, sama dengan halaman login. */}
            <span className="absolute inset-0 bg-[linear-gradient(to_right,rgb(29_34_38/0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgb(29_34_38/0.045)_1px,transparent_1px)] bg-[size:24px_24px]" />
            {/* Kilau tipis pada sampul. */}
            <span className="absolute inset-0 bg-[linear-gradient(120deg,rgb(255_255_255/0.5),transparent_35%,transparent_70%,rgb(0_0_0/0.04))]" />
            {/* Punggung buku: merah, seperti tepi sampul yang dijilid. */}
            <span className="absolute inset-y-0 left-0 w-6 bg-fascia-red" />
            <span className="absolute inset-y-0 left-0 w-6 bg-[linear-gradient(to_right,rgb(0_0_0/0.34),rgb(0_0_0/0.12)_45%,rgb(255_255_255/0.18)_78%,rgb(0_0_0/0.16))]" />
            <span className="absolute inset-y-0 left-6 w-px bg-black/20" />

            <span className="relative flex min-h-0 flex-1 flex-col gap-4 py-6 pr-5 pl-10 md:pr-6 md:pl-11">
              <span className="flex items-center gap-2.5">
                <img src={alfamartLogo} alt="" className="h-5 w-auto md:h-6" />
                <span className="h-5 w-px bg-panel-foreground/15" />
                <img src={spartaLogo} alt="" className="h-6 w-auto md:h-7" />
                <span className="text-xs font-bold tracking-wider md:text-sm">
                  SPARTA
                </span>
              </span>

              <span className="relative min-h-0 flex-1">
                <StorefrontElevation
                  preserveAspectRatio="xMidYMid meet"
                  className="absolute inset-0 size-full text-panel-foreground/80"
                />
              </span>

              <span className="flex flex-col gap-1.5">
                <span className="font-heading text-3xl leading-none font-medium tracking-tight sm:text-4xl">
                  <span className="text-primary">{title.charAt(0)}</span>
                  {title.slice(1)}
                </span>
                <span className="text-xs leading-5 text-panel-foreground/70">
                  {subtitle}
                </span>
              </span>
            </span>
            <FasciaStripe className="relative h-2" />
          </button>

          {/* Sisi dalam sampul = halaman kiri. */}
          <div
            aria-hidden={!isOpen}
            inert={!isOpen}
            className={cn(
              "absolute inset-0 [transform:rotateY(180deg)] overflow-hidden rounded-l-2xl bg-white ring-1 ring-black/5 [backface-visibility:hidden] max-md:hidden",
              PAGE_SHADOW
            )}
          >
            {leftSpread
              ? renderLeftPage(leftSpread.tabId, leftSpread.page)
              : null}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-black/[0.1] via-black/[0.03] to-transparent"
            />
            {turn ? (
              <span
                key={turn.key}
                aria-hidden="true"
                className="book-page-shade absolute inset-0 bg-gradient-to-l from-black/20 via-black/5 to-transparent"
              />
            ) : null}
          </div>
        </div>

        {/* Lembar yang sedang dibalik saat pindah divisi atau halaman. */}
        {turn ? (
          <div
            key={turn.key}
            aria-hidden="true"
            inert
            data-direction={turn.direction}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget) setTurn(null)
            }}
            className="book-leaf absolute inset-0 z-30"
          >
            <div className="absolute inset-0 overflow-hidden rounded-r-2xl bg-white shadow-[0_10px_30px_-10px_rgb(16_24_32/0.35)] ring-1 ring-black/5 [backface-visibility:hidden]">
              {renderRightFace(leafFront)}
              <span className="book-page-shade absolute inset-0 bg-gradient-to-l from-black/25 via-black/5 to-transparent" />
            </div>
            <div className="absolute inset-0 [transform:rotateY(180deg)] overflow-hidden rounded-l-2xl bg-white shadow-[0_10px_30px_-10px_rgb(16_24_32/0.35)] ring-1 ring-black/5 [backface-visibility:hidden] max-md:hidden">
              {leafBack ? renderLeftPage(leafBack.tabId, leafBack.page) : null}
              <span className="book-page-shade absolute inset-0 bg-gradient-to-r from-black/25 via-black/5 to-transparent" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export { IndexedBook }
export type { IndexedBookTab }
