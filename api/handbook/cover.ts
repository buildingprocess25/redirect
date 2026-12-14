import { getFileId, handleHandbookCover } from "../_lib/handlers.js"

// /v1/handbook/files/:fileId/cover -> /api/handbook/cover?fileId=:fileId (lihat vercel.json)
export function GET(request: Request) {
  return handleHandbookCover(request, getFileId(request))
}
