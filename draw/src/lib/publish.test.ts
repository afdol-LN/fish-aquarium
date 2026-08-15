import { describe, expect, it } from 'vitest'
import type { Mask } from '@sketch-aquarium/pipeline'
import { publishCreature, type CreatureRow, type PublishTarget } from './publish'

/** วงรีนอนทึบ — ปลายาวธรรมดาที่ auto-rig ต้องอ่านออก */
function ellipseSprite(): { blob: Blob; width: number; height: number; mask: Mask } {
  const width = 400
  const height = 200
  const data = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x - 200) / 150
      const dy = (y - 100) / 50
      if (dx * dx + dy * dy <= 1) {
        const at = (y * width + x) * 4
        data[at] = 0xe2
        data[at + 1] = 0x3d
        data[at + 2] = 0x28
        data[at + 3] = 255
      }
    }
  }

  return { blob: new Blob([data], { type: 'image/png' }), width, height, mask: { data, width, height } }
}

interface Recorder extends PublishTarget {
  readonly calls: string[]
  readonly uploads: { path: string; blob: Blob }[]
  readonly rows: CreatureRow[]
}

function recorder(fail?: { on: 'upload' | 'insert'; how?: 'throw' }): Recorder {
  const calls: string[] = []
  const uploads: { path: string; blob: Blob }[] = []
  const rows: CreatureRow[] = []

  const boom = (step: 'upload' | 'insert'): never => {
    throw new Error(`${step} พัง`)
  }

  return {
    calls,
    uploads,
    rows,
    async uploadSprite(path, blob) {
      calls.push('upload')
      if (fail?.on === 'upload') boom('upload')
      uploads.push({ path, blob })
    },
    async insertCreature(row) {
      calls.push('insert')
      if (fail?.on === 'insert') boom('insert')
      rows.push(row)
    },
  }
}

const PALETTE = ['#E23D28', '#2C6BED'] as const

describe('publishCreature', () => {
  it('อัปไฟล์ก่อนแล้วค่อยบันทึกแถว', async () => {
    const target = recorder()

    const result = await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(result.ok).toBe(true)
    expect(target.calls).toEqual(['upload', 'insert'])
  })

  it('บันทึก path ที่อัปไปจริง พร้อมขนาดภาพ', async () => {
    const target = recorder()
    const sprite = ellipseSprite()

    await publishCreature(target, sprite, { facing: 'right', palette: PALETTE })

    expect(target.rows[0].sprite_path).toBe(target.uploads[0].path)
    expect(target.rows[0].sprite_w).toBe(sprite.width)
    expect(target.rows[0].sprite_h).toBe(sprite.height)
  })

  it('คำนวณ rig จาก mask ตามทิศที่เด็กเลือก', async () => {
    const target = recorder()

    await publishCreature(target, ellipseSprite(), { facing: 'left', palette: PALETTE })

    const rig = target.rows[0].rig
    expect(rig.profile).toBe('undulate')
    expect(rig.joints[0][0]).toBeLessThan(rig.joints[rig.joints.length - 1][0])
  })

  it('เก็บสีเด่นของปลาไปด้วย', async () => {
    const target = recorder()

    await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(target.rows[0].dominant_colors).toEqual(['#E23D28'])
  })

  it('บันทึกชื่อที่เด็กตั้งไว้', async () => {
    const target = recorder()

    await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE, nickname: 'เจ้าส้ม' })

    expect(target.rows[0].nickname).toBe('เจ้าส้ม')
  })

  it('บันทึกเป็นค่าว่างเมื่อเด็กไม่ได้ตั้งชื่อ', async () => {
    const target = recorder()

    await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(target.rows[0].nickname).toBeNull()
  })

  it('ตั้งชื่อไฟล์ไม่ซ้ำกันในแต่ละครั้ง', async () => {
    const target = recorder()

    await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })
    await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(target.uploads[0].path).not.toBe(target.uploads[1].path)
  })

  it('ตั้งชื่อไฟล์ได้โดยไม่พึ่ง crypto.randomUUID', async () => {
    // เข้าผ่าน http://<ip>:5173 ใน LAN ไม่ใช่ secure context
    // Safari จึงไม่มี crypto.randomUUID ให้ใช้ ซึ่งเป็นทางเข้าหลักตาม README
    const original = globalThis.crypto.randomUUID
    Reflect.deleteProperty(globalThis.crypto, 'randomUUID')
    try {
      const target = recorder()

      const result = await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

      expect(result.ok).toBe(true)
      expect(target.uploads[0].path).toMatch(/\.png$/)
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', { value: original, configurable: true })
    }
  })

  it('ไม่บันทึกแถวเมื่ออัปไฟล์ไม่สำเร็จ', async () => {
    const target = recorder({ on: 'upload' })

    const result = await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(result.ok).toBe(false)
    expect(target.calls).toEqual(['upload'])
  })

  it('บอกว่าไม่สำเร็จเมื่อบันทึกแถวไม่ผ่าน', async () => {
    const target = recorder({ on: 'insert' })

    const result = await publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })

    expect(result.ok).toBe(false)
  })

  // เน็ตหน้างานหลุดเป็นเรื่องปกติ ถ้าฟังก์ชันนี้ throw หน้าจอจะค้างและภาพของเด็กหาย
  it('ไม่ throw ออกมาไม่ว่าจะพังตรงไหน', async () => {
    const target = recorder({ on: 'upload' })

    await expect(publishCreature(target, ellipseSprite(), { facing: 'right', palette: PALETTE })).resolves.toMatchObject({
      ok: false,
    })
  })
})
