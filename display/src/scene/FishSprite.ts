import { Container, MeshPlane, Text, type Texture } from 'pixi.js'
import type { Rig } from '@sketch-aquarium/pipeline'
import { lateralOffset, pulseScale } from '../sim/deform'

/** ยิ่งมาก คลื่นยิ่งเนียน แต่ vertex ต่อปลาก็เพิ่มตาม — 14 พอสำหรับความยาวลำตัว */
const VERTICES_X = 14
const VERTICES_Y = 6

/** ปลาที่วาดมาใหญ่มากจะกินจอ ย่อให้สูงไม่เกินสัดส่วนนี้ของจอ */
const MAX_HEIGHT_RATIO = 0.16

export class FishSprite {
  readonly id: string
  readonly root = new Container()
  readonly label: Text

  private readonly mesh: MeshPlane
  private readonly rest: Float32Array
  private readonly buffer: { data: Float32Array; update: () => void }
  /** ตำแหน่งบนแกนลำตัวของแต่ละ vertex · 0 = หัว · 1 = หาง */
  private readonly u: Float32Array
  private readonly perp: { x: number; y: number }
  private readonly bodyLength: number
  private readonly rig: Rig
  private readonly phase: number

  constructor(id: string, texture: Texture, rig: Rig, nickname: string | null, screenHeight: number) {
    this.id = id
    this.rig = rig
    this.phase = Math.random() * Math.PI * 2

    this.mesh = new MeshPlane({ texture, verticesX: VERTICES_X, verticesY: VERTICES_Y })
    this.mesh.pivot.set(texture.width / 2, texture.height / 2)

    const attribute = this.mesh.geometry.getAttribute('aPosition')
    this.buffer = attribute.buffer as unknown as { data: Float32Array; update: () => void }
    this.rest = Float32Array.from(this.buffer.data)

    const head = rig.joints[0]
    const tail = rig.joints[rig.joints.length - 1]
    this.bodyLength = Math.max(Math.hypot(head[0] - tail[0], head[1] - tail[1]), 1)

    // แกนลำตัวชี้จากหางไปหัว · แนวที่คลื่นสะบัดคือแนวตั้งฉากกับมัน
    const axis = { x: Math.cos(rig.angle), y: Math.sin(rig.angle) }
    this.perp = { x: -axis.y, y: axis.x }

    // u ของแต่ละ vertex คิดจากการฉายลงบนแกนลำตัว ไม่ใช่จากตำแหน่งในภาพ
    // เพราะปลาที่เด็กวาดเอียงกี่องศาก็ได้ ถ้าใช้แกน x ของภาพตรง ๆ คลื่นจะวิ่งผิดทาง
    this.u = new Float32Array(this.rest.length / 2)
    for (let i = 0; i < this.u.length; i++) {
      const dx = this.rest[i * 2] - head[0]
      const dy = this.rest[i * 2 + 1] - head[1]
      const along = -(dx * axis.x + dy * axis.y)
      this.u[i] = clamp01(along / this.bodyLength)
    }

    // สเกลให้ปลาทุกตัวอยู่ในช่วงขนาดที่ดูด้วยกันได้ ไม่ว่าเด็กจะวาดใหญ่หรือเล็ก
    const scale = Math.min(1, (screenHeight * MAX_HEIGHT_RATIO) / texture.height)

    const body = new Container()
    body.addChild(this.mesh)
    body.scale.set(scale)
    this.root.addChild(body)

    this.label = new Text({
      text: nickname ?? '',
      style: {
        fill: 0xffffff,
        fontSize: 22,
        fontFamily: 'system-ui, sans-serif',
        stroke: { color: 0x04222e, width: 5 },
      },
    })
    this.label.anchor.set(0.5, 0)
    this.label.visible = false

    this.root.eventMode = 'static'
    this.root.cursor = 'pointer'
    // ปลาว่ายอยู่ตลอด การเล็งเมาส์ใส่ mesh บาง ๆ แทบเป็นไปไม่ได้
    // ให้พื้นที่จับเป็นกรอบสี่เหลี่ยมรอบตัวแทน จะชี้โดนง่ายกว่ามาก
    this.root.hitArea = {
      contains: (x: number, y: number) => {
        const halfW = (texture.width * scale) / 2
        const halfH = (texture.height * scale) / 2
        return Math.abs(x) <= halfW && Math.abs(y) <= halfH
      },
    }
  }

  /** ขยับ vertex ตาม rig · elapsed คือวินาทีตั้งแต่ปลาตัวนี้เข้าฉาก */
  deform(elapsed: number): void {
    const { profile, amplitude } = this.rig
    const data = this.buffer.data

    if (profile === 'drift') return

    const scale = pulseScale({ profile, amplitude, u: 0, time: elapsed, phase: this.phase })

    for (let i = 0; i < this.u.length; i++) {
      const offset =
        lateralOffset({ profile, amplitude, u: this.u[i], time: elapsed, phase: this.phase }) *
        this.bodyLength

      data[i * 2] = this.rest[i * 2] * scale + this.perp.x * offset
      data[i * 2 + 1] = this.rest[i * 2 + 1] * scale + this.perp.y * offset
    }

    this.buffer.update()
  }

  /**
   * วางตัวปลาและหันหน้าไปทางที่ว่าย
   *
   * หมุนหักลบ `rig.angle` ออกก่อน เพราะแกนลำตัวในภาพที่เด็กวาดอาจเอียงกี่องศาก็ได้
   * ถ้าไม่หัก ปลาที่วาดเอียงจะว่ายเฉียง ๆ ตลอดเวลา
   *
   * พลิกแนวตั้งเมื่อว่ายไปทางซ้าย ไม่งั้นการหมุน 180 องศาจะทำให้ปลาหงายท้อง
   * แลกกับตัวหนังสือที่เด็กเขียนบนตัวปลาจะกลับด้าน ซึ่งยอมได้ เพราะปลาหงายท้อง
   * หรือว่ายถอยหลังคนดูสังเกตได้ทันที
   */
  place(x: number, y: number, heading: number): void {
    this.root.position.set(x, y)
    this.root.rotation = heading - this.rig.angle
    this.root.scale.y = Math.cos(heading) < 0 ? -1 : 1

    this.label.position.set(x, y + 46)
  }

  destroy(): void {
    this.root.destroy({ children: true })
    this.label.destroy()
  }
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}
