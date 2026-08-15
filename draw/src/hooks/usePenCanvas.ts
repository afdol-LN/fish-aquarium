import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { StrokeCanvas, type ExportedSprite } from '../canvas/StrokeCanvas'
import {
  CANVAS_H,
  CANVAS_W,
  DEFAULT_BRUSH_SIZE,
  ERASER_SIZE,
  PALETTE,
} from '../canvas/config'
import { clamp01, smoothPressure } from '../canvas/strokeMath'
import {
  IDENTITY_VIEW,
  clampView,
  pinchView,
  toCssTransform,
  zoomAround,
  type PinchStart,
  type View,
} from '../canvas/viewport'
import type { Point, Tool } from '../canvas/types'

export interface PenCanvasApi {
  canvasRef: RefObject<HTMLCanvasElement | null>
  tool: Tool
  color: string
  brushSize: number
  /** ระดับซูมปัจจุบัน — อัปเดตตอน gesture จบหรือเลื่อน slider ไม่ได้อัปเดตทุกเฟรม */
  zoom: number
  /** จำนวนสิ่งที่ทำลงบนกระดาษแล้ว — ใช้เปิด/ปิดปุ่ม ไม่ได้อัปเดตทุกเฟรม */
  opCount: number
  /** เห็น Apple Pencil แล้วหรือยัง ใช้บอกผู้ใช้ว่าโหมดกันฝ่ามือทำงานอยู่ */
  penDetected: boolean
  /** ข้อความเตือนเมื่อเทสีไม่สำเร็จ — null คือไม่มีอะไรต้องบอก */
  notice: string | null
  dismissNotice: () => void
  setTool: (tool: Tool) => void
  setColor: (color: string) => void
  setBrushSize: (size: number) => void
  setZoom: (zoom: number) => void
  resetZoom: () => void
  undo: () => void
  clear: () => void
  exportPng: () => Promise<ExportedSprite | null>
}

const LEAK_NOTICE = 'เทตรงนี้ไม่ได้ ลองแตะข้างในรูปที่เส้นปิดสนิทนะ'

/**
 * ผูก StrokeCanvas เข้ากับ React และจัดการ PointerEvent บน iPad
 *
 * ค่าที่ event handler ต้องอ่านทุกครั้ง (เครื่องมือ สี ขนาด มุมมอง) เก็บไว้ใน ref
 * เพราะ handler ถูกผูกครั้งเดียวตอน mount ถ้าอ่านจาก state จะได้ค่าเก่าค้าง
 * ส่วน state คู่ขนานมีไว้ให้ UI แสดงว่าเลือกอะไรอยู่เท่านั้น
 *
 * โดยเฉพาะมุมมอง: ระหว่างจีบนิ้วมันเปลี่ยนทุกเฟรม ถ้าเก็บใน state จะ re-render
 * ทั้ง tree 60 ครั้งต่อวินาที จึงเขียน transform ลง style ตรง ๆ แล้วค่อย sync
 * กลับเข้า state ตอน gesture จบ
 */
