'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import Link from 'next/link'
import { Zap, Briefcase, ChevronRight, Play } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { jobService } from '@/services/job.service'
import { matchService } from '@/services/match.service'

export default function MatchesPage() {
  const queryClient = useQueryClient()
  const [runningJobId, setRunningJobId] = useState<string | null>(null)

  const { data: jobsData, isLoading } = useQuery({
    queryKey: ['jobs'],
    queryFn: () => jobService.list({ page: 1, per_page: 50 }),
  })

  const runMutation = useMutation({
    mutationFn: (jobId: string) => {
      setRunningJobId(jobId)
      return matchService.runMatching(jobId)
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['job-matches'] })
      toast.success(result.message)
      setRunningJobId(null)
    },
    onError: (e: any) => {
      toast.error(e.response?.data?.detail || 'Matching failed')
      setRunningJobId(null)
    },
  })

  const jobs = jobsData?.items ?? []
  const activeJobs = jobs.filter((j: any) => j.status === 'active')
  const otherJobs = jobs.filter((j: any) => j.status !== 'active')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Matching</h1>
        <p className="text-gray-500">
          Analyse intelligente pour classer les candidats selon les exigences du poste
        </p>
      </div>

      {/* How it works */}
      <Card className="border-purple-100 bg-purple-50">
        <CardContent className="py-4 px-5">
          <div className="flex items-start gap-3">
            <Zap className="h-5 w-5 flex-shrink-0 text-purple-600 mt-0.5" />
            <div className="text-sm text-purple-800">
              <p className="font-medium mb-1">How matching works</p>
              <p className="text-purple-700">
                Click <strong>Run Matching</strong> on any job to score all uploaded candidates.
                Scores are based on skill overlap (60%), experience (30%), and education (10%).
                View ranked results and shortlist your top picks.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex h-32 items-center justify-center text-gray-400">Loading jobs...</div>
      ) : jobs.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 py-16 text-center">
          <Briefcase className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-500">No jobs found</p>
          <p className="mt-1 text-sm text-gray-400">Create a job posting first</p>
          <Link href="/jobs/new">
            <Button className="mt-4" size="sm">Create Job</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active jobs */}
          {activeJobs.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
                Active Jobs
              </h2>
              <div className="space-y-2">
                {activeJobs.map((job: any) => (
                  <JobMatchRow
                    key={job.id}
                    job={job}
                    isRunning={runningJobId === job.id && runMutation.isPending}
                    onRun={() => runMutation.mutate(job.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Other jobs */}
          {otherJobs.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
                Other Jobs
              </h2>
              <div className="space-y-2">
                {otherJobs.map((job: any) => (
                  <JobMatchRow
                    key={job.id}
                    job={job}
                    isRunning={runningJobId === job.id && runMutation.isPending}
                    onRun={() => runMutation.mutate(job.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function JobMatchRow({
  job,
  isRunning,
  onRun,
}: {
  job: any
  isRunning: boolean
  onRun: () => void
}) {
  const STATUS_COLORS: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-600',
    active: 'bg-green-100 text-green-700',
    paused: 'bg-yellow-100 text-yellow-700',
    closed: 'bg-red-100 text-red-600',
  }

  return (
    <Card className="hover:shadow-sm transition-shadow">
      <CardContent className="flex items-center gap-4 py-3 px-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium truncate">{job.title}</p>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[job.status] || ''}`}>
              {job.status}
            </span>
          </div>
          {job.location && (
            <p className="text-xs text-gray-400">{job.location}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            size="sm"
            variant="outline"
            disabled={isRunning}
            onClick={onRun}
            className="border-purple-200 text-purple-700 hover:bg-purple-50"
          >
            {isRunning ? (
              <span className="flex items-center gap-1">
                <div className="h-3 w-3 animate-spin rounded-full border-2 border-purple-400 border-t-transparent" />
                Running...
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Play className="h-3 w-3" />
                Run Matching
              </span>
            )}
          </Button>

          <Link href={`/jobs/${job.id}/matches`}>
            <Button size="sm" variant="ghost" className="gap-1">
              View Results <ChevronRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
