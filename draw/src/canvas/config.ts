/**
 * ขนาดพื้นที่วาดแบบ logical — คงที่เสมอไม่ว่าจอจะขนาดไหน
 * พิกัดของ stroke ทุกจุดอยู่ในระบบนี้ CSS เป็นคนย่อ/ขยายให้พอดีจอ
 */
export const CANVAS_W = 1024
export const CANVAS_H = 768

/** ภาพจะไปขึ้นจอโปรเจกเตอร์ จึง export ที่ความละเอียดสูงกว่าที่แสดงบน iPad */
export const EXPORT_SCALE = 2

/** เผื่อขอบรอบภาพวาดกันเส้นโดนตัด (logical px) */
export const EXPORT_PADDING = 12

/** สีเข้มพอให้เห็นชัดบนพื้นน้ำสีเข้ม — ไม่มีสีอ่อนใกล้ขาวเพราะจะหายไปกับพื้น */
export const PALETTE = [
  '#E23D28',
  '#F4763B',
  '#F7C948',
  '#8BC34A',
  '#2E9E5B',
  '#2BB3C0',
  '#2C6BED',
  '#7B4FD1',
  '#E45CA8',
  '#8A5A2B',
  '#5B6B78',
  '#1B2A33',
] as const

export const BRUSH_SIZES = [6, 16, 32] as const
export const DEFAULT_BRUSH_SIZE = BRUSH_SIZES[1]
export const ERASER_SIZE = 40