export function usePenCanvas(): PenCanvasApi {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<StrokeCanvas | null>(null)

  const toolRef = useRef<Tool>('brush')
  const colorRef = useRef<string>(PALETTE[0])
  const brushSizeRef = useRef<number>(DEFAULT_BRUSH_SIZE)

  /** เห็นปากกาแล้วหรือยัง — เห็นแล้วจะเมินทุก input ที่ไม่ใช่ปากกาตลอดเซสชัน */
  const penSeenRef = useRef(false)
  /** pointerId ของเส้นที่กำลังลาก — กันนิ้วที่สองมาแทรกกลางเส้น */
  const activePointerRef = useRef<number | null>(null)
  /** เส้นที่กำลังลากมาจากปากกาหรือไม่ — ใช้ตัดสินว่าปากกาจะแย่งสิทธิ์ได้ไหม */
  const activeIsPenRef = useRef(false)
  /** แรงกดที่ผ่านการกรอง noise แล้วของเส้นที่กำลังลาก */
  const pressureRef = useRef(0)

  /** นิ้วที่แตะจออยู่ตอนนี้ — นับรวมฝ่ามือด้วย ใช้ตัดสินว่าเป็น gesture สองนิ้วไหม */
  const touchesRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<PinchStart | null>(null)
  const viewRef = useRef<View>(IDENTITY_VIEW)

  const [tool, setToolState] = useState<Tool>('brush')
  const [color, setColorState] = useState<string>(PALETTE[0])
  const [brushSize, setBrushSizeState] = useState<number>(DEFAULT_BRUSH_SIZE)
  const [zoom, setZoomState] = useState(IDENTITY_VIEW.zoom)
  const [opCount, setOpCount] = useState(0)
  const [penDetected, setPenDetected] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  /** เขียน transform ลง element ตรง ๆ ไม่ผ่าน React เพื่อให้ลื่นระหว่าง gesture */
  const applyView = useCallback((next: View): void => {
    viewRef.current = next
    const element = canvasRef.current
    if (element !== null) element.style.transform = toCssTransform(next)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return

    const engine = new StrokeCanvas(canvas)
    engineRef.current = engine
    // กรอบกระดาษไม่ถูก transform จึงใช้อ้างอิงพิกัดของ gesture ได้
    const frame = canvas.parentElement ?? canvas

    /**
     * แปลงพิกัดหน้าจอเป็นพิกัด logical แล้วหนีบไม่ให้เลยขอบกระดาษ
     *
     * ไม่ต้องหักลบซูม/เลื่อนเองเลย เพราะ getBoundingClientRect() ของ canvas
     * ที่ถูก CSS transform คืนกรอบ "หลังแปลงแล้ว" มาให้ สูตรเดิมจึงยังถูกต้อง
     * (จริงเฉพาะกับ transform ที่มีแต่ scale กับ translate ซึ่งเป็นกรณีของเรา)
     */
    const toPoint = (event: PointerEvent, pressure: number): Point => {
      const rect = canvas.getBoundingClientRect()
      const x = ((event.clientX - rect.left) / rect.width) * CANVAS_W
      const y = ((event.clientY - rect.top) / rect.height) * CANVAS_H
      return {
        x: Math.min(CANVAS_W, Math.max(0, x)),
        y: Math.min(CANVAS_H, Math.max(0, y)),
        p: pressure,
      }
    }

    const releasePointer = (pointerId: number): void => {
      if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId)
    }

    const cancelActiveStroke = (): void => {
      if (activePointerRef.current === null) return
      engine.abort()
      releasePointer(activePointerRef.current)
      activePointerRef.current = null
    }

    /** ระยะและจุดกึ่งกลางของสองนิ้วแรก ในพิกัดของกรอบกระดาษ */
    const gestureGeometry = (): { distance: number; midX: number; midY: number } | null => {
      const touches = [...touchesRef.current.values()]
      if (touches.length < 2) return null
      const rect = frame.getBoundingClientRect()
      const ax = touches[0].x - rect.left
      const ay = touches[0].y - rect.top
      const bx = touches[1].x - rect.left
      const by = touches[1].y - rect.top
      return {
        distance: Math.hypot(bx - ax, by - ay),
        midX: (ax + bx) / 2,
        midY: (ay + by) / 2,
      }
    }

    /** เริ่ม (หรือตั้งฐานใหม่) ของ gesture สองนิ้ว */
    const baselinePinch = (): void => {
      const geometry = gestureGeometry()
      if (geometry === null) {
        pinchRef.current = null
        return
      }
      pinchRef.current = { view: viewRef.current, ...geometry }
    }

    const onPointerDown = (event: PointerEvent): void => {
      const isPen = event.pointerType === 'pen'
      if (isPen && !penSeenRef.current) {
        penSeenRef.current = true
        setPenDetected(true)
      }

      // กัน Safari เอา touch นี้ไปทำอย่างอื่นเสมอ ไม่ว่าจะรับเป็นการวาดหรือไม่
      event.preventDefault()

      if (!isPen) {
        touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

        // ปากกากำลังวาดอยู่ → นิ้วไม่มีสิทธิ์ทำอะไรเลย
        // ถ้าไม่กันตรงนี้ ฝ่ามือที่วางอยู่บวกนิ้วอีกนิ้วจะกลายเป็น gesture แล้วทิ้งเส้นที่กำลังวาด
        if (activePointerRef.current !== null && activeIsPenRef.current) return

        if (touchesRef.current.size >= 2) {
          // สองนิ้วขึ้นไป = ซูม/เลื่อน ไม่ใช่การวาด — ทิ้งเส้นที่นิ้วเผลอเริ่มไว้
          cancelActiveStroke()
          baselinePinch()
          return
        }
      }

      // Palm rejection: พอรู้ว่ามีปากกา ฝ่ามือและนิ้วจะไม่ถูกนับเป็นการวาดอีก
      if (penSeenRef.current && !isPen) return

      // ปากกาแตะลงมาระหว่างจีบนิ้วอยู่ → ปากกาชนะ จบ gesture แล้ววาด
      if (isPen && pinchRef.current !== null) {
        pinchRef.current = null
        setZoomState(viewRef.current.zoom)
      }

      if (activePointerRef.current !== null) {
        // ปากกาชนะนิ้วเสมอ เคสจริงคือเด็กวางมือลงบนจอก่อนแล้วค่อยเอาปากกาแตะ
        // ตอนนั้นระบบยังไม่เคยเห็นปากกา ฝ่ามือจึงถูกรับเป็นเส้น แล้วยึดค้างไว้
        // เพราะฝ่ามือไม่เคยยกขึ้น ถ้าไม่แย่งสิทธิ์ตรงนี้ ปากกาจะวาดไม่ได้ทั้งเซสชัน
        if (!isPen || activeIsPenRef.current) return
        cancelActiveStroke()
      }

      // เทสีเป็นการแตะครั้งเดียว ไม่ใช่การลาก จึงไม่ต้องจับ pointer ไว้
      if (toolRef.current === 'fill') {
        const outcome = engine.fillAt(colorRef.current, toPoint(event, clamp01(event.pressure)))
        setNotice(outcome === 'leak' ? LEAK_NOTICE : null)
        if (outcome === 'ok') setOpCount(engine.opCount)
        return
      }

      activePointerRef.current = event.pointerId
      activeIsPenRef.current = isPen
      pressureRef.current = clamp01(event.pressure)

      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        /* pointer หลุดไปก่อนแล้ว — ไม่เป็นไร ยังวาดต่อได้ */
      }

      const isEraser = toolRef.current === 'eraser'
      engine.begin(
        {
          tool: isEraser ? 'eraser' : 'brush',
          color: colorRef.current,
          width: isEraser ? ERASER_SIZE : brushSizeRef.current,
          // ยางลบให้ขนาดคงที่จะคาดเดาง่ายกว่า ส่วนแปรงใช้แรงกดเฉพาะเมื่อเป็นปากกาจริง
          usePressure: !isEraser && isPen,
        },
        toPoint(event, pressureRef.current),
      )
    }

    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerType !== 'pen' && touchesRef.current.has(event.pointerId)) {
        touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (pinchRef.current !== null) {
          event.preventDefault()
          const geometry = gestureGeometry()
          if (geometry !== null) {
            applyView(
              pinchView(
                pinchRef.current,
                geometry.distance,
                geometry.midX,
                geometry.midY,
                canvas.clientWidth,
                canvas.clientHeight,
              ),
            )
          }
          return
        }
      }

      if (activePointerRef.current !== event.pointerId) return
      event.preventDefault()

      // iPad ProMotion อ่านปากกาที่ 120 Hz แต่ยิง event ที่ 60 Hz
      // ถ้าไม่หยิบ coalesced events มาด้วย เส้นจะเป็นเหลี่ยมเวลาลากเร็ว
      const coalesced =
        typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : []
      const source = coalesced.length > 0 ? coalesced : [event]

      engine.extend(
        source.map((sample) => {
          pressureRef.current = smoothPressure(pressureRef.current, sample.pressure)
          return toPoint(sample, pressureRef.current)
        }),
      )
    }

    const onPointerEnd = (event: PointerEvent): void => {
      if (event.pointerType !== 'pen') {
        touchesRef.current.delete(event.pointerId)
        if (pinchRef.current !== null) {
          // เหลือสองนิ้วขึ้นไปก็จีบต่อได้ แต่ต้องตั้งฐานใหม่ ไม่งั้นภาพจะกระโดด
          if (touchesRef.current.size >= 2) baselinePinch()
          else {
            pinchRef.current = null
            setZoomState(viewRef.current.zoom)
          }
          return
        }
      }

      if (activePointerRef.current !== event.pointerId) return
      event.preventDefault()
      activePointerRef.current = null
      releasePointer(event.pointerId)
      engine.end()
      setOpCount(engine.opCount)
    }

    const blockDefault = (event: Event): void => event.preventDefault()

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false })
    canvas.addEventListener('pointermove', onPointerMove, { passive: false })
    canvas.addEventListener('pointerup', onPointerEnd, { passive: false })
    canvas.addEventListener('pointercancel', onPointerEnd, { passive: false })
    canvas.addEventListener('contextmenu', blockDefault)

    // Safari บน iPad ยังยิง gesture events แม้ตั้ง touch-action: none แล้ว
    // ชื่อ event เหล่านี้ไม่มีใน HTMLElementEventMap จึงต้องผูกผ่าน EventTarget
    const target: EventTarget = canvas
    target.addEventListener('gesturestart', blockDefault, { passive: false })
    target.addEventListener('gesturechange', blockDefault, { passive: false })

    const onResize = (): void => {
      engine.resize()
      // กรอบเปลี่ยนขนาด ระยะที่เลื่อนไว้เดิมอาจหลุดขอบ ต้องหนีบใหม่
      applyView(clampView(viewRef.current, canvas.clientWidth, canvas.clientHeight))
    }
    window.addEventListener('resize', onResize)

    // cleanup ต้องถอดทุกอย่างจริง ๆ ไม่งั้นใต้ StrictMode จะได้ listener สองชุด
    // แล้วทุกเส้นจะถูกวาดซ้ำสองครั้ง
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerEnd)
      canvas.removeEventListener('pointercancel', onPointerEnd)
      canvas.removeEventListener('contextmenu', blockDefault)
      target.removeEventListener('gesturestart', blockDefault)
      target.removeEventListener('gesturechange', blockDefault)
      window.removeEventListener('resize', onResize)
      activePointerRef.current = null
      touchesRef.current.clear()
      pinchRef.current = null
      engineRef.current = null
    }
  }, [applyView])

  const setTool = useCallback((next: Tool) => {
    toolRef.current = next
    setToolState(next)
    setNotice(null)
  }, [])

  const setColor = useCallback((next: string) => {
    colorRef.current = next
    setColorState(next)
    // เลือกสีระหว่างใช้ยางลบอยู่ ให้ตีความว่าอยากกลับมาวาด
    // แต่ถ้ากำลังเทสีอยู่ แปลว่าแค่อยากเปลี่ยนสีที่จะเท ไม่ต้องสลับเครื่องมือ
    if (toolRef.current === 'eraser') {
      toolRef.current = 'brush'
      setToolState('brush')
    }
  }, [])

  const setBrushSize = useCallback((next: number) => {
    brushSizeRef.current = next
    setBrushSizeState(next)
  }, [])

  /** slider ซูมโดยตรึงจุดกึ่งกลางกรอบไว้ ต่างจากจีบนิ้วที่ตรึงจุดกึ่งกลางนิ้ว */
  const setZoom = useCallback(
    (next: number) => {
      const canvas = canvasRef.current
      if (canvas === null) return
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const view = zoomAround(viewRef.current, next, width / 2, height / 2, width, height)
      applyView(view)
      setZoomState(view.zoom)
    },
    [applyView],
  )

  const resetZoom = useCallback(() => {
    applyView(IDENTITY_VIEW)
    setZoomState(IDENTITY_VIEW.zoom)
  }, [applyView])

  const dismissNotice = useCallback(() => setNotice(null), [])

  const undo = useCallback(() => {
    const engine = engineRef.current
    if (engine === null) return
    engine.undo()
    setOpCount(engine.opCount)
    setNotice(null)
  }, [])

  const clear = useCallback(() => {
    const engine = engineRef.current
    if (engine === null) return
    engine.clear()
    setOpCount(engine.opCount)
    setNotice(null)
  }, [])

  const exportPng = useCallback(async (): Promise<ExportedSprite | null> => {
    const engine = engineRef.current
    if (engine === null) return null
    return engine.exportPng()
  }, [])

  return {
    canvasRef,
    tool,
    color,
    brushSize,
    zoom,
    opCount,
    penDetected,
    notice,
    dismissNotice,
    setTool,
    setColor,
    setBrushSize,
    setZoom,
    resetZoom,
    undo,
    clear,
    exportPng,
  }
}
