'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { User } from '@/types'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (accessToken: string, refreshToken: string, user: User) => void
  logout: () => void
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const bypassAuth = process.env.NEXT_PUBLIC_BYPASS_AUTH === 'true'

  useEffect(() => {
    // Check if user is logged in on mount
    const storedUser = localStorage.getItem('user')
    const accessToken = localStorage.getItem('access_token')

    if (storedUser && accessToken) {
      setUser(JSON.parse(storedUser))
      setIsLoading(false)
      return
    }

    // Dev shortcut: allow dashboard navigation without real backend auth routes
    if (bypassAuth) {
      const mockUser: User = {
        id: 'dev-user',
        email: 'dev@smarthire.local',
        first_name: 'Dev',
        last_name: 'User',
        role: 'admin',
        company_id: 'dev-company',
        is_active: true,
        created_at: new Date().toISOString(),
      }
      localStorage.setItem('access_token', 'dev-access-token')
      localStorage.setItem('refresh_token', 'dev-refresh-token')
      localStorage.setItem('user', JSON.stringify(mockUser))
      setUser(mockUser)
    }

    setIsLoading(false)
  }, [bypassAuth])

  const login = (accessToken: string, refreshToken: string, user: User) => {
    localStorage.setItem('access_token', accessToken)
    localStorage.setItem('refresh_token', refreshToken)
    localStorage.setItem('user', JSON.stringify(user))
    setUser(user)
  }

  const logout = () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('user')
    setUser(null)
    router.push('/login')
  }

  const updateUser = (updatedUser: User) => {
    localStorage.setItem('user', JSON.stringify(updatedUser))
    setUser(updatedUser)
  }

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    updateUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
