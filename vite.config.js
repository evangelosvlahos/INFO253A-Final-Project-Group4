import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, isPreview }) => ({
  plugins: [react()],
  // Strip the key from builds even when Vite is run with a development mode.
  define: command === 'serve' && !isPreview
    ? {}
    : { 'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify('') },
}))
