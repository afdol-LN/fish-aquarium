import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  checkIsAdmin,
  hasSession,
  listCreatures,
  setNickname,
  setStatus,
  signIn,
  signOut,
  spriteUrl,
  type AdminCreature,
} from '../lib/admin'
import { NICKNAME_MAX } from '../lib/nickname'

interface Props {
  onExit: () => void
}

/**
 * หน้าจัดการปลาในตู้ — เปลี่ยนชื่อและซ่อนปลาที่ไม่เหมาะสม
 *
 * เห็นปลาที่ซ่อนไปแล้วด้วย ซึ่ง anon มองไม่เห็น เพราะถ้ากดซ่อนผิดตัวแล้วมันหายไปเลย
 * จะเอากลับไม่ได้ และปลาของเด็กคนนั้นก็หายไปทั้งงาน
 */
export function AdminView({ onExit }: Props) {
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [fish, setFish] = useState<AdminCreature[]>([])

  const load = useCallback(async (): Promise<void> => {
    const result = await listCreatures()
    if (result.ok) setFish(result.value)
    else setError(result.message)
  }, [])

  // session เก็บไว้แค่ในหน่วยความจำของแท็บ (persistSession: false) รีโหลดแล้วต้อง
  // ล็อกอินใหม่เสมอ ตั้งใจให้เป็นแบบนั้นเพราะ iPad เครื่องเดียวถูกส่งต่อให้เด็กคนถัดไปทั้งวัน
  //
  // จึงเช็คในเครื่องก่อนว่ามี session ไหม แล้วค่อยยิงถามเซิร์ฟเวอร์ ไม่ใช่ถามทุกครั้ง
  // ที่เปิดหน้า ไม่งั้นคนจัดงานต้องรอเน็ตเพื่อให้ได้ฟอร์มล็อกอินที่ยังไงก็ต้องขึ้นอยู่ดี
  useEffect(() => {
    void (async () => {
      if (await hasSession()) {
        const admin = await checkIsAdmin()
        if (admin.ok && admin.value) {
          setSignedIn(true)
          await load()
        }
      }
      setReady(true)
    })()
  }, [load])

  async function submitLogin(event: FormEvent): Promise<void> {
    event.preventDefault()
    setBusy(true)
    setError(null)

    const attempt = await signIn(username, password)
    if (!attempt.ok) {
      setError(attempt.message)
      setBusy(false)
      return
    }

    const admin = await checkIsAdmin()
    if (!admin.ok) {
      setError(admin.message)
      setBusy(false)
      return
    }
    if (!admin.value) {
      // ล็อกอินผ่านแต่ไม่มีชื่อในตาราง admins — ต้องบอกให้ชัด ไม่ใช่ปล่อยให้เห็นหน้าว่าง
      await signOut()
      setError('บัญชีนี้ล็อกอินได้ แต่ยังไม่ได้รับสิทธิ์ผู้ดูแล — เพิ่ม user_id ลงตาราง admins ก่อน')
      setBusy(false)
      return
    }

    setSignedIn(true)
    setPassword('')
    await load()
    setBusy(false)
  }

  async function toggleHidden(item: AdminCreature): Promise<void> {
    const next = item.status === 'hidden' ? 'active' : 'hidden'
    // เปลี่ยนบนจอก่อนเลยเพื่อให้กดแล้วรู้สึกทันที ถ้าพลาดค่อยโหลดของจริงกลับมาทับ
    setFish((all) => all.map((f) => (f.id === item.id ? { ...f, status: next } : f)))

    const result = await setStatus(item.id, next)
    if (!result.ok) {
      setError(result.message)
      await load()
    }
  }

  async function rename(item: AdminCreature): Promise<void> {
    const typed = window.prompt('ชื่อใหม่ของปลาตัวนี้', item.nickname ?? '')
    if (typed === null) return

    const value = typed.trim().slice(0, NICKNAME_MAX)
    const next = value === '' ? null : value
    setFish((all) => all.map((f) => (f.id === item.id ? { ...f, nickname: next } : f)))

    const result = await setNickname(item.id, next)
    if (!result.ok) {
      setError(result.message)
      await load()
    }
  }

  async function leave(): Promise<void> {
    await signOut()
    onExit()
  }

  if (!ready) return <div className="admin"><p>กำลังเปิดหน้าจัดการ...</p></div>

  if (!signedIn) {
    return (
      <div className="admin">
        <form className="admin-login" onSubmit={(event) => void submitLogin(event)}>
          <h1 className="sheet-title">ผู้ดูแลงาน</h1>
          <label>
            <span className="dims">ชื่อผู้ใช้</span>
            <input
              type="text"
              value={username}
              placeholder="admin"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </label>
          <label>
            <span className="dims">รหัสผ่าน</span>
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          {error !== null && <p className="name-error">{error}</p>}

          <div className="sheet-actions">
            <button type="button" className="chip" onClick={onExit}>
              กลับ
            </button>
            <button type="submit" className="release" disabled={busy}>
              {busy ? 'กำลังเข้า...' : 'เข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  const hidden = fish.filter((f) => f.status === 'hidden').length

  return (
    <div className="admin">
      <header className="admin-bar">
        <h1 className="title">ปลาในตู้ · {fish.length} ตัว</h1>
        <span className="dims">{hidden > 0 ? `ซ่อนอยู่ ${hidden} ตัว` : 'ไม่มีตัวไหนถูกซ่อน'}</span>
        <div className="sheet-actions">
          <button type="button" className="chip chip-sm" onClick={() => void load()}>
            โหลดใหม่
          </button>
          <button type="button" className="chip chip-sm" onClick={() => void leave()}>
            ออก
          </button>
        </div>
      </header>

      {error !== null && <p className="name-error">{error}</p>}

      <ul className="fish-list">
        {fish.map((item) => (
          <li key={item.id} className={item.status === 'hidden' ? 'fish-row is-hidden' : 'fish-row'}>
            <img src={spriteUrl(item.sprite_path)} alt={item.nickname ?? 'ปลาไม่มีชื่อ'} loading="lazy" />
            <div className="fish-meta">
              <strong>{item.nickname ?? 'ยังไม่มีชื่อ'}</strong>
              <span className="dims">
                {new Date(item.created_at).toLocaleString('th-TH')}
                {item.status === 'hidden' ? ' · ซ่อนอยู่' : ''}
              </span>
            </div>
            <div className="sheet-actions">
              <button type="button" className="chip chip-sm" onClick={() => void rename(item)}>
                เปลี่ยนชื่อ
              </button>
              <button type="button" className="chip chip-sm" onClick={() => void toggleHidden(item)}>
                {item.status === 'hidden' ? 'เอากลับขึ้นจอ' : 'ซ่อน'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {fish.length === 0 && <p className="dims">ยังไม่มีปลาในตู้</p>}
    </div>
  )
}
