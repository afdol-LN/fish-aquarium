import type { Mask } from '@sketch-aquarium/pipeline'
import { CANVAS_H, CANVAS_W, EXPORT_PADDING, EXPORT_SCALE } from './config'
import { computeFloodFill, parseHexColor } from './floodFill'
import { clampBounds, drawingBounds, midpoint, widthAt } from './strokeMath'
import { isStroke, type Fill, type Op, type Point, type Stroke, type StrokeStyle } from './types'

export interface ExportedSprite {
  blob: Blob
  /** object URL สำหรับพรีวิว — ผู้เรียกต้อง revoke เองเมื่อเลิกใช้ */
  url: string
  width: number
  height: number
  /** pixel ของภาพเดียวกัน — alpha channel คือ silhouette ที่ auto-rig ใช้ */
  mask: Mask
}

export type FillOutcome =
  | 'ok'
  /** สีไหลไปถึงขอบกระดาษ — เส้นไม่ปิด หรือแตะนอกรูป */
  | 'leak'
  /** แตะบนเส้นทึบ ไม่มีอะไรให้เท */
  | 'nothing'

/**
 * เครื่องวาดเส้นบน <canvas> — TypeScript ล้วน ไม่รู้จัก React เลย
 * ทำให้ logic การวาดทดสอบและใช้ซ้ำได้โดยไม่ต้อง render component
 *
 * ความจริงสามข้อที่กำหนดการออกแบบไฟล์นี้:
 * 1. เก็บทุกอย่างที่ผู้ใช้ทำเป็น array ของ op แล้วเล่นซ้ำตามลำดับเมื่อ undo
 *    undo จึงเป็นแค่ pop() ไม่ต้องเก็บ ImageData snapshot ที่กินหน่วยความจำมหาศาล
 *    การเทสีก็เข้าโมเดลนี้ได้ เพราะเล่นซ้ำตามลำดับเดิมย่อมได้ผลเดิมเสมอ
 * 2. ระหว่างลากเส้นวาดเฉพาะ segment ใหม่ ไม่ redraw ทั้งภาพ ไม่งั้นพอเส้นเยอะ
 *    การวาดจะหน่วงขึ้นเรื่อย ๆ จนใช้ไม่ได้
 * 3. ตอน export ต้องเรนเดอร์เต็มหน้ากระดาษก่อนแล้วค่อยครอป ห้ามครอปก่อน
 *    เพราะการเทสีจะเห็นขอบเขตคนละแบบ แล้วได้ผลไม่ตรงกับที่เด็กเห็นตอนวาด
 */
