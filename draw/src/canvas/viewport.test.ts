import { describe, expect, it } from 'vitest'
import {
  IDENTITY_VIEW,
  MAX_ZOOM,
  MIN_ZOOM,
  clampView,
  clampZoom,
  pinchView,
  toCssTransform,
  zoomAround,
} from './viewport'

const VW = 800
const VH = 600

describe('clampZoom', () => {
  it('อยู่ในช่วงที่กำหนดเสมอ', () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM)
    expect(clampZoom(99)).toBe(MAX_ZOOM)
    expect(clampZoom(2)).toBe(2)
  })
})

describe('clampView', () => {
  it('ที่ซูม 1 เท่า บังคับให้ไม่มีการเลื่อน เพราะกระดาษพอดีกรอบอยู่แล้ว', () => {
    expect(clampView({ zoom: 1, tx: -120, ty: 80 }, VW, VH)).toEqual({ zoom: 1, tx: 0, ty: 0 })
  })

  it('เลื่อนได้มากสุดเท่าที่ยังไม่เห็นพื้นว่างข้างกระดาษ', () => {
    // ซูม 2 เท่า กระดาษกว้าง 1600 กรอบกว้าง 800 → เลื่อนซ้ายได้ถึง -800
    expect(clampView({ zoom: 2, tx: -5000, ty: -5000 }, VW, VH)).toEqual({
      zoom: 2,
      tx: -800,
      ty: -600,
    })
    expect(clampView({ zoom: 2, tx: 999, ty: 999 }, VW, VH)).toEqual({ zoom: 2, tx: 0, ty: 0 })
  })
})

describe('zoomAround', () => {
  it('จุดที่ตรึงไว้ยังอยู่ที่เดิมหลังซูม', () => {
    const anchorX = VW / 2
    const anchorY = VH / 2
    const before = IDENTITY_VIEW
    const after = zoomAround(before, 2, anchorX, anchorY, VW, VH)

    const paperXBefore = (anchorX - before.tx) / before.zoom
    const paperXAfter = (anchorX - after.tx) / after.zoom
    expect(paperXAfter).toBeCloseTo(paperXBefore)
  })

  it('ซูมออกกลับมา 1 เท่า แล้วกระดาษกลับมาพอดีกรอบเอง', () => {
    const zoomed = zoomAround(IDENTITY_VIEW, 3, 0, 0, VW, VH)
    expect(zoomAround(zoomed, 1, 400, 300, VW, VH)).toEqual({ zoom: 1, tx: 0, ty: 0 })
  })
})

describe('pinchView', () => {
  const start = { view: IDENTITY_VIEW, distance: 100, midX: 400, midY: 300 }

  it('กางนิ้วเป็นสองเท่า ได้ซูมสองเท่า', () => {
    expect(pinchView(start, 200, 400, 300, VW, VH).zoom).toBeCloseTo(2)
  })

  it('หุบนิ้วเข้าแล้วซูมลง แต่ไม่ต่ำกว่าขั้นต่ำ', () => {
    expect(pinchView(start, 10, 400, 300, VW, VH).zoom).toBe(MIN_ZOOM)
  })

  it('เลื่อนสองนิ้วโดยระยะเท่าเดิม = แพนอย่างเดียว ไม่เปลี่ยนซูม', () => {
    const zoomed = { view: { zoom: 2, tx: -100, ty: -50 }, distance: 100, midX: 400, midY: 300 }
    const panned = pinchView(zoomed, 100, 300, 300, VW, VH)
    expect(panned.zoom).toBeCloseTo(2)
    expect(panned.tx).toBeCloseTo(-200)
    expect(panned.ty).toBeCloseTo(-50)
  })

  it('กางเกินสุดแล้วซูมตันที่ MAX_ZOOM', () => {
    expect(pinchView(start, 9999, 400, 300, VW, VH).zoom).toBe(MAX_ZOOM)
  })

  it('ระยะเริ่มต้นเป็นศูนย์ก็ไม่พังและไม่เปลี่ยนซูม', () => {
    const degenerate = { view: IDENTITY_VIEW, distance: 0, midX: 400, midY: 300 }
    expect(pinchView(degenerate, 50, 400, 300, VW, VH).zoom).toBe(1)
  })
})

describe('toCssTransform', () => {
  it('เรียง translate ก่อน scale เพื่อให้เข้าคู่กับ transform-origin: 0 0', () => {
    expect(toCssTransform({ zoom: 2, tx: -10, ty: -20 })).toBe(
      'translate(-10px, -20px) scale(2)',
    )
  })
})
