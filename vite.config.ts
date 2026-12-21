import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (!norm.includes('/node_modules/')) return;
          if (norm.includes('/node_modules/three/')) return 'three';
          if (norm.includes('/node_modules/gsap/')) return 'gsap';
          if (norm.includes('/node_modules/mp4-muxer/')) return 'mp4-muxer';
          if (
            norm.includes('/node_modules/@react-three/') ||
            norm.includes('/node_modules/three-stdlib/') ||
            norm.includes('/node_modules/three-mesh-bvh/') ||
            norm.includes('/node_modules/postprocessing/') ||
            norm.includes('/node_modules/maath/') ||
            norm.includes('/node_modules/troika-') ||
            norm.includes('/node_modules/detect-gpu/') ||
            norm.includes('/node_modules/meshline/') ||
            norm.includes('/node_modules/suspend-react/') ||
            norm.includes('/node_modules/stats') ||
            norm.includes('/node_modules/webgl-constants/') ||
            norm.includes('/node_modules/camera-controls/') ||
            norm.includes('/node_modules/glsl-')
          ) {
            return 'r3f-drei';
          }
          return 'vendor';
        },
      },
    },
  },
});
