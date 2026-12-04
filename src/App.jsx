import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Activities from './pages/Activities'
import Meals from './pages/Meals'
import Goals from './pages/Goals'
import Progress from './pages/Progress'
import Devices from './pages/Devices'
import Admin from './pages/Admin'
import Profile from './pages/Profile'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Strategy from './pages/Strategy'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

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
        <Route
        path="/admin"
        element={
        <ProtectedRoute adminOnly>
        <Admin />
        </ProtectedRoute>
  }
/>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}