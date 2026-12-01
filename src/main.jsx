import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import './styles.css'
import { ToastProvider } from './ui/ui.jsx'
import { SessionProvider, useSession } from './session.jsx'
import Landing from './pages/public/Landing.jsx'

const Auth = lazy(() => import('./pages/public/Auth.jsx'))
const Track = lazy(() => import('./pages/public/Track.jsx'))
const Shell = lazy(() => import('./pages/app/Shell.jsx'))

function RequireAuth({ children }) {
  const s = useSession()
  const loc = useLocation()
  if (s.loading) return <Splash />
  if (!s.user) return <Navigate to="/entrar" state={{ from: loc.pathname }} replace />
  if (!s.org) return <Navigate to="/criar-conta?etapa=empresa" replace />
  return children
}

function Splash() {
  return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}><img src="/icon.svg" width="44" height="44" alt="Noyma" style={{ animation: 'shimmer 1s infinite' }} /></div>
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastProvider>
          <SessionProvider>
            <Suspense fallback={<Splash />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/entrar" element={<Auth mode="login" />} />
                <Route path="/criar-conta" element={<Auth mode="signup" />} />
                <Route path="/r/:token" element={<Track />} />
                <Route path="/app/*" element={<RequireAuth><Shell /></RequireAuth>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </SessionProvider>
        </ToastProvider>
      </BrowserRouter>
    </MotionConfig>
  </React.StrictMode>
)
