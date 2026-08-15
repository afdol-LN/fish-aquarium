export type NicknameCheck = { ok: true; value: string | null } | { ok: false; reason: string }

export const NICKNAME_MAX = 24

/**
 * ตรวจชื่อปลาที่เด็กพิมพ์
 *
 * ไม่ตั้งชื่อก็ได้ — เด็กบางคนขี้อายหรือยังเขียนไม่คล่อง การบังคับให้พิมพ์
 * จะทำให้คิวติดและเด็กบางคนไม่ได้ปล่อยปลาเลย
 *
 * **ตัวกรองนี้กันได้แค่คำตรง ๆ** คนที่ตั้งใจเลี่ยงเลี่ยงได้เสมอ มันมีไว้กันคำที่
 * เด็กพิมพ์แบบไม่ได้คิดอะไรมาก ด่านจริงคือหน้าจัดการที่คนคุมงานกดเปลี่ยนชื่อได้
 */
export function checkNickname(raw: string): NicknameCheck {
  const value = raw.trim().replace(/\s+/g, ' ')
  if (value === '') return { ok: true, value: null }

  if (value.length > NICKNAME_MAX) {
    return { ok: false, reason: `ชื่อยาวไป ตั้งให้สั้นกว่า ${NICKNAME_MAX} ตัวนะ` }
  }

  if (hasBannedWord(value)) {
    return { ok: false, reason: 'ชื่อนี้ใช้ไม่ได้ ลองตั้งชื่ออื่นนะ' }
  }

  return { ok: true, value }
}

/**
 * คำที่ต้องเจอเป็นคำเต็ม ๆ เท่านั้น
 * สั้นและไปโผล่กลางคำบริสุทธิ์ได้ง่าย — ถ้าเทียบแบบ substring
 * "classic" กับ "Grass" จะโดนปฏิเสธทั้งคู่
 */
const WHOLE_WORDS = ['ass', 'cock', 'dick', 'sex', 'fag', 'hell', 'damn']

/**
 * คำที่เจอตรงไหนก็ถือว่าใช่ ใช้กับภาษาไทยซึ่งไม่มีการเว้นวรรคระหว่างคำ
 * จึงหาขอบเขตคำไม่ได้ และกับคำอังกฤษที่ยาวพอจะไม่ไปชนคำบริสุทธิ์
 */
const ANYWHERE = [
  'ควย',
  'หี',
  'เย็ด',
  'เหี้ย',
  'สัส',
  'ระยำ',
  'ชิบหาย',
  'กระหรี่',
  'ส้นตีน',
  'อีดอก',
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'pussy',
  'asshole',
  'bastard',
  'whore',
  'slut',
  'nigger',
  'porn',
]

/**
 * คำสุภาพที่บังเอิญมีคำต้องห้ามเป็นส่วนประกอบ ตัดทิ้งก่อนตรวจ
 * ภาษาไทยไม่มีขอบเขตคำให้ยึด จึงต้องยกเว้นเป็นราย ๆ ไป
 */
const INNOCENT = ['หีบ']

function hasBannedWord(value: string): boolean {
  const tight = stripInnocent(normalize(value))
  if (ANYWHERE.some((term) => tight.includes(normalize(term)))) return true

  const words = normalize(value, { keepSpaces: true }).split(' ').filter(Boolean)
  return words.some((word) => WHOLE_WORDS.includes(word))
}

function stripInnocent(tight: string): string {
  let result = tight
  for (const word of INNOCENT) result = result.split(normalize(word)).join('')
  return result
}

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '(': 'c',
}

/**
 * ทำให้รูปแบบที่ใช้เลี่ยงกลับมาเหมือนกันหมด
 * "ค ว ย" · "คววย" · "ค-ว-ย" ต้องกลายเป็นข้อความเดียวกันก่อนเทียบ
 * ไม่งั้นตัวกรองจะจับได้แค่คนที่พิมพ์ตรง ๆ ซึ่งแทบไม่มี
 */
function normalize(value: string, options?: { keepSpaces: boolean }): string {
  const keepSpaces = options?.keepSpaces === true
  let result = value.toLowerCase()

  result = [...result].map((char) => LEET[char] ?? char).join('')

  // วรรณยุกต์และไม้ทัณฑฆาตเปลี่ยนได้โดยคำยังอ่านออกเหมือนเดิม
  result = result.replace(/[็-๎]/g, '')

  // เหลือแต่ตัวอักษรไทย อังกฤษ ตัวเลข (และช่องว่างถ้าขอไว้)
  result = result.replace(keepSpaces ? /[^฀-๿a-z0-9 ]/g : /[^฀-๿a-z0-9]/g, '')

  // ยุบตัวซ้ำติดกันให้เหลือตัวเดียว: "fuuuck" → "fuck"
  return result.replace(/(.)\1+/g, '$1')
}
