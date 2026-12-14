import { handleHandbook } from "../_lib/handlers.js"

// /v1/handbook -> /api/handbook (lihat vercel.json)
export function GET(request: Request) {
  return handleHandbook(request)
}
