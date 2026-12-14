import { getFileId, handleHandbookFile } from "../_lib/handlers.js"

// /v1/handbook/files/:fileId -> /api/handbook/file?fileId=:fileId (lihat vercel.json)
export function GET(request: Request) {
  return handleHandbookFile(request, getFileId(request))
}
