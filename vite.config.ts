import path from "path"
import { Readable } from "node:stream"
import type { ReadableStream as NodeReadableStream } from "node:stream/web"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Plugin } from "vite"

type Handlers = typeof import("./api/_lib/handlers")

/**
 * Saat `pnpm dev`, jalankan handler yang sama dengan Vercel Functions di
 * /v1/handbook, jadi tidak perlu `vercel dev`. Kredensial Drive dibaca dari
 * .env.local. Di Vercel, rute ini diatur oleh vercel.json.
 */
function handbookDevApi(): Plugin {
  return {
    name: "handbook-dev-api",
    apply: "serve",
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), "")
      for (const key of [
        "DRIVE_CDN_CLIENT_ID",
        "DRIVE_CDN_CLIENT_SECRET",
        "DRIVE_CDN_REFRESH_TOKEN",
        "HANDBOOK_DRIVE_FOLDER_ID",
      ]) {
        process.env[key] ??= env[key]
      }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost")
        const match = /^\/v1\/handbook(?:\/files\/([^/]+)(\/cover)?)?\/?$/.exec(
          url.pathname
        )
        if (!match || req.method !== "GET") return next()

        try {
          const handlers = (await server.ssrLoadModule(
            "/api/_lib/handlers.ts"
          )) as Handlers
          const headers = new Headers()
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === "string") headers.set(key, value)
          }
          const request = new Request(url, { headers })
          const [, fileId, cover] = match
          const response = !fileId
            ? await handlers.handleHandbook(request)
            : cover
              ? await handlers.handleHandbookCover(
                  request,
                  decodeURIComponent(fileId)
                )
              : await handlers.handleHandbookFile(
                  request,
                  decodeURIComponent(fileId)
                )

          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          if (!response.body) return res.end()
          Readable.fromWeb(response.body as NodeReadableStream)
            .on("error", () => res.destroy())
            .pipe(res)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), handbookDevApi()],
  resolve: {
    alias: {
      "@sparta/shared": path.resolve(__dirname, "./src/shared/index.ts"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
