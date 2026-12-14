import * as React from "react"
import {
  ArrowUpRight,
  Download,
  FileText,
  Film,
  ImageIcon,
  Play,
} from "lucide-react"

import { cn } from "@/lib/utils"

type DocumentCardProps = {
  title: string
  details: string
  kind: "pdf" | "image" | "video" | "download"
  href: string
  /** Gambar sampul; kosong atau gagal dimuat = ikon dokumen. */
  coverUrl?: string | null
  /** Video diputar lewat fungsi ini (mis. membuka popup), bukan tautan. */
  onPlay?: () => void
}

const CARD_CLASS =
  "group flex w-full items-center gap-3 rounded-2xl border border-foreground/10 bg-background p-2.5 text-left transition duration-200 ease-out outline-none hover:border-primary/40 hover:shadow-md hover:shadow-primary/10 focus-visible:ring-[3px] focus-visible:ring-ring/60 motion-reduce:transition-none"

/**
 * Kartu dokumen ringkas: sampul kecil di kiri, judul dan keterangan di kanan.
 * Seluruh kartu adalah satu tautan; PDF dan gambar terbuka di tab baru,
 * file lain diunduh. Video adalah tombol yang memanggil `onPlay`.
 */
function DocumentCard({
  title,
  details,
  kind,
  href,
  coverUrl,
  onPlay,
}: DocumentCardProps) {
  const [isCoverBroken, setIsCoverBroken] = React.useState(false)
  const isDownload = kind === "download"
  const isVideo = kind === "video"
  const Icon = kind === "image" ? ImageIcon : isVideo ? Film : FileText
  const ActionIcon = isDownload ? Download : isVideo ? Play : ArrowUpRight

  const content = (
    <>
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-muted max-md:hidden",
          isVideo ? "h-32 w-full" : "aspect-video w-20"
        )}
      >
        {coverUrl && !isCoverBroken ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            // Sampul butuh cookie sesi portal dari domain API.
            crossOrigin="use-credentials"
            onError={() => setIsCoverBroken(true)}
            className={cn(
              "size-full object-cover",
              isVideo ? "object-center" : "object-top"
            )}
          />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <Icon className="size-6" strokeWidth={1.25} aria-hidden="true" />
          </span>
        )}
        {isVideo ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors duration-200 group-hover:bg-black/30 motion-reduce:transition-none"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none">
              <Play className="size-5 fill-current" />
            </span>
            <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-semibold tracking-wider text-white">
              VIDEO
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-3 text-sm leading-snug font-medium [overflow-wrap:anywhere] md:line-clamp-2">
          {title}
        </span>
        <span className="line-clamp-2 text-xs leading-5 text-muted-foreground">
          {details}
        </span>
      </div>

      <ActionIcon
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0 text-auth-link transition-transform duration-200 ease-out motion-reduce:transition-none",
          // Di layar lebar tombol play sudah ada di sampul video.
          isVideo && "md:hidden",
          !isDownload &&
            !isVideo &&
            "group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        )}
      />
      <span className="sr-only">
        {isDownload
          ? "Unduh file"
          : isVideo
            ? "Putar video"
            : "Buka di tab baru"}
      </span>
    </>
  )

  return (
    <li className="min-w-0">
      {isVideo ? (
        <button
          type="button"
          onClick={onPlay}
          className={cn(
            CARD_CLASS,
            "cursor-pointer border-primary/25 bg-primary/5 md:flex-col md:items-stretch md:gap-2.5"
          )}
        >
          {content}
        </button>
      ) : (
        <a
          href={href}
          {...(isDownload
            ? { download: true }
            : { target: "_blank", rel: "noreferrer" })}
          className={CARD_CLASS}
        >
          {content}
        </a>
      )}
    </li>
  )
}

export { DocumentCard }
