import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  // `npm run dev:tunnel` → เข้าผ่าน ngrok/cloudflared · `npm run dev` → เข้าผ่าน LAN ตรง ๆ
  const viaTunnel = mode === 'tunnel'

  return {
    plugins: [react()],
    // .env.local อยู่ที่ราก ไม่ใช่ในแต่ละ workspace เพราะ draw/ กับ display/
    // ต่อ Supabase โปรเจกต์เดียวกัน ถ้าแยกไฟล์ วันหนึ่งจะแก้อันเดียวแล้วอีกแอปชี้ผิดที่
    envDir: '..',
    server: {
      // ต้อง bind ทุก interface ไม่งั้น iPad ในวง LAN เดียวกันเข้าไม่ได้
      host: '0.0.0.0',
      port: 5173,
      // เข้าด้วย IP ตรง ๆ ไม่ต้องตั้งอะไร แต่ tunnel ส่ง Host เป็นโดเมนของมัน
      // ซึ่ง Vite บล็อกโดยดีฟอลต์ ("Blocked request. This host is not allowed.")
      allowedHosts: [
        '.loca.lt', // localtunnel — JS ล้วน ไม่มีไบนารีให้ตัวกันไวรัสกัก
        '.pinggy.link', // pinggy — ใช้ ssh ที่ Windows มีมาให้อยู่แล้ว
        '.pinggy.io',
        '.serveo.net',
        '.trycloudflare.com',
        '.ngrok-free.app',
        '.ngrok-free.dev',
        '.ngrok.app',
        '.ngrok.io',
      ],
      // ผ่าน tunnel หน้าเว็บมาทาง https พอร์ต 443 แต่ Vite เดาว่า HMR socket
      // อยู่พอร์ตเดียวกับ dev server (5173) จึงต่อไม่ติดและ console เต็มไปด้วย error
      hmr: viaTunnel ? ({ protocol: 'wss', clientPort: 443 } as const) : true,
    },
    test: {
      // canvas/*.ts เป็น TS ล้วนไม่แตะ DOM จึงเทสใน node ได้ตรง ๆ
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
