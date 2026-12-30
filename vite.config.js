import {defineConfig} from 'vite'
export default defineConfig({
  base:'./',
  server:{
    host:'127.0.0.1',port:5173,strictPort:true,
    watch:{ignored:['**/work/**','**/analysis/**','**/qa/shots/**','**/deliverables/**','**/qa/art/*.png','**/qa/art/*.jpg','**/originals/**']}
  },
  build:{
    target:'es2022',cssCodeSplit:false,modulePreload:false,chunkSizeWarningLimit:760,
    rollupOptions:{output:{manualChunks(id){
      if(id.includes('cockpit-hand.bin'))return 'grip'
      if(id.includes('node_modules/three/'))return 'engine'
    }}}
  }
})