export class StrokeCanvas {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private ops: Op[] = []
  private active: Stroke | null = null
  /** จำนวน segment ของเส้นที่กำลังลากซึ่งวาดลงจอไปแล้ว */
  private drawnSegments = 0
  /**
   * scale ที่ backing store ถูกตั้งไว้จริง — อ่าน devicePixelRatio ที่ resize() ที่เดียว
   *
   * ถ้าปล่อยให้แต่ละเมธอดไปอ่าน devicePixelRatio เอง พอค่ามันเปลี่ยนกลางทาง
   * (หมุนจอ ต่อจอนอก Stage Manager เปลี่ยนซูมเบราว์เซอร์) transform จะไม่ตรงกับ
   * ขนาด buffer แล้วทุกอย่างที่วาดหลังจากนั้นจะเพี้ยนตำแหน่งและขนาดทั้งใบ
   */
  private renderScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (ctx === null) throw new Error('เปิด 2d context ของ canvas ไม่ได้')
    this.canvas = canvas
    this.ctx = ctx
    this.resize()
  }

  get opCount(): number {
    return this.ops.length
  }

  /** ยังไม่มีอะไรให้ปล่อยลงน้ำ (มีแต่ยางลบ หรือไม่มีอะไรเลย) */
  get isEmpty(): boolean {
    return this.ops.every((op) => op.tool === 'eraser')
  }

  /** อ่านสำเนา op ออกไป — P1 จะใช้ทำ rig และเก็บสีที่ใช้จริง */
  getOps(): Op[] {
    return this.ops.map((op) => (isStroke(op) ? { ...op, points: [...op.points] } : { ...op }))
  }

  /**
   * ตั้งขนาด backing store ตาม devicePixelRatio
   * ถ้าไม่ทำ เส้นจะเบลอบนจอ Retina เพราะ canvas ถูก CSS ยืดขึ้นมา
   */
  resize(): void {
    this.renderScale = window.devicePixelRatio || 1
    this.canvas.width = Math.round(CANVAS_W * this.renderScale)
    this.canvas.height = Math.round(CANVAS_H * this.renderScale)
    // การตั้ง width/height ล้าง context state ทั้งหมด รวมถึง transform
    this.redraw()
  }

  redraw(): void {
    const scale = this.renderScale
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0)
    this.ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    renderOps(this.ctx, this.ops, scale)
    if (this.active !== null) {
      renderStroke(this.ctx, this.active)
      this.drawnSegments = Math.max(0, this.active.points.length - 1)
    }
  }

  begin(style: StrokeStyle, point: Point): void {
    this.active = { ...style, points: [point] }
    this.drawnSegments = 0
    // แต้มจุดไว้ก่อน เพื่อให้แตะแล้วปล่อยทันทีก็ยังเห็นรอย
    renderDot(this.ctx, this.active, point)
  }

  extend(points: Point[]): void {
    const active = this.active
    if (active === null || points.length === 0) return

    active.points.push(...points)
    const pts = active.points

    this.ctx.save()
    applyStrokeStyle(this.ctx, active)
    for (let i = this.drawnSegments; i <= pts.length - 2; i += 1) {
      drawSegment(this.ctx, active, i)
    }
    this.ctx.restore()

    this.drawnSegments = Math.max(this.drawnSegments, pts.length - 1)
  }

  end(): void {
    const active = this.active
    if (active === null) return

    if (active.points.length >= 2) {
      // segment สุดท้ายลากจากจุดกึ่งกลางไปถึงปลายจริง ไม่งั้นเส้นจะสั้นกว่าที่ลาก
      this.ctx.save()
      applyStrokeStyle(this.ctx, active)
      drawTail(this.ctx, active)
      this.ctx.restore()
    }

    this.ops.push(active)
    this.active = null
    this.drawnSegments = 0
  }

  /**
   * ทิ้งเส้นที่กำลังลากอยู่แล้วลบรอยของมันออกจากจอ
   * ใช้ตอนปากกาแตะลงมาระหว่างที่นิ้วหรือฝ่ามือกำลังลากอยู่ — ปากกาชนะเสมอ
   */
  abort(): void {
    if (this.active === null) return
    this.active = null
    this.drawnSegments = 0
    this.redraw()
  }

  /**
   * เทสีลงที่จุดที่แตะ — บันทึกเป็น op ก็ต่อเมื่อทำได้จริงเท่านั้น
   *
   * แตะพื้นที่ว่างข้างในรูป = ระบายข้างในให้เต็ม
   * แตะบนเส้นที่วาดไว้ = เปลี่ยนสีทั้งเส้นนั้น (ผลพลอยได้ที่ใช้งานได้ดี)
   *
   * ถ้าสีรั่วออกไปถึงขอบกระดาษจะไม่แตะภาพเลย แล้วคืน 'leak' ให้ UI ไปบอกเด็ก
   * ว่าต้องวาดเส้นให้บรรจบก่อน — จุดนี้คือสิ่งที่กระดาษทำไม่ได้ เพราะบนกระดาษ
   * กว่าจะรู้ว่าเส้นไม่ปิดก็ตอนสแกนเสร็จแล้ว
   */
  fillAt(color: string, point: Point): FillOutcome {
    const fill: Fill = { tool: 'fill', color, origin: point }
    const outcome = paintFill(this.ctx, fill, this.renderScale)
    if (outcome === 'ok') this.ops.push(fill)
    return outcome
  }

  undo(): void {
    if (this.active !== null) return
    this.ops.pop()
    this.redraw()
  }

  clear(): void {
    this.ops = []
    this.active = null
    this.redraw()
  }

  /**
   * เรนเดอร์ใหม่ที่ EXPORT_SCALE เท่า ตัดตามกรอบภาพวาด แล้วคืนเป็น PNG โปร่งใส
   * alpha channel ของภาพนี้คือ silhouette ของปลาโดยตรง ไม่ต้องแยกพื้นหลังอีก
   */
  async exportPng(): Promise<ExportedSprite | null> {
    const raw = drawingBounds(this.ops, EXPORT_PADDING)
    if (raw === null) return null
    const bounds = clampBounds(raw, CANVAS_W, CANVAS_H)

    // เต็มหน้ากระดาษก่อน เพื่อให้การเทสีเห็นขอบเขตเดียวกับตอนเด็กวาด
    const full = document.createElement('canvas')
    full.width = Math.round(CANVAS_W * EXPORT_SCALE)
    full.height = Math.round(CANVAS_H * EXPORT_SCALE)
    const fullCtx = full.getContext('2d')
    if (fullCtx === null) return null
    fullCtx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0)
    renderOps(fullCtx, this.ops, EXPORT_SCALE)

    // แล้วค่อยครอปเฉพาะส่วนที่มีภาพ
    const out = document.createElement('canvas')
    out.width = Math.max(1, Math.round(bounds.w * EXPORT_SCALE))
    out.height = Math.max(1, Math.round(bounds.h * EXPORT_SCALE))
    const outCtx = out.getContext('2d')
    if (outCtx === null) return null
    outCtx.drawImage(
      full,
      Math.round(bounds.x * EXPORT_SCALE),
      Math.round(bounds.y * EXPORT_SCALE),
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height,
    )

    const blob = await new Promise<Blob | null>((resolve) => {
      out.toBlob(resolve, 'image/png')
    })
    if (blob === null) return null

    // หยิบ pixel ออกมาตอนนี้เลย เพราะ auto-rig ต้องใช้ alpha channel เป็น silhouette
    // ถ้าไม่เก็บไว้ ต้องเอา PNG ไป decode กลับเป็นภาพอีกรอบเพื่ออ่านสิ่งที่เพิ่งวาดไป
    const mask = outCtx.getImageData(0, 0, out.width, out.height)

    return {
      blob,
      url: URL.createObjectURL(blob),
      width: out.width,
      height: out.height,
      mask: { data: mask.data, width: mask.width, height: mask.height },
    }
  }
}

