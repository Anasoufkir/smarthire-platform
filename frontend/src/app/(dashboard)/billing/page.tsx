'use client'

import { useQuery } from '@tanstack/react-query'
import { CreditCard, CheckCircle2, Zap, Building2, Crown } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import apiClient from '@/lib/api-client'

interface SubscriptionData {
  plan: string
  status: string
  cancel_at_period_end: boolean
  current_period_start?: string
  current_period_end?: string
  trial_end?: string
  quotas: {
    max_cv_uploads_per_month: number
    max_active_jobs: number
    max_team_members: number
  }
  usage: {
    cv_uploads_this_month: number
    active_jobs_count: number
    team_members_count: number
  }
}

const PLANS = [
  {
    name: 'Starter',
    key: 'starter',
    price: 'Free',
    icon: Zap,
    color: 'from-sky-500 to-cyan-500',
    features: ['50 CV uploads/month', '10 active jobs', '3 team members', 'Extraction intelligente de CV', 'Analytics de base'],
  },
  {
    name: 'Professional',
    key: 'professional',
    price: '$49/mo',
    icon: Building2,
    color: 'from-violet-500 to-indigo-500',
    features: ['500 CV uploads/month', '50 active jobs', '15 team members', 'Extraction avancée prioritaire', 'Analytics avancées', 'Notifications email'],
  },
  {
    name: 'Enterprise',
    key: 'enterprise',
    price: 'Custom',
    icon: Crown,
    color: 'from-amber-500 to-orange-500',
    features: ['Unlimited CV uploads', 'Unlimited jobs', 'Unlimited team members', 'Dedicated support', 'Custom integrations', 'SLA guarantee'],
  },
]

function UsageBar({ used, max, label }: { used: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0
  const color = pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">{label}</span>
        <span className="font-medium">{used} / {max}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-gray-400">{pct}% used</p>
    </div>
  )
}

function statusColor(status: string) {
  switch (status) {
    case 'active': return 'bg-emerald-100 text-emerald-700'
    case 'trialing': return 'bg-sky-100 text-sky-700'
    case 'past_due': return 'bg-red-100 text-red-700'
    case 'canceled': return 'bg-gray-100 text-gray-600'
    default: return 'bg-gray-100 text-gray-600'
  }
}

export default function BillingPage() {
  const { data: sub, isLoading } = useQuery<SubscriptionData>({
    queryKey: ['subscription'],
    queryFn: async () => {
      const r = await apiClient.get<SubscriptionData>('/billing/subscription')
      return r.data
    },
    retry: 1,
  })

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading billing...</div>
  }

  const currentPlan = sub?.plan ?? 'starter'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-800 via-orange-800 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <CreditCard className="h-8 w-8 text-amber-300" />
          <div>
            <h1 className="text-3xl font-bold">Billing & Plans</h1>
            <p className="text-sm text-amber-100">Manage your subscription and usage</p>
          </div>
        </div>
      </div>

      {/* Current plan status */}
      {sub && (
        <Card>
          <CardHeader>
            <CardTitle>Current Subscription</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-2xl font-bold capitalize">{sub.plan} Plan</p>
                {sub.trial_end && (
                  <p className="text-sm text-gray-500">
                    Trial ends: {new Date(sub.trial_end).toLocaleDateString()}
                  </p>
                )}
                {sub.current_period_end && !sub.trial_end && (
                  <p className="text-sm text-gray-500">
                    Renews: {new Date(sub.current_period_end).toLocaleDateString()}
                  </p>
                )}
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-medium capitalize ${statusColor(sub.status)}`}>
                {sub.status}
              </span>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold text-gray-700">Usage this month</h3>
              <UsageBar used={sub.usage.cv_uploads_this_month} max={sub.quotas.max_cv_uploads_per_month} label="CV Uploads" />
              <UsageBar used={sub.usage.active_jobs_count} max={sub.quotas.max_active_jobs} label="Active Jobs" />
              <UsageBar used={sub.usage.team_members_count} max={sub.quotas.max_team_members} label="Team Members" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Plan cards */}
      <div>
        <h2 className="mb-4 text-xl font-bold">Available Plans</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const Icon = plan.icon
            const isCurrent = currentPlan === plan.key
            return (
              <Card key={plan.key} className={`relative overflow-hidden ${isCurrent ? 'ring-2 ring-primary' : ''}`}>
                {isCurrent && (
                  <div className="absolute right-3 top-3">
                    <Badge>Current Plan</Badge>
                  </div>
                )}
                <div className={`h-1.5 bg-gradient-to-r ${plan.color}`} />
                <CardHeader>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br ${plan.color} text-white`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  <CardDescription className="text-2xl font-bold text-gray-900">{plan.price}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-gray-600">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {isCurrent ? (
                    <Button variant="outline" className="w-full" disabled>
                      Current Plan
                    </Button>
                  ) : plan.key === 'enterprise' ? (
                    <Button variant="outline" className="w-full" onClick={() => window.open('mailto:sales@smarthire.ai')}>
                      Contact Sales
                    </Button>
                  ) : (
                    <Button className="w-full" onClick={() => alert('Stripe integration coming soon!')}>
                      Upgrade to {plan.name}
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Info note */}
      <Card className="border-dashed">
        <CardContent className="pt-6">
          <p className="text-sm text-gray-500">
            Payments are processed securely via Stripe. Upgrade or downgrade at any time —
            changes take effect at the next billing cycle. For enterprise pricing or custom contracts,
            contact our sales team.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
