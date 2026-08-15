import { Application, Assets, Container } from 'pixi.js'
import { defaultFlock, stepFlock, type Boid } from '../sim/boids'
import { ENTRANCE_SECONDS, exitPath, pointAt, spawnPath, type Path } from '../sim/entrance'
import { spriteUrl, type Creature } from '../data/feed'
import { FishSprite } from './FishSprite'

/** ปลาบนจอพร้อมกันได้เท่านี้ · เกินแล้วตัวเก่าสุดว่ายออก */
const MAX_ON_SCREEN = 150

/** วินาทีที่ป้ายชื่อลอยอยู่หลังปลาเข้าฉาก */
const LABEL_SECONDS = ENTRANCE_SECONDS

interface Swimmer {
  sprite: FishSprite
  mode: 'entering' | 'flocking' | 'leaving'
  path: Path
  /** วินาทีตั้งแต่เข้าฉาก ใช้ทั้งกับคลื่นบิดตัวและป้ายชื่อ */
  age: number
  /** วินาทีที่อยู่ในโหมดปัจจุบัน */
  inMode: number
  boid: Boid
  hovered: boolean
}

export class Aquarium {
  private readonly app: Application
  private readonly world = new Container()
  private readonly labels = new Container()
  private readonly swimmers = new Map<string, Swimmer>()
  private readonly pending = new Set<string>()

  constructor(app: Application) {
    this.app = app
    app.stage.addChild(this.world)
    app.stage.addChild(this.labels)
    app.ticker.add((ticker) => this.update(ticker.deltaMS / 1000))
  }

  get count(): number {
    return this.swimmers.size
  }

  async add(creature: Creature): Promise<void> {
    if (this.swimmers.has(creature.id) || this.pending.has(creature.id)) return
    this.pending.add(creature.id)

    try {
      const texture = await Assets.load(spriteUrl(creature.sprite_path))
      // เผื่อถูกสั่งเอาออกระหว่างที่ยังโหลดรูปไม่เสร็จ
      if (!this.pending.delete(creature.id)) return

      const sprite = new FishSprite(
        creature.id,
        texture,
        creature.rig,
        creature.nickname,
        this.app.screen.height,
      )

      const path = spawnPath(this.bounds(), Math.random)
      const start = pointAt(path, 0)

      const swimmer: Swimmer = {
        sprite,
        mode: 'entering',
        path,
        age: 0,
        inMode: 0,
        boid: { x: start.x, y: start.y, vx: start.vx, vy: start.vy },
        hovered: false,
      }

      sprite.root.on('pointerenter', () => {
        swimmer.hovered = true
      })
      sprite.root.on('pointerleave', () => {
        swimmer.hovered = false
      })
      // จอสัมผัสไม่มีการ hover — แตะแล้วให้ชื่อค้างไว้ครู่หนึ่ง
      sprite.root.on('pointertap', () => {
        swimmer.hovered = true
        setTimeout(() => {
          swimmer.hovered = false
        }, 2500)
      })

      this.world.addChild(sprite.root)
      this.labels.addChild(sprite.label)
      this.swimmers.set(creature.id, swimmer)

      this.trimToCapacity()
    } catch (error) {
      this.pending.delete(creature.id)
      // ปลาตัวเดียวโหลดรูปไม่ขึ้นต้องไม่ทำให้ทั้งจอหยุด
      console.error('โหลดรูปปลาไม่สำเร็จ', creature.id, error)
    }
  }

  remove(id: string): void {
    this.pending.delete(id)
    const swimmer = this.swimmers.get(id)
    if (swimmer === undefined || swimmer.mode === 'leaving') return
    this.sendAway(swimmer)
  }

  private sendAway(swimmer: Swimmer): void {
    swimmer.mode = 'leaving'
    swimmer.inMode = 0
    swimmer.path = exitPath({ x: swimmer.boid.x, y: swimmer.boid.y }, this.bounds())
    swimmer.sprite.label.visible = false
  }

  /** เกินเพดานแล้วให้ตัวที่เข้าฝูงมานานที่สุดว่ายออก ไม่แตะตัวที่เพิ่งเข้าฉาก */
  private trimToCapacity(): void {
    const staying = [...this.swimmers.values()].filter((s) => s.mode !== 'leaving')
    if (staying.length <= MAX_ON_SCREEN) return

    const oldest = staying
      .filter((s) => s.mode === 'flocking')
      .sort((a, b) => b.age - a.age)
      .slice(0, staying.length - MAX_ON_SCREEN)

    for (const swimmer of oldest) this.sendAway(swimmer)
  }

  private bounds(): { width: number; height: number } {
    return { width: this.app.screen.width, height: this.app.screen.height }
  }

  private update(dt: number): void {
    const flocking: Swimmer[] = []

    for (const swimmer of this.swimmers.values()) {
      swimmer.age += dt
      swimmer.inMode += dt

      if (swimmer.mode === 'entering') {
        const at = pointAt(swimmer.path, swimmer.inMode)
        swimmer.boid = { x: at.x, y: at.y, vx: at.vx, vy: at.vy }
        if (swimmer.inMode >= ENTRANCE_SECONDS) {
          swimmer.mode = 'flocking'
          swimmer.inMode = 0
          // ต้องมีความเร็วตั้งต้นให้ฝูง ไม่งั้นปลาจะนิ่งอยู่ตรงนั้นรอแรงจากเพื่อน
          const heading = Math.atan2(at.vy, at.vx)
          swimmer.boid.vx = Math.cos(heading) * 70
          swimmer.boid.vy = Math.sin(heading) * 70
        }
      } else if (swimmer.mode === 'leaving') {
        const at = pointAt(swimmer.path, swimmer.inMode)
        swimmer.boid = { x: at.x, y: at.y, vx: at.vx, vy: at.vy }
      } else {
        flocking.push(swimmer)
      }
    }

    if (flocking.length > 0) {
      const stepped = stepFlock(
        flocking.map((s) => s.boid),
        defaultFlock(this.app.screen.width, this.app.screen.height),
        dt,
      )
      for (let i = 0; i < flocking.length; i++) flocking[i].boid = stepped[i]
    }

    for (const [id, swimmer] of this.swimmers) {
      const { boid, sprite } = swimmer
      sprite.deform(swimmer.age)
      sprite.place(boid.x, boid.y, Math.atan2(boid.vy, boid.vx))

      const named = sprite.label.text !== ''
      sprite.label.visible =
        named && swimmer.mode !== 'leaving' && (swimmer.hovered || swimmer.age < LABEL_SECONDS)
      // จางลงช่วงวินาทีสุดท้าย แทนที่จะดับหายไปเฉย ๆ
      sprite.label.alpha = swimmer.hovered ? 1 : clamp01(LABEL_SECONDS - swimmer.age)

      if (swimmer.mode === 'leaving' && swimmer.inMode >= ENTRANCE_SECONDS) {
        sprite.destroy()
        this.swimmers.delete(id)
      }
    }
  }
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}
