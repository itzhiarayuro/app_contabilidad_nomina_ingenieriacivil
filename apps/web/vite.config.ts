import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/private-data/**', '**/docs/documentacion_anexa/**', '**/service-account*.json'] } },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], maxWorkers: 1 },
})
