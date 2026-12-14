import * as React from "react"

import { Logo } from "@/components/logo"
import { cn } from "@/lib/utils"

// Versi ringkas AppShell login-sparta untuk Handbook mandiri: markup dan kelas
// navbar sama persis, tanpa profil, dialog akun, dan logout.

type AppShellProps = {
  children: React.ReactNode
  /** Kunci tinggi halaman ke viewport; konten hanya scroll di layar yang terlalu pendek. */
  fitViewport?: boolean
  /** Lapisan latar dekoratif penuh layar di belakang konten. */
  backdrop?: React.ReactNode
  /** Warna latar permukaan utama halaman. */
  surface?: "default" | "panel"
}

const NAV_LINK_CLASS =
  "relative py-1 font-medium transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"

/** Situs ini hanya berisi Handbook, jadi menunya satu dan selalu aktif. */
const NAV_ITEMS = [{ href: "/", label: "Handbook" }]

function AppShell({
  children,
  fitViewport = false,
  backdrop,
  surface = "default",
}: AppShellProps) {
  return (
    <main
      className={cn(
        "relative",
        surface === "panel"
          ? "bg-panel text-panel-foreground"
          : "bg-background text-foreground",
        // overflow-x-clip: latar selebar layar tidak memicu scroll samping
        // (berbeda dengan overflow-hidden, tidak memutus elemen sticky).
        fitViewport ? "h-svh overflow-hidden" : "min-h-svh overflow-x-clip"
      )}
    >
      {backdrop}
      <div
        className={cn(
          "relative z-10 mx-auto flex w-full max-w-7xl flex-col",
          fitViewport ? "h-svh" : "min-h-svh"
        )}
      >
        <header className="relative z-20 shrink-0 px-4 pt-3 sm:px-6 sm:pt-4 lg:px-10 lg:pt-5">
          {/* Kapsul navbar mengambang: putih solid di HP (ringan), frosted ringan di desktop */}
          <div className="rounded-2xl border border-foreground/10 bg-background px-3.5 py-2.5 shadow-[0_1px_2px_rgb(16_24_32/0.05),0_12px_32px_-16px_rgb(16_24_32/0.16)] lg:rounded-full lg:bg-background/85 lg:py-2 lg:pr-2.5 lg:pl-6 lg:backdrop-blur-md">
            {/* Mobile top row */}
            <div className="flex min-h-11 items-center justify-between gap-2 lg:hidden">
              <Logo />
            </div>

            {/* Mobile nav: satu baris horizontal scrollable (tanpa orphan wrap & target sentuh >= 44px) */}
            <nav
              aria-label="Navigasi utama"
              className="mt-2.5 flex [scrollbar-width:none] items-center gap-1 overflow-x-auto border-t border-border/70 pt-2 lg:hidden [&::-webkit-scrollbar]:hidden"
            >
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current="page"
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary/10 px-3 text-xs font-semibold whitespace-nowrap text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Desktop floating pill bar: Logo | Centered dot-separated nav | (kosong) */}
            <div className="hidden min-h-10 items-center justify-between gap-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
              <div className="flex items-center justify-start">
                <Logo />
              </div>

              <nav
                aria-label="Navigasi utama"
                className="flex items-center justify-center gap-4"
              >
                {NAV_ITEMS.map((item, index) => (
                  <React.Fragment key={item.href}>
                    {index > 0 ? (
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-primary/80"
                      />
                    ) : null}
                    <a
                      href={item.href}
                      aria-current="page"
                      className={cn(
                        NAV_LINK_CLASS,
                        "text-sm font-semibold whitespace-nowrap text-foreground"
                      )}
                    >
                      {item.label}
                    </a>
                  </React.Fragment>
                ))}
              </nav>

              <div className="flex items-center justify-end" />
            </div>
          </div>
        </header>
        <div
          className={cn(
            "flex flex-1 flex-col",
            fitViewport
              ? "scrollbar-none min-h-0 overflow-y-auto p-4 sm:p-6 lg:px-10 lg:py-8"
              : "p-4 sm:p-8 lg:p-10"
          )}
        >
          {children}
        </div>
      </div>
    </main>
  )
}

export { AppShell }
