import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'

// lazy: her sayfanın kodu ancak o sayfa açılınca indirilir, ilk açılış hızlanır
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Activities = lazy(() => import('./pages/Activities'))
const Meals = lazy(() => import('./pages/Meals'))
const Goals = lazy(() => import('./pages/Goals'))
const Progress = lazy(() => import('./pages/Progress'))
const Devices = lazy(() => import('./pages/Devices'))
const Admin = lazy(() => import('./pages/Admin'))
const Coach = lazy(() => import('./pages/Coach'))
const Profile = lazy(() => import('./pages/Profile'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Strategy = lazy(() => import('./pages/Strategy'))

export default function App() {
  return (
    <Suspense fallback={<div className="center-screen">Sayfa yükleniyor...</div>}>
    <Routes>
      {/* Oturum gerektirmeyen sayfalar */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Oturum gerektiren sayfalar. Hepsi Layout'un (menü) içinde açılır */}
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/activities" element={<Activities />} />
        <Route path="/meals" element={<Meals />} />
        <Route path="/strategy" element={<Strategy />} />
        <Route path="/goals" element={<Goals />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/devices" element={<Devices />} />
        {/* Role göre açılan sayfalar */}
        <Route
          path="/coach"
          element={
            <ProtectedRoute roles={['coach']}>
              <Coach />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['admin']}>
              <Admin />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Bilinmeyen adresler ana sayfaya gider */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </Suspense>
  )
}
