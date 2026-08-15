/**
 * ภาพที่ export ออกมาจาก StrokeCanvas ในรูป RGBA เรียงแบบ ImageData
 * pipeline อ่านเฉพาะ alpha ที่ index*4+3 — alpha channel คือ silhouette ของปลาโดยตรง
 */
export interface Mask {
  data: Uint8ClampedArray
  width: number
  height: number
}

export type RigProfile = 'undulate' | 'pulse' | 'drift'

/**
 * ผลของ auto-rig ที่ฝั่งจอเอาไปทำ mesh deformation
 * เก็บลง column `rig` ของตาราง creatures ตรง ๆ ในรูป JSON
 */
export interface Rig {
  version: 1
  profile: RigProfile
  /** เรเดียน · ทิศของแกนยาว ชี้จากหางไปหัว */
  angle: number
  /** อัตราส่วนความยาวต่อความกว้างตามแกนหลัก · วงกลมได้ 1 */
  elongation: number
  /** เรียงจากหัวไปหาง · joints[0] คือหัวเสมอ · พิกัดอยู่ในระบบเดียวกับ mask */
  joints: [number, number][]
  /** ความแรงของคลื่น เทียบเป็นสัดส่วนของความยาวตัว */
  amplitude: number
}
