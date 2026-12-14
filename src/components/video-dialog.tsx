import * as React from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type VideoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Keterangan di bawah judul, mis. ukuran dan tanggal. */
  description?: string
  src: string
  /** Gambar yang tampil sebelum video diputar. */
  poster?: string | null
}

/**
 * Popup besar untuk memutar video langsung di halaman, tanpa pindah ke tab
 * lain. Videonya baru dimuat saat popup dibuka dan berhenti saat ditutup.
 */
function VideoDialog({
  open,
  onOpenChange,
  title,
  description,
  src,
  poster,
}: VideoDialogProps) {
  // Naik tiap kali "Coba lagi" ditekan supaya elemen video dibuat baru.
  const [attempt, setAttempt] = React.useState(0)
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)
  const hasFailed = failedSrc === `${src}#${attempt}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Lebar mengikuti tinggi layar supaya video 16:9 pas tanpa pita hitam. */}
      <DialogContent className="sm:max-w-[min(92vw,calc((100dvh-11rem)*16/9+3rem))]">
        {/* Ruang di kanan untuk tombol tutup. */}
        <div className="pr-10">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className={description ? undefined : "sr-only"}>
              {description ?? `Memutar video ${title}`}
            </DialogDescription>
          </DialogHeader>
        </div>

        {hasFailed ? (
          <Alert variant="destructive">
            <AlertTitle>Video belum bisa diputar</AlertTitle>
            <AlertDescription>
              <div className="flex flex-col items-start gap-3">
                <span>
                  Periksa koneksi lalu coba lagi. Bila tetap gagal, hubungi
                  admin SPARTA.
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  Coba lagi
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : (
          <video
            key={`${src}#${attempt}`}
            src={src}
            poster={poster ?? undefined}
            controls
            autoPlay
            playsInline
            preload="metadata"
            // Video butuh cookie sesi portal dari domain API.
            crossOrigin="use-credentials"
            onError={() => setFailedSrc(`${src}#${attempt}`)}
            className="aspect-video w-full rounded-2xl bg-black"
          >
            Browser ini tidak bisa memutar video.
          </video>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { VideoDialog }
