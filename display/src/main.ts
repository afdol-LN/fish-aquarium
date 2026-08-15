import { Application } from 'pixi.js'
import { startFeed } from './data/feed'
import { Aquarium } from './scene/Aquarium'
import './style.css'

const status = document.querySelector<HTMLElement>('#status')

function say(message: string, keep = false): void {
  if (status === null) return
  status.textContent = message
  status.hidden = false
  if (!keep) setTimeout(() => (status.hidden = true), 4000)
}

async function main(): Promise<void> {
  const app = new Application()
  await app.init({
    resizeTo: window,
    background: '#04222e',
    antialias: true,
    // จอโปรเจกเตอร์มักไม่ใช่ HiDPI การเรนเดอร์เกินความจำเป็นแค่กินเฟรมเรตเปล่า ๆ
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
  })
  document.body.appendChild(app.canvas)

  const aquarium = new Aquarium(app)

  // ที่จับสำหรับวัดขนาดปลาและเฟรมเรตตอนจูนหน้างาน — ไม่ติดไปกับ build จริง
  if (import.meta.env.DEV) {
    Object.assign(window, { __aquarium: aquarium, __app: app })
  }

  startFeed({
    onAdd: (creature) => void aquarium.add(creature),
    onRemove: (id) => aquarium.remove(id),
    onTrouble: (message) => say(`ต่อฐานข้อมูลไม่ได้ · ${message}`),
  })

  say('กำลังโหลดปลา...')
}

void main().catch((error: unknown) => {
  say(error instanceof Error ? error.message : String(error), true)
})
