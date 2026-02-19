'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Building2, Users, Shield, UserCheck, UserX, ChevronDown, Upload, Loader2 } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/contexts/auth-context'
import apiClient from '@/lib/api-client'

interface TeamMember {
  id: string
  email: string
  first_name: string
  last_name: string
  role: 'admin' | 'recruiter' | 'viewer'
  is_active: boolean
  last_login_at?: string
  created_at: string
}

interface CompanyInfo {
  id: string
  name: string
  slug: string
  website?: string
  industry?: string
  logo_url?: string
  member_count: number
  created_at: string
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  recruiter: 'Recruteur',
  viewer: 'Lecteur',
}

const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-purple-100 text-purple-700',
  recruiter: 'bg-blue-100 text-blue-700',
  viewer: 'bg-gray-100 text-gray-600',
}

export default function AdminPage() {
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)

  const { data: company, isLoading: companyLoading } = useQuery<CompanyInfo>({
    queryKey: ['company-info'],
    queryFn: async () => {
      const r = await apiClient.get<CompanyInfo>('/company/me')
      return r.data
    },
  })

  const { data: members, isLoading: membersLoading } = useQuery<TeamMember[]>({
    queryKey: ['company-users'],
    queryFn: async () => {
      const r = await apiClient.get<TeamMember[]>('/company/me/users')
      return r.data
    },
    enabled: currentUser?.role === 'admin',
  })

  const logoMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      const r = await apiClient.post<{ logo_url: string }>('/company/me/logo', form)
      return r.data
    },
    onSuccess: () => {
      toast.success('Logo mis à jour')
      setLogoFile(null)
      setLogoPreview(null)
      queryClient.invalidateQueries({ queryKey: ['company-info'] })
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.detail || 'Erreur lors du téléchargement')
    },
  })

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      apiClient.patch(`/company/me/users/${userId}/role`, { role }),
    onSuccess: () => {
      toast.success('Rôle mis à jour')
      queryClient.invalidateQueries({ queryKey: ['company-users'] })
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.detail || 'Erreur')
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ userId, is_active }: { userId: string; is_active: boolean }) =>
      apiClient.patch(`/company/me/users/${userId}/status`, { is_active }),
    onSuccess: () => {
      toast.success('Statut mis à jour')
      queryClient.invalidateQueries({ queryKey: ['company-users'] })
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.detail || 'Erreur')
    },
  })

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  if (companyLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Chargement...</div>
  }

  const isAdmin = currentUser?.role === 'admin'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 via-blue-900 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <Building2 className="h-8 w-8 text-blue-300" />
          <div>
            <h1 className="text-3xl font-bold">Entreprise & Équipe</h1>
            <p className="text-sm text-blue-200">Gérez votre organisation et vos collaborateurs</p>
          </div>
        </div>
      </div>

      {/* Company info card */}
      <Card>
        <CardHeader>
          <CardTitle>Informations de l'entreprise</CardTitle>
          <CardDescription>Identité visuelle et détails de votre organisation</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-start gap-6">
            {/* Logo */}
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-gray-200 bg-gray-50">
                {logoPreview || company?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreview ?? company?.logo_url}
                    alt="Logo"
                    className="h-full w-full object-cover rounded-xl"
                  />
                ) : (
                  <Building2 className="h-8 w-8 text-gray-300" />
                )}
              </div>
              {isAdmin && (
                <div className="flex flex-col items-center gap-2">
                  <label htmlFor="logoInput" className="cursor-pointer">
                    <span className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                      <Upload className="h-3 w-3" />
                      Changer le logo
                    </span>
                    <input
                      id="logoInput"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={handleLogoChange}
                    />
                  </label>
                  {logoFile && (
                    <Button
                      size="sm"
                      onClick={() => logoMutation.mutate(logoFile)}
                      disabled={logoMutation.isPending}
                    >
                      {logoMutation.isPending ? (
                        <><Loader2 className="mr-1 h-3 w-3 animate-spin" /> Envoi...</>
                      ) : 'Enregistrer'}
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Company details */}
            <div className="flex-1 space-y-2">
              <h2 className="text-2xl font-bold">{company?.name}</h2>
              {company?.industry && <p className="text-sm text-gray-500">{company.industry}</p>}
              {company?.website && (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline">
                  {company.website}
                </a>
              )}
              <div className="flex items-center gap-4 pt-2 text-sm text-gray-500">
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  {company?.member_count} membre{(company?.member_count ?? 0) > 1 ? 's' : ''}
                </span>
                <span>
                  Membre depuis {company?.created_at ? new Date(company.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '—'}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team members */}
      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Membres de l'équipe
            </CardTitle>
            <CardDescription>Gérez les accès et rôles de vos collaborateurs</CardDescription>
          </CardHeader>
          <CardContent>
            {membersLoading ? (
              <div className="py-8 text-center text-gray-400">Chargement...</div>
            ) : (
              <div className="space-y-3">
                {(members ?? []).map((member) => (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between rounded-lg border p-4 ${!member.is_active ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-bold">
                        {member.first_name[0]}{member.last_name[0]}
                      </div>
                      <div>
                        <p className="font-semibold">
                          {member.first_name} {member.last_name}
                          {member.id === currentUser?.id && (
                            <span className="ml-2 text-xs text-gray-400">(vous)</span>
                          )}
                        </p>
                        <p className="text-sm text-gray-500">{member.email}</p>
                        {member.last_login_at && (
                          <p className="text-xs text-gray-400">
                            Dernière connexion : {new Date(member.last_login_at).toLocaleDateString('fr-FR')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Role badge + change */}
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${ROLE_COLORS[member.role]}`}>
                        {ROLE_LABELS[member.role]}
                      </span>

                      {member.id !== currentUser?.id && (
                        <div className="flex items-center gap-2">
                          {/* Role selector */}
                          <select
                            value={member.role}
                            onChange={(e) => roleMutation.mutate({ userId: member.id, role: e.target.value })}
                            className="rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary"
                          >
                            <option value="admin">Admin</option>
                            <option value="recruiter">Recruteur</option>
                            <option value="viewer">Lecteur</option>
                          </select>

                          {/* Activate / Deactivate */}
                          <Button
                            size="sm"
                            variant="outline"
                            className={`h-7 gap-1 text-xs ${member.is_active ? 'text-red-600 border-red-200 hover:bg-red-50' : 'text-green-600 border-green-200 hover:bg-green-50'}`}
                            onClick={() => statusMutation.mutate({ userId: member.id, is_active: !member.is_active })}
                          >
                            {member.is_active ? (
                              <><UserX className="h-3 w-3" /> Désactiver</>
                            ) : (
                              <><UserCheck className="h-3 w-3" /> Activer</>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 py-8 text-gray-500">
            <Shield className="h-5 w-5" />
            <p className="text-sm">La gestion des membres est réservée aux administrateurs.</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
