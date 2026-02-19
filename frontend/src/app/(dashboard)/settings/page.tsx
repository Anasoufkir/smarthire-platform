'use client'

import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2, Settings, User, Lock, Building2 } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { authService } from '@/services/auth.service'
import { User as UserType } from '@/types'

type Tab = 'profile' | 'security'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('profile')

  // --- Profile state ---
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')

  // --- Password state ---
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')

  const { data: user, isLoading } = useQuery<UserType>({
    queryKey: ['me'],
    queryFn: () => authService.getMe(),
  })

  // keep form fields in sync when user data loads
  useEffect(() => {
    if (!user) return
    setFirstName((prev) => prev || user.first_name)
    setLastName((prev) => prev || user.last_name)
  }, [user])

  const updateMutation = useMutation({
    mutationFn: () => authService.updateProfile({ first_name: firstName, last_name: lastName }),
    onSuccess: () => {
      toast.success('Profile updated')
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.detail || 'Failed to update profile')
    },
  })

  const passwordMutation = useMutation({
    mutationFn: () => authService.changePassword(currentPw, newPw),
    onSuccess: () => {
      toast.success('Password changed successfully')
      setCurrentPw('')
      setNewPw('')
      setConfirmPw('')
    },
    onError: (e: any) => {
      const detail = e?.response?.data?.detail
      let msg = 'Failed to change password'
      if (typeof detail === 'string') msg = detail
      else if (Array.isArray(detail)) msg = detail.map((x: any) => x?.msg || JSON.stringify(x)).join(' | ')
      toast.error(msg)
    },
  })

  const handlePasswordSubmit = () => {
    if (newPw !== confirmPw) {
      toast.error('New passwords do not match')
      return
    }
    passwordMutation.mutate()
  }

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading settings...</div>
  }

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'profile', label: 'Profile', icon: User },
    { key: 'security', label: 'Security', icon: Lock },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 via-gray-800 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <Settings className="h-8 w-8 text-gray-300" />
          <div>
            <h1 className="text-3xl font-bold">Settings</h1>
            <p className="text-sm text-gray-300">Manage your account and preferences</p>
          </div>
        </div>
      </div>

      {/* Account info card */}
      <Card>
        <CardContent className="flex items-center gap-4 pt-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
            {user?.first_name?.[0]?.toUpperCase()}{user?.last_name?.[0]?.toUpperCase()}
          </div>
          <div>
            <p className="text-lg font-semibold">{user?.first_name} {user?.last_name}</p>
            <p className="text-sm text-gray-500">{user?.email}</p>
            <Badge variant={user?.role === 'admin' ? 'default' : 'secondary'} className="mt-1 capitalize">
              {user?.role}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border bg-gray-50 p-1 w-fit">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === key ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Profile Tab */}
      {tab === 'profile' && (
        <Card>
          <CardHeader>
            <CardTitle>Profile Information</CardTitle>
            <CardDescription>Update your name and display information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="firstName">First name</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lastName">Last name</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Email</Label>
              <Input value={user?.email || ''} disabled className="bg-gray-50 text-gray-500" />
              <p className="text-xs text-gray-400">Email cannot be changed</p>
            </div>

            <div className="space-y-1">
              <Label>Role</Label>
              <Input value={user?.role || ''} disabled className="bg-gray-50 text-gray-500 capitalize" />
            </div>

            <Button
              onClick={() => updateMutation.mutate()}
              disabled={updateMutation.isPending || (!firstName && !lastName)}
            >
              {updateMutation.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</>
              ) : (
                'Save Changes'
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Security Tab */}
      {tab === 'security' && (
        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Password must be at least 8 characters with uppercase, lowercase, and a number
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="currentPw">Current password</Label>
              <Input
                id="currentPw"
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Enter current password"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="newPw">New password</Label>
              <Input
                id="newPw"
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Enter new password"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirmPw">Confirm new password</Label>
              <Input
                id="confirmPw"
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Confirm new password"
              />
              {confirmPw && newPw !== confirmPw && (
                <p className="text-xs text-red-500">Passwords do not match</p>
              )}
            </div>

            <Button
              onClick={handlePasswordSubmit}
              disabled={passwordMutation.isPending || !currentPw || !newPw || !confirmPw || newPw !== confirmPw}
            >
              {passwordMutation.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Changing...</>
              ) : (
                'Change Password'
              )}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
