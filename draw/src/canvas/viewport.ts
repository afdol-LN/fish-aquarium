/**
 * มุมมองกระดาษ (ซูม/เลื่อน) — คณิตศาสตร์ล้วน ไม่แตะ DOM จึงเทสใน node ได้
 *
 * ซูมทำด้วย CSS transform บนตัว canvas ไม่ได้ยุ่งกับ backing store หรือพิกัดที่เก็บใน stroke
 * เพราะสองเหตุผล:
 * 1. ขยาย backing store ตามซูมจะกินหน่วยความจำเป็นกำลังสอง และทำให้การเทสี
 *    (ซึ่งต้องอ่าน pixel ทั้งผืน) ช้าลงตามไปด้วย
 * 2. พิกัดของ stroke ยังอยู่ในระบบ logical เดิม ภาพที่ export จึงไม่เปลี่ยนตามซูม
 *
 * แลกด้วยความคมที่ลดลงเมื่อซูมเกินความละเอียดจริงของ canvas จึงจำกัดไว้ที่ MAX_ZOOM
 */
export const MIN_ZOOM = 1
export const MAX_ZOOM = 3

export interface View {
  zoom: number
  /** เลื่อนในหน่วย CSS px ของกรอบกระดาษ ใช้คู่กับ transform-origin: 0 0 */
  tx: number
  ty: number
}

export const IDENTITY_VIEW: View = { zoom: MIN_ZOOM, tx: 0, ty: 0 }

/** ข้อมูล ณ ตอนเริ่มจีบสองนิ้ว ใช้เป็นฐานอ้างอิงตลอดทั้ง gesture */
export interface PinchStart {
  view: View
  distance: number
  midX: number
  midY: number
}

export function clampZoom(zoom: number): number {
  if (Number.isNaN(zoom)) return MIN_ZOOM
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/**
 * ไม่ให้เลื่อนกระดาษจนหลุดกรอบเห็นพื้นว่างข้าง ๆ
 * ที่ซูม 1 เท่า กระดาษพอดีกรอบอยู่แล้ว จึงบังคับให้ tx/ty เป็น 0
 */
export function clampView(view: View, viewportW: number, viewportH: number): View {
  const zoom = clampZoom(view.zoom)
  return {
    zoom,
    tx: Math.min(0, Math.max(viewportW * (1 - zoom), view.tx)),
    ty: Math.min(0, Math.max(viewportH * (1 - zoom), view.ty)),
  }
}

/** ซูมโดยตรึงจุด anchor (พิกัดในกรอบกระดาษ) ให้อยู่กับที่ — ใช้กับ slider */
export function zoomAround(
  view: View,
  nextZoom: number,
  anchorX: number,
  anchorY: number,
  viewportW: number,
  viewportH: number,
): View {
  const zoom = clampZoom(nextZoom)
  // จุดบนกระดาษที่อยู่ใต้ anchor ตอนนี้ ต้องยังอยู่ใต้ anchor หลังซูม
  const paperX = (anchorX - view.tx) / view.zoom
  const paperY = (anchorY - view.ty) / view.zoom
  return clampView(
    { zoom, tx: anchorX - paperX * zoom, ty: anchorY - paperY * zoom },
    viewportW,
    viewportH,
  )
}

/**
 * อัปเดตมุมมองระหว่างจีบสองนิ้ว — ทำทั้งซูมและเลื่อนพร้อมกัน
 * ตรึงจุดบนกระดาษที่อยู่ใต้จุดกึ่งกลางนิ้วตอนเริ่ม ให้ตามจุดกึ่งกลางปัจจุบันไป
 * ผลคือเลื่อนสองนิ้วเฉย ๆ ก็แพนได้ ไม่ต้องแยก gesture
 */
export function pinchView(
  start: PinchStart,
  distance: number,
  midX: number,
  midY: number,
  viewportW: number,
  viewportH: number,
): View {
  const ratio = start.distance > 0 ? distance / start.distance : 1
  const zoom = clampZoom(start.view.zoom * ratio)
  const paperX = (start.midX - start.view.tx) / start.view.zoom
  const paperY = (start.midY - start.view.ty) / start.view.zoom
  return clampView(
    { zoom, tx: midX - paperX * zoom, ty: midY - paperY * zoom },
    viewportW,
    viewportH,
  )
}

export function toCssTransform(view: View): string {
  return `translate(${view.tx}px, ${view.ty}px) scale(${view.zoom})`
}
