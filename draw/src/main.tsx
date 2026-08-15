import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

const container = document.getElementById('root')
if (container === null) throw new Error('ไม่พบ #root ใน index.html')

// StrictMode เปิดไว้ตลอด — มันคือสิ่งที่ทำให้ cleanup ที่ไม่ครบโผล่ตั้งแต่ตอน dev
// ห้ามปิดเพื่อเลี่ยงอาการ เพราะ production ก็จะเจอตอน remount อยู่ดี
createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
