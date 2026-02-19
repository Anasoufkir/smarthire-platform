'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Briefcase, FileText, Target, TrendingUp, Users } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { candidateService, cvService } from '@/services/cv.service'
import { jobService } from '@/services/job.service'
import { Candidate, CV, Job } from '@/types'

const PIE_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#6366f1']

function metricDelta(current: number, baseline: number) {
  if (!baseline) return '+0%'
  const delta = ((current - baseline) / baseline) * 100
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`
}

export default function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard-data'],
    // API endpoints cap per_page to 100. Fetch all pages explicitly.
    queryFn: async () => {
      const fetchAllJobs = async (): Promise<Job[]> => {
        const first = await jobService.list({ page: 1, per_page: 100 })
        const all = [...first.items]
        for (let page = 2; page <= first.pages; page += 1) {
          const next = await jobService.list({ page, per_page: 100 })
          all.push(...next.items)
        }
        return all
      }

      const fetchAllCVs = async (): Promise<CV[]> => {
        const first = await cvService.list({ page: 1, per_page: 100 })
        const all = [...first.items]
        for (let page = 2; page <= first.pages; page += 1) {
          const next = await cvService.list({ page, per_page: 100 })
          all.push(...next.items)
        }
        return all
      }

      const fetchAllCandidates = async (): Promise<Candidate[]> => {
        const first = await candidateService.list({ page: 1, per_page: 100 })
        const all = [...first.items]
        for (let page = 2; page <= first.pages; page += 1) {
          const next = await candidateService.list({ page, per_page: 100 })
          all.push(...next.items)
        }
        return all
      }

      const [jobs, cvs, candidates] = await Promise.all([
        fetchAllJobs(),
        fetchAllCVs(),
        fetchAllCandidates(),
      ])

      return { jobs, cvs, candidates }
    },
    retry: 1,
    staleTime: 30_000,
  })

  const isLoading = dashboardQuery.isLoading

  const dashboard = useMemo(() => {
    const jobs = dashboardQuery.data?.jobs ?? []
    const cvs = dashboardQuery.data?.cvs ?? []
    const candidates = dashboardQuery.data?.candidates ?? []

    const activeJobs = jobs.filter((j) => j.status === 'active').length
    const closedJobs = jobs.filter((j) => j.status === 'closed').length
    const totalApplications = jobs.reduce((acc, j) => acc + (j.applications_count || 0), 0)

    const parsedCvs = cvs.filter((c) => c.status === 'parsed').length
    const failedCvs = cvs.filter((c) => c.status === 'failed').length

    const totalSkills = candidates.reduce((acc, c) => acc + (c.skills?.length || 0), 0)
    const avgSkillsPerCandidate = candidates.length ? totalSkills / candidates.length : 0

    const jobsByStatus = Object.entries(
      jobs.reduce<Record<string, number>>((acc, j) => {
        acc[j.status] = (acc[j.status] || 0) + 1
        return acc
      }, {})
    ).map(([name, value]) => ({ name, value }))

    const cvsByStatus = Object.entries(
      cvs.reduce<Record<string, number>>((acc, cv) => {
        acc[cv.status] = (acc[cv.status] || 0) + 1
        return acc
      }, {})
    ).map(([name, value]) => ({ name, value }))

    const topSkillsMap = new Map<string, number>()
    candidates.forEach((c) => {
      c.skills?.forEach((s) => {
        const name = s.skill.name.toLowerCase()
        topSkillsMap.set(name, (topSkillsMap.get(name) || 0) + 1)
      })
    })
    const topSkills = [...topSkillsMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }))

    const uploadsByDayMap = new Map<string, number>()
    cvs.forEach((cv) => {
      const key = new Date(cv.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
      uploadsByDayMap.set(key, (uploadsByDayMap.get(key) || 0) + 1)
    })
    const uploadsTrend = [...uploadsByDayMap.entries()]
      .map(([date, count]) => ({ date, count }))
      .slice(-14)

    const experienceBuckets = {
      '0-1y': 0,
      '1-3y': 0,
      '3-5y': 0,
      '5+y': 0,
    }
    candidates.forEach((c) => {
      const y = c.years_experience ?? 0
      if (y < 1) experienceBuckets['0-1y'] += 1
      else if (y < 3) experienceBuckets['1-3y'] += 1
      else if (y < 5) experienceBuckets['3-5y'] += 1
      else experienceBuckets['5+y'] += 1
    })
    const expData = Object.entries(experienceBuckets).map(([bucket, count]) => ({ bucket, count }))

    const avgExperience =
      candidates.length > 0
        ? candidates.reduce((acc, c) => acc + (c.years_experience || 0), 0) / candidates.length
        : 0

    return {
      totalCandidates: candidates.length,
      totalCvs: cvs.length,
      activeJobs,
      totalApplications,
      parsedCvs,
      failedCvs,
      closedJobs,
      avgSkillsPerCandidate,
      avgExperience,
      jobsByStatus,
      cvsByStatus,
      topSkills,
      uploadsTrend,
      expData,
      recentCandidates: candidates.slice(0, 5),
    }
  }, [dashboardQuery.data])

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading dashboard...</div>
  }

  if (dashboardQuery.isError) {
    return (
      <div className="flex h-40 items-center justify-center text-red-600">
        Failed to load dashboard data
      </div>
    )
  }

  const statCards = [
    {
      title: 'Total Candidates',
      value: dashboard.totalCandidates.toString(),
      icon: Users,
      change: metricDelta(dashboard.totalCandidates, Math.max(1, dashboard.totalCandidates - 5)),
      color: 'from-sky-500 to-cyan-500',
    },
    {
      title: 'CVs Parsed',
      value: `${dashboard.parsedCvs}/${dashboard.totalCvs}`,
      icon: FileText,
      change: metricDelta(dashboard.parsedCvs, Math.max(1, dashboard.totalCvs)),
      color: 'from-emerald-500 to-green-500',
    },
    {
      title: 'Active Jobs',
      value: dashboard.activeJobs.toString(),
      icon: Briefcase,
      change: `${dashboard.closedJobs} closed`,
      color: 'from-amber-500 to-orange-500',
    },
    {
      title: 'Applications',
      value: dashboard.totalApplications.toString(),
      icon: Target,
      change: `${dashboard.avgSkillsPerCandidate.toFixed(1)} avg skills/candidate`,
      color: 'from-violet-500 to-indigo-500',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-cyan-900 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Recruitment Command Center</h1>
            <p className="mt-1 text-sm text-cyan-100">
              Live view of candidates, CV parsing quality, and hiring pipeline activity.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs">
            <TrendingUp className="h-3.5 w-3.5" />
            Avg experience {dashboard.avgExperience.toFixed(1)} years
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon
          return (
            <Card key={stat.title} className="overflow-hidden">
              <div className={`h-1 bg-gradient-to-r ${stat.color}`} />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm text-gray-600">{stat.title}</CardTitle>
                <Icon className="h-4 w-4 text-gray-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p className="mt-1 text-xs text-gray-500">{stat.change}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>CV Upload Trend (last points)</CardTitle>
          </CardHeader>
          <CardContent className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard.uploadsTrend}>
                <defs>
                  <linearGradient id="uploadGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.6} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#0891b2" fill="url(#uploadGradient)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>CV Parsing Status</CardTitle>
          </CardHeader>
          <CardContent className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={dashboard.cvsByStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={92} paddingAngle={2}>
                  {dashboard.cvsByStatus.map((entry, index) => (
                    <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Jobs by Status</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.jobsByStatus}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} fill="#0ea5e9" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Candidate Experience Mix</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.expData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Skills</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.topSkills} layout="vertical" margin={{ left: 10, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} fill="#6366f1" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Candidates</CardTitle>
        </CardHeader>
        <CardContent>
          {dashboard.recentCandidates.length === 0 ? (
            <p className="text-sm text-gray-500">No candidates yet.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {dashboard.recentCandidates.map((candidate) => (
                <div key={candidate.id} className="rounded-lg border p-3">
                  <p className="font-semibold">
                    {candidate.first_name} {candidate.last_name}
                  </p>
                  <p className="text-xs text-gray-500">{candidate.current_title || 'No title'}</p>
                  <p className="mt-2 text-xs text-gray-500">
                    Exp: {candidate.years_experience != null ? `${candidate.years_experience}y` : '-'}
                  </p>
                  <p className="text-xs text-gray-500">Skills: {candidate.skills?.length || 0}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
