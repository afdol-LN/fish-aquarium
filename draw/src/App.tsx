import { useState } from 'react'
import { AdminView } from './components/AdminView'
import { DrawView } from './components/DrawView'
import { Landing } from './components/Landing'

type Screen = 'landing' | 'draw' | 'admin'

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing')

  if (screen === 'draw') return <DrawView />
  if (screen === 'admin') return <AdminView onExit={() => setScreen('landing')} />

  return <Landing onGuest={() => setScreen('draw')} onAdmin={() => setScreen('admin')} />
}
