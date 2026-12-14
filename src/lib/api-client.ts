import type { ApiError } from "@sparta/shared"

export class ApiClientError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, options: { code: string; status: number }) {
    super(message)
    this.name = "ApiClientError"
    this.code = options.code
    this.status = options.status
  }
}

/**
 * API Handbook selalu di domain yang sama (Vercel Functions di api/), jadi
 * VITE_API_BASE_URL sengaja tidak dipakai: project Vercel lama masih punya env
 * itu (mis. localhost atau server Biznet) dan akan membuat permintaan gagal.
 */
export function getApiUrl(path: string) {
  return path.startsWith("/") ? path : `/${path}`
}

async function assertOk(response: Response) {
  if (response.ok) return

  const body = (await response.json().catch(() => null)) as ApiError | null

  throw new ApiClientError(body?.error?.message ?? "Request SPARTA gagal.", {
    code: body?.error?.code ?? "SPARTA_API_ERROR",
    status: response.status,
  })
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(getApiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  })

  await assertOk(response)

  return response.json() as Promise<T>
}
