import fs from 'fs'
import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const activePortFile = path.resolve(__dirname, '../backend/.active-port')

function getBackendTarget() {
  try {
    const port = fs.readFileSync(activePortFile, 'utf8').trim()
    if (/^\d+$/.test(port)) {
      return `http://127.0.0.1:${port}`
    }
  } catch (e) {}
  return 'http://127.0.0.1:5000'
}

function createDynamicProxy() {
  return {
    target: getBackendTarget(),
    changeOrigin: true,
    configure: (proxy) => {
      const origWeb = proxy.web.bind(proxy)
      proxy.web = (req, res, options = {}, ...rest) => {
        return origWeb(req, res, { ...options, target: getBackendTarget() }, ...rest)
      }
    }
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    strictPort: false,
    proxy: {
      '/api': createDynamicProxy(),
      '/uploads': createDynamicProxy()
    }
  }
})
