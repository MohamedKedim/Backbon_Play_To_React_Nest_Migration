import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// IIFE library build. Vite emits a single self-contained file at
//   ../public/javascripts/react/dist/app-react.iife.js
// which Play's Assets controller serves like any other static asset.
// The build wraps all exports of main.tsx onto `window.AppReact`, so the
// legacy Backbone code can invoke it with plain <script> semantics — no
// module system needed on the Play side.
//
// React + ReactDOM are bundled INTO this file (not externalised) so the
// Twirl shell only needs one extra <script> tag. Backbone stays as its own
// legacy vendored script.
export default defineConfig({
  plugins: [react()],
  // React reads process.env.NODE_ENV at runtime to pick dev-warnings vs the
  // slim production path. `vite build` in *app* mode inlines this, but
  // *lib* mode does not — it assumes the consumer of the library will.
  // Since our "consumer" is a plain <script> tag inside a Twirl page, we
  // have to inline it here. Without this the bundle throws
  //   ReferenceError: process is not defined
  // and window.AppReact never gets assigned (the top-level `var` stays
  // undefined). Learned the hard way — see the Part 2 verification log.
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: resolve(__dirname, '../public/javascripts/react/dist'),
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: resolve(__dirname, 'src/main.tsx'),
      name: 'AppReact',
      formats: ['iife'],
      fileName: () => 'app-react.iife.js',
    },
    rollupOptions: {
      output: {
        // Named exports only — matches main.tsx and produces a clean
        // window.AppReact.{mount,unmount} without any `.default` field.
        exports: 'named',
        // Vite injects a hash-suffixed CSS file by default; we don't ship any
        // CSS from React (main.css already covers styling).
        assetFileNames: 'app-react.[ext]',
      },
    },
  },
});
