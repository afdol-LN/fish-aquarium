import { useState } from 'react'
import type { ExportedSprite } from '../canvas/StrokeCanvas'
import { PALETTE } from '../canvas/config'
import { NICKNAME_MAX, checkNickname } from '../lib/nickname'
import { publishCreature } from '../lib/publish'
import { supabaseTarget } from '../lib/supabase'

interface Props {
  sprite: ExportedSprite
  onBack: () => void
  onStartOver: () => void
}

type Stage = 'asking' | 'sending' | 'done' | 'failed'

/**
 * หน้าสุดท้ายก่อนปลาขึ้นจอ — ยืนยันทิศหัวแล้วส่งขึ้น Supabase
 *
 * ถามทิศหัวตรงนี้เพราะ auto-rig รู้แค่ silhouette ไม่รู้ว่าปลายไหนคือหัว
 * สเปค v2 แก้ด้วยลูกศรบนกระดาษ แต่บน iPad ไม่มีกระดาษให้พิมพ์ลูกศร
 * และการเดาจากรูปทรงพลาดกับปลาหางพัดใหญ่ ซึ่งเด็กแก้เองไม่ได้
 *
 * ถ้าส่งไม่สำเร็จจะไม่ทิ้งภาพ — sprite ยังอยู่ใน state ของ DrawView กดลองใหม่ได้เลย
 */
export function SpritePreview({ sprite, onBack, onStartOver }: Props) {
  const [facing, setFacing] = useState<'left' | 'right'>('right')
  const [stage, setStage] = useState<Stage>('asking')
  const [detail, setDetail] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [published, setPublished] = useState<string | null>(null)

  const sending = stage === 'sending'
  const done = stage === 'done'

  async function release(): Promise<void> {
    // ตรวจชื่อก่อนยิงขึ้นเน็ต ถ้าชื่อไม่ผ่านจะได้บอกทันทีโดยไม่ต้องรอ round trip
    const checked = checkNickname(name)
    if (!checked.ok) {
      setNameError(checked.reason)
      return
    }

    setNameError(null)
    setStage('sending')
    setDetail(null)
    setPublished(checked.value)

    const result = await publishCreature(supabaseTarget, sprite, {
      facing,
      palette: PALETTE,
      nickname: checked.value,
    })

    if (result.ok) {
      setStage('done')
      return
    }
    setStage('failed')
    setDetail(result.message)
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="ปลาที่วาดเสร็จแล้ว">
      <div className="sheet">
        <h2 className="sheet-title">{TITLE[stage]}</h2>

        <div className="preview">
          <img src={sprite.url} alt="ปลาที่วาด" />
        </div>

        {stage === 'asking' && (
          <>
            <p className="dims">ปลาหันหน้าไปทางไหน?</p>
            <div className="facing" role="group" aria-label="ทิศที่ปลาหันหน้าไป">
              <button
                type="button"
                className="chip"
                aria-pressed={facing === 'left'}
                onClick={() => setFacing('left')}
              >
                ◀ ซ้าย
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={facing === 'right'}
                onClick={() => setFacing('right')}
              >
                ขวา ▶
              </button>
            </div>

            <label className="name-field">
              <span className="dims">ตั้งชื่อปลา (ไม่ตั้งก็ได้)</span>
              <input
                type="text"
                value={name}
                maxLength={NICKNAME_MAX}
                placeholder="เจ้าส้ม"
                enterKeyHint="done"
                onChange={(event) => {
                  setName(event.target.value)
                  setNameError(null)
                }}
              />
            </label>

            {nameError !== null && (
              <p className="name-error" role="alert">
                {nameError}
              </p>
            )}
          </>
        )}

        {done && (
          <p className="dims">
            {published !== null ? `${published} · ` : ''}
            {sprite.width} × {sprite.height} px · ขึ้นจอแล้ว
          </p>
        )}

        <p className="status" role="status">
          {STATUS[stage]}
        </p>

        {stage === 'failed' && detail !== null && <p className="detail">{detail}</p>}

        <div className="sheet-actions">
          {!done && (
            <button type="button" className="chip" onClick={onBack} disabled={sending}>
              กลับไปวาดต่อ
            </button>
          )}

          {done ? (
            <>
              <a className="chip" href={sprite.url} download={`fish-${Date.now()}.png`}>
                บันทึกลงเครื่อง
              </a>
              <button type="button" className="release" onClick={onStartOver}>
                วาดตัวใหม่
              </button>
            </>
          ) : (
            <button type="button" className="release" onClick={release} disabled={sending}>
              {stage === 'failed' ? 'ลองใหม่' : 'ปล่อยลงน้ำ'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const TITLE: Record<Stage, string> = {
  asking: 'วาดเสร็จแล้ว!',
  sending: 'กำลังปล่อยลงน้ำ',
  done: 'ปล่อยลงน้ำแล้ว!',
  failed: 'ส่งไม่สำเร็จ',
}

const STATUS: Record<Stage, string> = {
  asking: '',
  sending: 'กำลังส่งขึ้นจอ รอสักครู่นะ',
  done: 'ไปดูปลาของหนูบนจอใหญ่ได้เลย',
  // ต้องบอกให้ชัดว่าภาพไม่หาย ไม่งั้นเด็กจะคิดว่าต้องวาดใหม่ทั้งตัว
  failed: 'ภาพยังอยู่ กดลองใหม่ได้เลย',
}
