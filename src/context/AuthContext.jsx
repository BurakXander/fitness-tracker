import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profileResult, setProfileResult] = useState(null)
  const [authError, setAuthError] = useState('')
  const [profileAttempt, setProfileAttempt] = useState(0)

  // Oturumu dinle
  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setAuthError('Oturum yüklenemedi: ' + error.message)
        setAuthLoading(false)
        return
      }
      setSession(data.session)
      setAuthLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setProfileResult(null)
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  // Giriş yapılınca profili (rol dahil) çek
  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) return
    let active = true
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (!active) return
        setProfile(data)
        setProfileResult({ userId, error: error ? 'Profil yüklenemedi: ' + error.message : '' })
      })
    return () => { active = false }
  }, [userId, profileAttempt])

  const loading = authLoading || Boolean(userId && profileResult?.userId !== userId)

  const signUp = (email, password, fullName) =>
    supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })

  const signIn = (email, password) =>
    supabase.auth.signInWithPassword({ email, password })

  const signOut = () => supabase.auth.signOut()

  const refreshProfile = async () => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (error) {
      setProfileResult({ userId, error: 'Profil yenilenemedi: ' + error.message })
      return
    }
    setProfile(data)
    setProfileResult({ userId, error: '' })
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    isAdmin: profile?.role === 'admin',
    isCoach: profile?.role === 'coach',
    loading,
    authError: authError || profileResult?.error,
    retryProfile: () => setProfileAttempt((attempt) => attempt + 1),
    signUp,
    signIn,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// The provider and its hook share the same context.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)