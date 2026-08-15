import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // ทั้ง workspace เป็น TS ล้วน ไม่แตะ DOM จึงเทสใน node ได้ตรง ๆ
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