// ── การเรนเดอร์ ────────────────────────────────────────────────────────────

/** เล่น op ทั้งหมดตามลำดับ — ลำดับสำคัญ เพราะการเทสีขึ้นกับเส้นที่มีอยู่ก่อนหน้า */
function renderOps(ctx: CanvasRenderingContext2D, ops: Op[], scale: number): void {
  for (const op of ops) {
    if (isStroke(op)) renderStroke(ctx, op)
    else paintFill(ctx, op, scale)
  }
}

function paintFill(ctx: CanvasRenderingContext2D, fill: Fill, scale: number): FillOutcome {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  const x = Math.round(fill.origin.x * scale)
  const y = Math.round(fill.origin.y * scale)

  // getImageData/putImageData ทำงานในหน่วย device pixel ไม่สนใจ transform ที่ตั้งไว้
  const image = ctx.getImageData(0, 0, width, height)
  const result = computeFloodFill(image.data, width, height, x, y)
  if (result.touchesBorder) return 'leak'
  if (result.count === 0) return 'nothing'

  const [r, g, b] = parseHexColor(fill.color)
  const data = image.data
  for (let i = 0; i < result.mask.length; i += 1) {
    if (result.mask[i] === 0) continue
    const offset = i * 4
    data[offset] = r
    data[offset + 1] = g
    data[offset + 2] = b
    data[offset + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return 'ok'
}

function applyStrokeStyle(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = stroke.color
  // ยางลบไม่ได้ทาสีขาวทับ แต่เจาะ alpha ออกจริง ๆ เพื่อให้ silhouette ถูกต้อง
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
}

/**
 * segment i ลากจากจุดกึ่งกลางของคู่ก่อนหน้า ไปยังจุดกึ่งกลางของคู่ถัดไป
 * โดยใช้จุดที่ i เป็น control point — วิธีนี้ทำให้เส้นโค้งต่อกันเรียบ
 * และวาดทีละ segment ได้ จึงรองรับความหนาที่เปลี่ยนตามแรงกด
 */
function drawSegment(ctx: CanvasRenderingContext2D, stroke: Stroke, index: number): void {
  const pts = stroke.points
  const cur = pts[index]
  const next = pts[index + 1]
  const from = index === 0 ? cur : midpoint(pts[index - 1], cur)
  const to = midpoint(cur, next)

  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.quadraticCurveTo(cur.x, cur.y, to.x, to.y)
  ctx.lineWidth = (widthAt(stroke, cur) + widthAt(stroke, next)) / 2
  ctx.stroke()
}

function drawTail(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const pts = stroke.points
  const last = pts[pts.length - 1]
  const from = midpoint(pts[pts.length - 2], last)

  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(last.x, last.y)
  ctx.lineWidth = widthAt(stroke, last)
  ctx.stroke()
}

function renderDot(ctx: CanvasRenderingContext2D, stroke: Stroke, point: Point): void {
  ctx.save()
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  ctx.fillStyle = stroke.color
  ctx.beginPath()
  ctx.arc(point.x, point.y, widthAt(stroke, point) / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** เรนเดอร์เส้นทั้งเส้น ใช้ตอน redraw และตอน export */
function renderStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const pts = stroke.points
  if (pts.length === 0) return
  if (pts.length === 1) {
    renderDot(ctx, stroke, pts[0])
    return
  }

  ctx.save()
  applyStrokeStyle(ctx, stroke)
  for (let i = 0; i <= pts.length - 2; i += 1) {
    drawSegment(ctx, stroke, i)
  }
  drawTail(ctx, stroke)
  ctx.restore()
}
