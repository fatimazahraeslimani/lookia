import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api et /storage sont redirigés vers Laravel (php artisan serve) :
//  - en développement (npm run dev, port 5173) ;
//  - en mode « public » (npm run build + vite preview, port 4173) derrière le tunnel Cloudflare
//    (start-lookia-public.bat) : une seule adresse HTTPS sert l'application et l'API.
// changeOrigin: false garde l'en-tête Host d'origine : derrière le tunnel, Laravel voit l'adresse
// publique (liens de pagination, URL des images) et non 127.0.0.1:8000.
const target = { target: 'http://127.0.0.1:8080', changeOrigin: false }
const backend = {
  '/api': target,
  '/storage': target,
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: backend,
  },
  preview: {
    port: 4173,
    strictPort: true,
    host: '127.0.0.1',
    // Adresses des Quick Tunnels Cloudflare (*.trycloudflare.com)
    allowedHosts: ['.trycloudflare.com'],
    proxy: backend,
  },
})
