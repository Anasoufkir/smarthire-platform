'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, Edit, CheckCircle, XCircle, MapPin, Clock, Briefcase, Users, Calendar, DollarSign, Zap } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { jobService } from '@/services/job.service'

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-green-100 text-green-700',
  paused: 'bg-yellow-100 text-yellow-700',
  closed: 'bg-red-100 text-red-700',
  filled: 'bg-blue-100 text-blue-700',
}

export default function JobDetailPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const jobId = params.id as string

  const { data: job, isLoading } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => jobService.get(jobId),
  })

  const publishMutation = useMutation({
    mutationFn: () => jobService.publish(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job published!')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to publish'),
  })

  const closeMutation = useMutation({
    mutationFn: () => jobService.close(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job closed')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to close'),
  })

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading...</div>
  }

  if (!job) {
    return <div className="text-center text-gray-500">Job not found</div>
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Link href="/jobs">
            <Button variant="ghost" size="sm"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold">{job.title}</h1>
              <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COLORS[job.status] || ''}`}>
                {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
              </span>
            </div>
            <p className="mt-1 text-gray-500">
              Created {new Date(job.created_at).toLocaleDateString()}
              {job.published_at && ` · Published ${new Date(job.published_at).toLocaleDateString()}`}
            </p>
          </div>
        </div>

        <div className="flex gap-2 flex-shrink-0 flex-wrap">
          <Link href={`/jobs/${job.id}/matches`}>
            <Button variant="outline" size="sm" className="border-purple-300 text-purple-700 hover:bg-purple-50">
              <Zap className="mr-1 h-4 w-4" /> Find Matches
            </Button>
          </Link>
          {job.status !== 'closed' && (
            <Link href={`/jobs/${job.id}/edit`}>
              <Button variant="outline" size="sm"><Edit className="mr-1 h-4 w-4" /> Edit</Button>
            </Link>
          )}
          {job.status === 'draft' && (
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => publishMutation.mutate()}
              disabled={publishMutation.isPending}
            >
              <CheckCircle className="mr-1 h-4 w-4" /> Publish
            </Button>
          )}
          {job.status === 'active' && (
            <Button
              variant="outline"
              size="sm"
              className="text-red-600 border-red-300 hover:bg-red-50"
              onClick={() => closeMutation.mutate()}
              disabled={closeMutation.isPending}
            >
              <XCircle className="mr-1 h-4 w-4" /> Close Job
            </Button>
          )}
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { icon: Users, label: 'Applications', value: job.applications_count },
          { icon: MapPin, label: 'Location', value: job.location || '—' },
          { icon: Clock, label: 'Type', value: job.location_type?.replace('_', '-') || '—' },
          { icon: Briefcase, label: 'Contract', value: job.employment_type?.replace('_', '-') || '—' },
        ].map(({ icon: Icon, label, value }) => (
          <Card key={label}>
            <CardContent className="flex flex-col items-center py-4">
              <Icon className="mb-1 h-5 w-5 text-gray-400" />
              <div className="text-lg font-bold">{value}</div>
              <div className="text-xs text-gray-500">{label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Content */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Description</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-gray-700">{job.description}</p>
            </CardContent>
          </Card>

          {job.requirements && (
            <Card>
              <CardHeader><CardTitle>Requirements</CardTitle></CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-gray-700">{job.requirements}</p>
              </CardContent>
            </Card>
          )}

          {job.responsibilities && (
            <Card>
              <CardHeader><CardTitle>Responsibilities</CardTitle></CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-gray-700">{job.responsibilities}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Skills */}
          <Card>
            <CardHeader><CardTitle>Required Skills</CardTitle></CardHeader>
            <CardContent>
              {job.skills && job.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {job.skills.map((js) => (
                    <span
                      key={js.id}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        js.is_required ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {js.skill.name}
                      {!js.is_required && ' (optional)'}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No skills specified</p>
              )}
            </CardContent>
          </Card>

          {/* Details */}
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {job.apply_url && (
                <div className="space-y-1">
                  <span className="text-gray-500">External Apply Link (LinkedIn)</span>
                  <div className="flex gap-2">
                    <input
                      className="w-full rounded border px-2 py-1 text-xs"
                      value={job.apply_url}
                      readOnly
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await navigator.clipboard.writeText(job.apply_url || '')
                        toast.success('Apply link copied')
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}
              {job.seniority_level && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Seniority</span>
                  <span className="font-medium capitalize">{job.seniority_level}</span>
                </div>
              )}
              {job.min_experience_years != null && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Experience</span>
                  <span className="font-medium">
                    {job.min_experience_years}
                    {job.max_experience_years ? `–${job.max_experience_years}` : '+'} yrs
                  </span>
                </div>
              )}
              {job.salary_public && job.salary_min && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Salary</span>
                  <span className="font-medium">
                    {job.salary_min.toLocaleString()}
                    {job.salary_max ? `–${job.salary_max.toLocaleString()}` : '+'} {job.salary_currency}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
