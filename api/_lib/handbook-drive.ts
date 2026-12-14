// Klien Google Drive untuk Handbook (REST + OAuth refresh token, pola sama
// dengan sparta-energy lib/shared/photo-storage/drive.ts). HANYA membaca:
// token kantor punya akses tulis ke seluruh Drive, jadi jangan tambahkan
// operasi selain GET di file ini.

const TOKEN_URL = "https://oauth2.googleapis.com/token"
const DRIVE_API = "https://www.googleapis.com/drive/v3/files"
const REQUEST_TIMEOUT_MS = 30_000
/** Batas folder induk per request agar query tidak melewati batas panjang Drive. */
const PARENTS_PER_REQUEST = 30
const COVER_WIDTH = 800

export type DriveItem = {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime: string
  thumbnailLink?: string
  parents?: string[]
}

export type HandbookDriveConfig = {
  clientId: string
  clientSecret: string
  refreshToken: string
  folderId: string
}

export class HandbookDriveError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = "HandbookDriveError"
    this.status = status
  }
}

export interface HandbookDrive {
  listChildren(folderIds: string[]): Promise<DriveItem[]>
  /**
   * `exportMimeType` diisi untuk file Google (Docs/Slides/Sheets). `range`
   * (mis. "bytes=0-") meminta sebagian isi file, untuk memutar video.
   */
  openFile(
    fileId: string,
    exportMimeType: string | null,
    range?: string | null
  ): Promise<Response>
  openCover(thumbnailLink: string): Promise<Response>
}

/** null bila env Handbook belum lengkap. */
export function handbookDriveConfig(
  env: Record<string, string | undefined> = process.env
): HandbookDriveConfig | null {
  const config = {
    clientId: env.DRIVE_CDN_CLIENT_ID?.trim() ?? "",
    clientSecret: env.DRIVE_CDN_CLIENT_SECRET?.trim() ?? "",
    refreshToken: env.DRIVE_CDN_REFRESH_TOKEN?.trim() ?? "",
    folderId: env.HANDBOOK_DRIVE_FOLDER_ID?.trim() ?? "",
  }
  return Object.values(config).every(Boolean) ? config : null
}

export class GoogleHandbookDrive implements HandbookDrive {
  private readonly config: HandbookDriveConfig
  private readonly fetchImpl: typeof fetch
  private token: { value: string; expiresAt: number } | null = null

  constructor(config: HandbookDriveConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config
    this.fetchImpl = fetchImpl
  }

  async listChildren(folderIds: string[]) {
    const items: DriveItem[] = []
    for (let i = 0; i < folderIds.length; i += PARENTS_PER_REQUEST) {
      const parents = folderIds
        .slice(i, i + PARENTS_PER_REQUEST)
        .map((id) => `'${id}' in parents`)
        .join(" or ")
      let pageToken: string | undefined
      do {
        const url = new URL(DRIVE_API)
        url.searchParams.set("q", `(${parents}) and trashed=false`)
        url.searchParams.set(
          "fields",
          "nextPageToken,files(id,name,mimeType,size,modifiedTime,thumbnailLink,parents)"
        )
        url.searchParams.set("pageSize", "1000")
        url.searchParams.set("supportsAllDrives", "true")
        url.searchParams.set("includeItemsFromAllDrives", "true")
        if (pageToken) url.searchParams.set("pageToken", pageToken)
        const response = await this.get(url)
        const page = (await response.json()) as {
          files?: DriveItem[]
          nextPageToken?: string
        }
        items.push(...(page.files ?? []))
        pageToken = page.nextPageToken
      } while (pageToken)
    }
    return items
  }

  async openFile(
    fileId: string,
    exportMimeType: string | null,
    range: string | null = null
  ) {
    const url = new URL(
      `${DRIVE_API}/${encodeURIComponent(fileId)}${exportMimeType ? "/export" : ""}`
    )
    if (exportMimeType) {
      url.searchParams.set("mimeType", exportMimeType)
    } else {
      url.searchParams.set("alt", "media")
      url.searchParams.set("supportsAllDrives", "true")
    }
    return this.get(url, range && !exportMimeType ? { range } : {})
  }

  /** Tautan sampul dari Drive sudah bertanda tangan, jadi token tidak dikirim. */
  async openCover(thumbnailLink: string) {
    const url = new URL(thumbnailLink.replace(/=s\d+$/, `=s${COVER_WIDTH}`))
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".googleusercontent.com")
    ) {
      throw new HandbookDriveError("Alamat sampul tidak dikenal", 502)
    }
    const response = await this.fetchWithTimeout(url, {})
    if (!response.ok) {
      throw new HandbookDriveError(
        `Sampul membalas HTTP ${response.status}`,
        response.status
      )
    }
    return response
  }

  private async get(url: URL, headers: Record<string, string> = {}) {
    const token = await this.accessToken()
    const response = await this.fetchWithTimeout(url, {
      headers: { ...headers, authorization: `Bearer ${token}` },
    })
    if (!response.ok) {
      if (response.status === 401) this.token = null
      throw new HandbookDriveError(
        `Drive membalas HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`,
        response.status
      )
    }
    return response
  }

  private async accessToken() {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return this.token.value
    }
    const response = await this.fetchWithTimeout(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: this.config.refreshToken,
        grant_type: "refresh_token",
      }),
    })
    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string
      expires_in?: number
      error?: string
    }
    if (!response.ok || !data.access_token) {
      throw new HandbookDriveError(
        `Login OAuth Google ditolak (${data.error ?? `HTTP ${response.status}`})`,
        response.status
      )
    }
    this.token = {
      value: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    }
    return this.token.value
  }

  /** Batas waktu hanya sampai header diterima, supaya unduhan besar tidak terputus. */
  private async fetchWithTimeout(url: URL | string, init: RequestInit) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal })
    } finally {
      clearTimeout(timer)
    }
  }
}
