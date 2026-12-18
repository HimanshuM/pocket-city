import {readFileSync,readdirSync} from 'node:fs';
// Vite: `npm run dev` serves the game with live reload; `npm run build` bundles it into dist/.
// The build is one classic script (an IIFE, not a module), so dist/index.html also opens straight from file://.
import {defineConfig} from 'vite';

export default defineConfig({
  base: './',
  server: {port: 8000},
  build: {
    outDir: 'dist',
    assetsDir: '.',
    modulePreload: false,
    chunkSizeWarningLimit: 4000,  // (the whole game is one script on purpose)
    rolldownOptions: {output: {format: 'iife'}},
  },
  plugins: [{
    // a module script won't load from file://, so the built page uses a plain deferred script instead
    name: 'classic-script',
    generateBundle(){
      for(const file of readdirSync('public/models').filter(f=>f.endsWith('.glb'))){
        const data=readFileSync('public/models/'+file).toString('base64');
        this.emitFile({type:'asset',fileName:'models/'+file+'.js',source:"document.currentScript.dataset.bytes='"+data+"';"});
      }
    },
    apply: 'build',
    transformIndexHtml: html => html.replace(/<script type="module" crossorigin src=/g, '<script defer src='),
  }],
});
