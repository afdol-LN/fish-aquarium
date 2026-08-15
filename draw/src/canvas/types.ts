export type Tool = 'brush' | 'eraser' | 'fill'

/**
 * พิกัดใน logical canvas space (CANVAS_W × CANVAS_H) ไม่ใช่พิกัดบนหน้าจอ
 * ทำแบบนี้เพื่อให้ภาพที่ export ออกมาเหมือนกันทุกเครื่องไม่ว่าจอจะขนาดไหน
 */
export interface Point {
  x: number
  y: number
  /** แรงกดหลังกรอง noise แล้ว ช่วง 0..1 */
  p: number
}

export interface StrokeStyle {
  tool: 'brush' | 'eraser'
  color: string
  /** ความหนาฐาน (logical px) ก่อนคูณด้วยแรงกด */
  width: number
  /**
   * ใช้แรงกดคุมความหนาไหม — ตัดสินครั้งเดียวตอนเริ่มเส้นแล้วคงที่ตลอดเส้น
   *
   * เดิมเคยเดาจากตัวเลข pressure ที่สะสมมา ซึ่งพังสองทาง: จุดแรกของเส้นยังไม่มี
   * ข้อมูลพอจะเดา เลยแต้มจุดด้วยความหนาเต็มจนเห็นเป็นก้อน และคำตอบพลิกได้
   * กลางเส้นทำให้ความหนากระโดด ตอนนี้ตัดสินจาก pointerType ตรง ๆ ไปเลย
   */
  usePressure: boolean
}

export interface Stroke extends StrokeStyle {
  points: Point[]
}

/**
 * การเทสีเก็บแค่จุดที่แตะกับสี ไม่ได้เก็บผลลัพธ์เป็น pixel
 * เพราะผลของมันขึ้นกับว่าตอนนั้นมีเส้นอะไรอยู่บ้าง เวลา replay จึงต้อง
 * เล่นซ้ำตามลำดับเดิม แล้วมันจะได้ผลเดิมเสมอ — undo จึงยังเป็นแค่ pop()
 */
export interface Fill {
  tool: 'fill'
  color: string
  origin: Point
}

/** ทุกอย่างที่ผู้ใช้ทำลงบนกระดาษ เรียงตามลำดับเวลา */
export type Op = Stroke | Fill

export function isStroke(op: Op): op is Stroke {
  return op.tool !== 'fill'
}

export interface Bounds {
  x: number
  y: number
  w: number
  h: number
}
