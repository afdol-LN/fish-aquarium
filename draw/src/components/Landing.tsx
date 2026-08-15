interface Props {
  onGuest: () => void
  onAdmin: () => void
}

/**
 * หน้าแรกที่เด็กเห็นตอนเปิดแอป
 *
 * ปุ่มวาดปลาต้องใหญ่และอยู่กลางจอ ส่วนปุ่มผู้ดูแลตัวเล็กอยู่ล่าง ๆ
 * เพราะเด็กจะกดปุ่มที่ใหญ่ที่สุดโดยไม่อ่าน ถ้าสองปุ่มเท่ากันจะมีเด็กหลงเข้าหน้าล็อกอินทั้งวัน
 */
export function Landing({ onGuest, onAdmin }: Props) {
  return (
    <div className="landing">
      <h1 className="landing-title">วาดปลาของหนู</h1>
      <p className="landing-sub">วาดเสร็จแล้วปลาจะไปว่ายอยู่บนจอใหญ่</p>

      <button type="button" className="landing-go" onClick={onGuest}>
        เริ่มวาดเลย
      </button>

      <button type="button" className="landing-admin" onClick={onAdmin}>
        สำหรับผู้ดูแลงาน
      </button>
    </div>
  )
}
