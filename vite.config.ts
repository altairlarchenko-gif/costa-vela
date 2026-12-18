import {defineConfig} from 'vite'
const proxy={'/ws':{target:'ws://127.0.0.1:8787',ws:true}}
export default defineConfig({
  define:{'import.meta.env.VITE_GUEST_WS':JSON.stringify(process.env.VERCEL==='1'?'1':'0')},
  server:{proxy},preview:{proxy},
  build:{target:'es2022',chunkSizeWarningLimit:2600,rollupOptions:{output:{manualChunks(id){
    if(id.includes('/node_modules/three/build/')) return 'three'
    if(id.includes('/node_modules/@dimforge/'))return 'rapier'
  }}}}
})
