import type { RigProfile } from '@sketch-aquarium/pipeline'

/** วินาทีต่อการสะบัดหางหนึ่งรอบ */
export const WAVE_PERIOD = 1

/**
 * ความคดของคลื่นบนตัวปลา คิดเป็นจำนวนคลื่นเต็มตลอดความยาวตัว
 *
 * มากกว่าครึ่งคลื่นนิดหน่อย — หัวกับหางจึงอยู่คนละฝั่งได้ในบางจังหวะ
 * ถ้าน้อยกว่านี้ทั้งตัวจะโบกพร้อมกันเหมือนไม้กระดานแข็ง ถ้ามากกว่านี้จะดูเป็นงู
 */
const WAVES_PER_BODY = 0.6

/**
 * ความชันของ envelope จากหัวไปหาง
 * ยกกำลังมากกว่า 1 ทำให้ครึ่งหน้าของตัวแทบนิ่งแล้วไปสะบัดแรงที่ท้าย
 */
const TAPER = 1.8

/** จังหวะการเต้นของ profile pulse — ช้ากว่าการสะบัดหางเพราะเป็นการหายใจ ไม่ใช่การว่าย */
const PULSE_PERIOD = 1.6

export interface DeformInput {
  profile: RigProfile
  /** จาก rig — สัดส่วนของความยาวตัว */
  amplitude: number
  /** ตำแหน่งบนแกนลำตัว · 0 = หัว · 1 = หาง */
  u: number
  /** วินาทีตั้งแต่ปลาตัวนี้เข้าฉาก */
  time: number
  /** ต่างกันในแต่ละตัว ไม่ให้ทั้งฝูงสะบัดหางพร้อมกันเป็นจังหวะเดียว */
  phase: number
}

/**
 * ระยะที่จุดบนตัวปลาต้องขยับในแนวตั้งฉากกับลำตัว คิดเป็นสัดส่วนของความยาวตัว
 *
 * เครื่องหมายลบหน้า u ในสมการคือหัวใจ — มันทำให้คลื่นวิ่งจากหัวไปหาง
 * ถ้าสลับเป็นบวก ปลาจะดูเหมือนถูกดันจากข้างหลังแทนที่จะว่ายเอง
 */
export function lateralOffset({ profile, amplitude, u, time, phase }: DeformInput): number {
  if (profile !== 'undulate') return 0

  const angle = 2 * Math.PI * (time / WAVE_PERIOD - WAVES_PER_BODY * u) + phase
  return amplitude * Math.pow(u, TAPER) * Math.sin(angle)
}

/**
 * ตัวคูณขนาดสำหรับรูปทรงกลมอย่างแมงกะพรุนหรือปลาปักเป้า ซึ่งบิดตัวไม่ได้
 * ขยายหดทั้งตัวพร้อมกัน จึงไม่ขึ้นกับตำแหน่งบนตัวปลา
 */
export function pulseScale({ profile, amplitude, time, phase }: DeformInput): number {
  if (profile !== 'pulse') return 1

  return 1 + amplitude * Math.sin(2 * Math.PI * (time / PULSE_PERIOD) + phase)
}
