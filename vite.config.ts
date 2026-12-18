import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4318' } },
  // Abas já abertas ainda podem importar chunks da compilação anterior.
  // Cada nome tem hash de conteúdo: preservar os arquivos evita quebrar chamadas ao atualizar.
  // A versão anterior pode continuar servindo dist/ durante a atualização.
  build: { outDir: 'dist-web', chunkSizeWarningLimit: 650, emptyOutDir: false },
});
