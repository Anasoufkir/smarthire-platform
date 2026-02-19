'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { toast } from 'sonner'
import { Plus, Search, Briefcase, MapPin, Clock, Users, MoreHorizontal, Eye, Edit, CheckCircle, XCircle, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { jobService } from '@/services/job.service'
import { Job } from '@/types'

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-green-100 text-green-700',
  paused: 'bg-yellow-100 text-yellow-700',
  closed: 'bg-red-100 text-red-700',
  filled: 'bg-blue-100 text-blue-700',
}

const EMPLOYMENT_LABELS: Record<string, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  internship: 'Internship',
}

const LOCATION_LABELS: Record<string, string> = {
  on_site: 'On-site',
  remote: 'Remote',
  hybrid: 'Hybrid',
}

export default function JobsPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['jobs', page, search, statusFilter],
    queryFn: () => jobService.list({ page, per_page: 20, search: search || undefined, status: statusFilter || undefined }),
  })

  const publishMutation = useMutation({
    mutationFn: (id: string) => jobService.publish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job published successfully')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to publish job'),
  })

  const closeMutation = useMutation({
    mutationFn: (id: string) => jobService.close(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job closed')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to close job'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => jobService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job deleted')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to delete job'),
  })

  const jobs = data?.items ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Jobs</h1>
          <p className="text-gray-600">{total} job{total !== 1 ? 's' : ''} total</p>
        </div>
        <Link href="/jobs/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Job
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Search jobs..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="closed">Closed</option>
          <option value="filled">Filled</option>
        </select>
      </div>

      {/* Jobs List */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center text-gray-500">Loading...</div>
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Briefcase className="mb-4 h-12 w-12 text-gray-300" />
            <h3 className="text-lg font-semibold text-gray-700">No jobs found</h3>
            <p className="mt-1 text-sm text-gray-500">Create your first job posting to get started.</p>
            <Link href="/jobs/new" className="mt-4">
              <Button><Plus className="mr-2 h-4 w-4" />Create Job</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {jobs.map((job: Job) => (
            <Card key={job.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link href={`/jobs/${job.id}`} className="text-lg font-semibold hover:text-primary truncate">
                        {job.title}
                      </Link>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[job.status] || 'bg-gray-100 text-gray-700'}`}>
                        {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
                      {job.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {job.location}
                        </span>
                      )}
                      {job.location_type && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {LOCATION_LABELS[job.location_type] ?? job.location_type}
                        </span>
                      )}
                      {job.employment_type && (
                        <span>{EMPLOYMENT_LABELS[job.employment_type] ?? job.employment_type}</span>
                      )}
                      {job.min_experience_years != null && (
                        <span>{job.min_experience_years}+ yrs exp</span>
                      )}
                    </div>

                    {job.skills && job.skills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {job.skills.slice(0, 5).map((js) => (
                          <span key={js.id} className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                            {js.skill.name}
                          </span>
                        ))}
                        {job.skills.length > 5 && (
                          <span className="text-xs text-gray-400">+{job.skills.length - 5} more</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-gray-500 flex-shrink-0">
                    <Users className="h-4 w-4" />
                    <span>{job.applications_count}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex items-center gap-2 border-t pt-3">
                  <Link href={`/jobs/${job.id}`}>
                    <Button variant="ghost" size="sm">
                      <Eye className="mr-1 h-3.5 w-3.5" /> View
                    </Button>
                  </Link>
                  {job.status !== 'closed' && (
                    <Link href={`/jobs/${job.id}/edit`}>
                      <Button variant="ghost" size="sm">
                        <Edit className="mr-1 h-3.5 w-3.5" /> Edit
                      </Button>
                    </Link>
                  )}
                  {job.status === 'draft' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-green-600 hover:text-green-700"
                      onClick={() => publishMutation.mutate(job.id)}
                      disabled={publishMutation.isPending}
                    >
                      <CheckCircle className="mr-1 h-3.5 w-3.5" /> Publish
                    </Button>
                  )}
                  {job.status === 'active' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-orange-600 hover:text-orange-700"
                      onClick={() => closeMutation.mutate(job.id)}
                      disabled={closeMutation.isPending}
                    >
                      <XCircle className="mr-1 h-3.5 w-3.5" /> Close
                    </Button>
                  )}
                  {job.status === 'draft' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700 ml-auto"
                      onClick={() => {
                        if (confirm('Delete this job?')) deleteMutation.mutate(job.id)
                      }}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-gray-600">Page {page} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(p => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
