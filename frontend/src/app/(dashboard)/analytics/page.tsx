'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3, CheckCircle2, XCircle, TrendingUp, Brain } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { candidateService, cvService } from '@/services/cv.service'
import { jobService } from '@/services/job.service'
import { Candidate, CV, Job } from '@/types'

const PIE_COLORS = ['#10b981', '#ef4444', '#f59e0b', '#6366f1']
const BAR_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#6366f1', '#ec4899', '#14b8a6', '#8b5cf6']

export default function AnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics-data'],
    queryFn: async () => {
      const fetchAll = async <T,>(fn: (p: number) => Promise<{ items: T[]; pages: number }>): Promise<T[]> => {
        const first = await fn(1)
        const all = [...first.items]
        for (let p = 2; p <= first.pages; p++) {
          const next = await fn(p)
          all.push(...next.items)
        }
        return all
      }

      const [jobs, cvs, candidates] = await Promise.all([
        fetchAll<Job>((p) => jobService.list({ page: p, per_page: 100 })),
        fetchAll<CV>((p) => cvService.list({ page: p, per_page: 100 })),
        fetchAll<Candidate>((p) => candidateService.list({ page: p, per_page: 100 })),
      ])

      return { jobs, cvs, candidates }
    },
    staleTime: 60_000,
  })

  const stats = useMemo(() => {
    const jobs = data?.jobs ?? []
    const cvs = data?.cvs ?? []
    const candidates = data?.candidates ?? []

    // --- CV Parsing Quality ---
    const parsed = cvs.filter((c) => c.status === 'parsed').length
    const failed = cvs.filter((c) => c.status === 'failed').length
    const total = cvs.length
    const parseRate = total ? Math.round((parsed / total) * 100) : 0

    const parsedByEngine: Record<string, number> = {}
    cvs.forEach((cv) => {
      const raw = (cv.parsed_data?.parsed_by as string) || 'regex'
      const label = raw === 'regex' ? 'Standard' : 'Avancée'
      parsedByEngine[label] = (parsedByEngine[label] || 0) + 1
    })
    const engineData = Object.entries(parsedByEngine).map(([name, value]) => ({ name, value }))

    // --- Education levels ---
    const eduMap: Record<string, number> = {}
    candidates.forEach((c) => {
      const level = c.education_level || 'unknown'
      eduMap[level] = (eduMap[level] || 0) + 1
    })
    const eduData = Object.entries(eduMap)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }))

    // --- Skills by category ---
    const catMap: Record<string, number> = {}
    candidates.forEach((c) => {
      c.skills?.forEach((s) => {
        const cat = s.skill.category || 'Other'
        catMap[cat] = (catMap[cat] || 0) + 1
      })
    })
    const catData = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }))

    // --- Job employment type ---
    const typeMap: Record<string, number> = {}
    jobs.forEach((j) => {
      const t = j.employment_type || 'unknown'
      typeMap[t] = (typeMap[t] || 0) + 1
    })
    const typeData = Object.entries(typeMap).map(([name, value]) => ({ name, value }))

    // --- Seniority ---
    const senMap: Record<string, number> = {}
    jobs.forEach((j) => {
      const s = j.seniority_level || 'unknown'
      senMap[s] = (senMap[s] || 0) + 1
    })
    const senData = Object.entries(senMap)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }))

    // --- Salary ranges ---
    const salaryBuckets = { '<30k': 0, '30-50k': 0, '50-80k': 0, '80-120k': 0, '120k+': 0 }
    jobs.forEach((j) => {
      const mid = j.salary_min != null && j.salary_max != null
        ? (j.salary_min + j.salary_max) / 2
        : j.salary_min ?? j.salary_max ?? null
      if (mid === null) return
      if (mid < 30000) salaryBuckets['<30k'] += 1
      else if (mid < 50000) salaryBuckets['30-50k'] += 1
      else if (mid < 80000) salaryBuckets['50-80k'] += 1
      else if (mid < 120000) salaryBuckets['80-120k'] += 1
      else salaryBuckets['120k+'] += 1
    })
    const salaryData = Object.entries(salaryBuckets)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }))

    // --- Top 10 skills ---
    const skillMap = new Map<string, number>()
    candidates.forEach((c) => {
      c.skills?.forEach((s) => {
        const name = s.skill.name
        skillMap.set(name, (skillMap.get(name) || 0) + 1)
      })
    })
    const topSkills = [...skillMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]) => ({ name, value }))

    // --- Parsing rate radial ---
    const radialData = [{ name: 'Parse Rate', value: parseRate, fill: parseRate >= 80 ? '#10b981' : parseRate >= 50 ? '#f59e0b' : '#ef4444' }]

    return {
      total,
      parsed,
      failed,
      parseRate,
      engineData,
      eduData,
      catData,
      typeData,
      senData,
      salaryData,
      topSkills,
      radialData,
      totalCandidates: candidates.length,
      totalJobs: jobs.length,
      avgSkills: candidates.length ? (candidates.reduce((acc, c) => acc + (c.skills?.length || 0), 0) / candidates.length).toFixed(1) : '0',
    }
  }, [data])

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading analytics...</div>
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-violet-900 via-indigo-900 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-8 w-8 text-violet-300" />
          <div>
            <h1 className="text-3xl font-bold">Analytics</h1>
            <p className="text-sm text-violet-200">Deep insights on your recruitment pipeline</p>
          </div>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total CVs', value: stats.total, sub: `${stats.parsed} parsed`, icon: CheckCircle2, color: 'text-emerald-600' },
          { label: 'Parse Failures', value: stats.failed, sub: `${stats.total - stats.parsed - stats.failed} pending`, icon: XCircle, color: 'text-red-500' },
          { label: 'Candidates', value: stats.totalCandidates, sub: `${stats.avgSkills} avg skills`, icon: TrendingUp, color: 'text-sky-600' },
          { label: 'Active Jobs', value: stats.totalJobs, sub: 'in pipeline', icon: Brain, color: 'text-violet-600' },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="flex items-center gap-4 pt-6">
              <kpi.icon className={`h-10 w-10 ${kpi.color}`} />
              <div>
                <p className="text-2xl font-bold">{kpi.value}</p>
                <p className="text-xs text-gray-500">{kpi.label}</p>
                <p className="text-xs text-gray-400">{kpi.sub}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Parsing Quality + Engine breakdown */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>CV Parse Rate</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-2">
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  cx="50%" cy="50%"
                  innerRadius="60%" outerRadius="90%"
                  startAngle={90} endAngle={-270}
                  data={stats.radialData}
                >
                  <RadialBar dataKey="value" background cornerRadius={10} />
                  <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="text-2xl font-bold" fill="#111827" style={{ fontSize: 28, fontWeight: 700 }}>
                    {stats.parseRate}%
                  </text>
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex gap-4 text-sm">
              <span className="flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-4 w-4" /> {stats.parsed} parsed</span>
              <span className="flex items-center gap-1 text-red-500"><XCircle className="h-4 w-4" /> {stats.failed} failed</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Méthode d'extraction</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats.engineData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={3} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {stats.engineData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Education Level Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.eduData} layout="vertical" margin={{ left: 8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} fill="#6366f1" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Top Skills + Skill Categories */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top 10 Skills</CardTitle>
          </CardHeader>
          <CardContent className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.topSkills} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {stats.topSkills.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skills by Category</CardTitle>
          </CardHeader>
          <CardContent className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.catData} margin={{ left: 8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {stats.catData.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Jobs breakdown */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Jobs by Employment Type</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats.typeData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {stats.typeData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Salary Range Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {stats.salaryData.length === 0 ? (
              <p className="text-sm text-gray-400 pt-8 text-center">No salary data available</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.salaryData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
