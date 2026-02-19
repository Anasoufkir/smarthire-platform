'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Users,
  Briefcase,
  FileText,
  Target,
  Settings,
  CreditCard,
  BarChart3,
  Building2,
} from 'lucide-react'
import apiClient from '@/lib/api-client'

interface CompanyInfo {
  id: string
  name: string
  logo_url?: string
}

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Candidates', href: '/candidates', icon: Users },
  { name: 'Jobs', href: '/jobs', icon: Briefcase },
  { name: 'CVs', href: '/cvs', icon: FileText },
  { name: 'Matches', href: '/matches', icon: Target },
  { name: 'Analytics', href: '/analytics', icon: BarChart3 },
  { name: 'Team', href: '/admin', icon: Building2 },
  { name: 'Billing', href: '/billing', icon: CreditCard },
  { name: 'Settings', href: '/settings', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()

  const { data: company } = useQuery<CompanyInfo>({
    queryKey: ['company-info'],
    queryFn: async () => {
      const r = await apiClient.get<CompanyInfo>('/company/me')
      return r.data
    },
    staleTime: 5 * 60_000,
    retry: 1,
  })

  return (
    <div className="hidden w-64 overflow-y-auto border-r bg-white lg:block">
      <div className="flex h-full flex-col">
        {/* Company logo + name */}
        <div className="flex h-16 items-center border-b px-4">
          <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground">
              {company?.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={company.logo_url}
                  alt={company.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Target className="h-5 w-5" />
              )}
            </div>
            <span className="truncate text-base font-bold leading-tight">
              {company?.name ?? 'SmartHire'}
            </span>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navigation.map((item) => {
            const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'flex items-center space-x-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                )}
              >
                <item.icon className="h-5 w-5" />
                <span>{item.name}</span>
              </Link>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="border-t p-4">
          <div className="text-xs text-gray-400">SmartHire Platform v1.0</div>
        </div>
      </div>
    </div>
  )
}
