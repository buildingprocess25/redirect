import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { Toaster } from "@/components/ui/sonner.tsx"
import { HandbookPage } from "@/pages/handbook-page.tsx"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <HandbookPage />
      <Toaster position="top-center" />
    </ThemeProvider>
  </StrictMode>
)
