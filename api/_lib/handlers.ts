// Pengganti handbook.routes.ts (Express) untuk Vercel Functions: tiap handler
// menerima Request standar web dan membalas Response, sehingga isi file dari
// Google diteruskan sebagai stream tanpa ditampung di memori.
import { HandbookError } from "./errors.js"
import { GoogleHandbookDrive, handbookDriveConfig } from "./handbook-drive.js"
import { HandbookService } from "./handbook-service.js"

let service: HandbookService | null = null

/**
 * Satu layanan per instance function. Instance yang masih hangat memakai lagi
 * daftar Drive di memorinya; instance baru membaca Drive sekali.
 */
function getService() {
  if (!service) {
    const config = handbookDriveConfig()
    service = new HandbookService(
      config ? new GoogleHandbookDrive(config) : null,
      config?.folderId ?? ""
    )
  }
  return service
}

function json(body: unknown, status: number, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  })
}

function toErrorResponse(error: unknown) {
  if (error instanceof HandbookError) {
    return json(
      { error: { code: error.code, message: error.message } },
      error.statusCode,
      { "cache-control": "no-store" }
    )
  }
  console.error("[handbook] galat tak terduga:", error)
  return json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Request SPARTA API gagal.",
      },
    },
    500,
    { "cache-control": "no-store" }
  )
}

/** Sama dengan response.attachment() Express: nama ASCII + nama UTF-8 asli. */
function contentDisposition(type: "inline" | "attachment", fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_")
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  )
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

/** Ambil ID file dari query (?fileId=, hasil rewrite) atau dari path. */
export function getFileId(request: Request) {
  const url = new URL(request.url)
  const fromQuery = url.searchParams.get("fileId")
  if (fromQuery) return fromQuery
  const match = /\/files\/([^/]+)/.exec(url.pathname)
  return match ? decodeURIComponent(match[1]) : ""
}

/** GET /v1/handbook */
export async function handleHandbook(request: Request) {
  try {
    const refresh = new URL(request.url).searchParams.get("refresh") === "1"
    const data = await getService().getHandbook({ refresh })
    return json({ data }, 200, {
      // CDN Vercel menyimpan daftar sebentar supaya banyak pembaca bersamaan
      // tidak semuanya membaca Drive. "Muat ulang" dan daftar lama tidak disimpan.
      "cache-control":
        refresh || data.isStale
          ? "no-store"
          : "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    })
  } catch (error) {
    return toErrorResponse(error)
  }
}

/** GET /v1/handbook/files/:fileId */
export async function handleHandbookFile(request: Request, fileId: string) {
  try {
    // Satu rentang sederhana saja ("bytes=0-" atau "bytes=100-200"); sisanya
    // diabaikan dan file dikirim utuh.
    const range = request.headers.get("range")
    const file = await getService().openFile(
      fileId,
      range && /^bytes=\d*-\d*$/.test(range) ? range : null
    )

    const headers = new Headers({
      "content-type": file.contentType,
      "content-disposition": contentDisposition(
        file.inline ? "inline" : "attachment",
        file.fileName
      ),
      "cache-control": "private, no-cache",
    })
    const length = file.response.headers.get("content-length")
    if (length && !file.response.headers.get("content-encoding")) {
      headers.set("content-length", length)
    }

    let status = 200
    if (file.isVideo) {
      // Browser memutar dan melompat di video lewat permintaan sebagian.
      status = file.response.status === 206 ? 206 : 200
      headers.set("accept-ranges", "bytes")
      const contentRange = file.response.headers.get("content-range")
      if (contentRange) headers.set("content-range", contentRange)
    }

    return new Response(file.response.body, { status, headers })
  } catch (error) {
    return toErrorResponse(error)
  }
}

/** GET /v1/handbook/files/:fileId/cover */
export async function handleHandbookCover(_request: Request, fileId: string) {
  try {
    const cover = await getService().openCover(fileId)
    const headers = new Headers({
      "content-type": cover.contentType,
      // Alamat sampul memuat ?v=updatedAt, jadi aman disimpan lama.
      "cache-control": "public, max-age=3600, s-maxage=86400",
    })
    const length = cover.response.headers.get("content-length")
    if (length && !cover.response.headers.get("content-encoding")) {
      headers.set("content-length", length)
    }
    return new Response(cover.response.body, { status: 200, headers })
  } catch (error) {
    return toErrorResponse(error)
  }
}
