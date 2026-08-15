import { useEffect, useState } from 'react'
import { usePenCanvas } from '../hooks/usePenCanvas'
import { BRUSH_SIZES, PALETTE } from '../canvas/config'
import { MAX_ZOOM, MIN_ZOOM } from '../canvas/viewport'
import type { ExportedSprite } from '../canvas/StrokeCanvas'
import { SpritePreview } from './SpritePreview'

const NOTICE_MS = 3200

export function DrawView() {
  const pen = usePenCanvas()
  const [sprite, setSprite] = useState<ExportedSprite | null>(null)
  const [busy, setBusy] = useState(false)

  // object URL ของพรีวิวต้องคืนหน่วยความจำเมื่อเลิกใช้ ไม่งั้นรั่วสะสมทั้งวัน
  useEffect(() => {
    if (sprite === null) return
    return () => URL.revokeObjectURL(sprite.url)
  }, [sprite])

  // ข้อความเตือนหายเอง — เด็กไม่ต้องกดปิด
  const { notice, dismissNotice } = pen
  useEffect(() => {
    if (notice === null) return
    const timer = window.setTimeout(dismissNotice, NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [notice, dismissNotice])

  async function handleRelease(): Promise<void> {
    setBusy(true)
    try {
      const result = await pen.exportPng()
      if (result !== null) setSprite(result)
    } finally {
      setBusy(false)
    }
  }

  function handleStartOver(): void {
    setSprite(null)
    pen.clear()
  }

  const nothingDrawn = pen.opCount === 0
  const zoomed = pen.zoom > MIN_ZOOM

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1 className="title">วาดปลาของหนู</h1>
          <p className="subtitle">
            {pen.penDetected
              ? 'เจอปากกาแล้ว วางมือบนจอได้เลย · ใช้สองนิ้วซูมได้'
              : 'ใช้ Apple Pencil วาดได้เลย · ใช้สองนิ้วซูมได้'}
          </p>
        </div>

        <div className="zoom">
          <span className="zoom-icon" aria-hidden="true">
            🔍
          </span>
          <input
            type="range"
            className="zoom-slider"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.05}
            value={pen.zoom}
            aria-label="ซูมกระดาษ"
            onChange={(event) => pen.setZoom(Number(event.target.value))}
          />
          <span className="zoom-value">{Math.round(pen.zoom * 100)}%</span>
          <button type="button" className="chip chip-sm" disabled={!zoomed} onClick={pen.resetZoom}>
            พอดีจอ
          </button>
        </div>
      </header>

      <main className="stage">
        <div className="paper">
          <div className="hint" aria-hidden="true" data-hidden={zoomed}>
            <span className="hint-text">ให้หันหน้าทางนี้นะ</span>
            <svg className="hint-arrow" viewBox="0 0 120 40" fill="none">
              <path
                d="M4 20h100M92 8l14 12-14 12"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <canvas
            ref={pen.canvasRef}
            className={pen.tool === 'fill' ? 'surface surface-fill' : 'surface'}
          />
        </div>
        <p className="notice" role="status" data-shown={pen.notice !== null}>
          {pen.notice ?? ''}
        </p>
      </main>

      <footer className="toolbar">
        <div className="palette" role="group" aria-label="เลือกสี">
          {PALETTE.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className="swatch"
              style={{ background: swatch }}
              aria-label={`สี ${swatch}`}
              aria-pressed={pen.tool !== 'eraser' && pen.color === swatch}
              onClick={() => pen.setColor(swatch)}
            />
          ))}
        </div>

        <div className="tools">
          <div className="sizes" role="group" aria-label="ขนาดหัวแปรง">
            {BRUSH_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                className="size"
                aria-label={`หัวแปรงขนาด ${size}`}
                aria-pressed={pen.brushSize === size && pen.tool === 'brush'}
                onClick={() => {
                  pen.setBrushSize(size)
                  pen.setTool('brush')
                }}
              >
                <span className="dot" style={{ width: size, height: size }} />
              </button>
            ))}
          </div>

          <button
            type="button"
            className="chip"
            aria-pressed={pen.tool === 'fill'}
            onClick={() => pen.setTool('fill')}
          >
            เทสี
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={pen.tool === 'eraser'}
            onClick={() => pen.setTool('eraser')}
          >
            ยางลบ
          </button>
          <button type="button" className="chip" disabled={nothingDrawn} onClick={pen.undo}>
            ย้อนกลับ
          </button>
          <button type="button" className="chip" disabled={nothingDrawn} onClick={pen.clear}>
            ล้าง
          </button>
          <button
            type="button"
            className="release"
            disabled={nothingDrawn || busy}
            onClick={() => void handleRelease()}
          >
            ปล่อยลงน้ำ!
          </button>
        </div>
      </footer>

      {sprite !== null && (
        <SpritePreview
          sprite={sprite}
          onBack={() => setSprite(null)}
          onStartOver={handleStartOver}
        />
      )}
    </div>
  )
}
