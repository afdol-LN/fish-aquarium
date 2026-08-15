import { defineConfig } from 'vitest/config'

export default defineConfig({
  // ใช้ .env.local ที่รากร่วมกับ draw/ — Supabase โปรเจกต์เดียวกัน คีย์ชุดเดียวกัน
  envDir: '..',
  server: {
    host: '0.0.0.0',
    port: 5174,
  },
  test: {
    // sim/*.ts เป็นคณิตศาสตร์ล้วน ไม่แตะ Pixi ไม่แตะ DOM จึงเทสใน node ได้ตรง ๆ
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
