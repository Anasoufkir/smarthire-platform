'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import Link from 'next/link'
import {
  ArrowLeft, Zap, Briefcase, GraduationCap,
  CheckCircle2, XCircle, Clock, Star, ChevronDown, AlertCircle
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { matchService, Match, MatchCandidateSkill, MatchJobSkill } from '@/services/match.service'
import { jobService } from '@/services/job.service'

const STATUS_CONFIG = {
  pending: { label: 'Pending', icon: Clock, className: 'bg-gray-100 text-gray-600' },
  shortlisted: { label: 'Shortlisted', icon: Star, className: 'bg-blue-100 text-blue-700' },
  hired: { label: 'Hired', icon: CheckCircle2, className: 'bg-green-100 text-green-700' },
  rejected: { label: 'Rejected', icon: XCircle, className: 'bg-red-100 text-red-600' },
}

const EDUCATION_LABELS: Record<string, string> = {
  phd: 'PhD',
  master: "Master's",
  bachelor: "Bachelor's",
  associate: 'Associate',
}

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
      <span className="w-8 text-right text-xs font-medium">{Math.round(value)}</span>
    </div>
  )
}

function buildSkillComparison(jobSkills: MatchJobSkill[], candidateSkills: MatchCandidateSkill[]) {
  const candidateMap = new Map<string, number | null>()
  for (const cs of candidateSkills) {
    candidateMap.set(cs.name.toLowerCase(), cs.years_experience)
  }

  return jobSkills.map((js) => {
    const candidateYears = candidateMap.get(js.name.toLowerCase()) ?? null
    const hasSkill = candidateMap.has(js.name.toLowerCase())

    let status: 'match' | 'partial' | 'missing' = 'match'
    if (!hasSkill) {
      status = 'missing'
    } else if (
      js.min_years_experience !== null &&
      candidateYears !== null &&
      candidateYears < js.min_years_experience
    ) {
      status = 'partial'
    }

    return {
      ...js,
      candidateYears: candidateYears ?? null,
      status,
    }
  })
}

function MatchCard({ match, onStatusChange }: { match: Match; onStatusChange: (id: string, status: string) => void }) {
  const [expanded, setExpanded] = useState(false)
  const c = match.candidate!
  const cfg = STATUS_CONFIG[match.status] ?? STATUS_CONFIG.pending
  const StatusIcon = cfg.icon

  const scoreColor =
    match.match_score >= 70 ? 'bg-green-500' :
    match.match_score >= 45 ? 'bg-yellow-400' : 'bg-red-400'
  const comparedSkills = buildSkillComparison(match.job?.required_skills ?? [], c.skills)
  const requiredComparedSkills = comparedSkills.filter((s) => s.is_required)

  return (
    <Card className="transition-shadow hover:shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start gap-4">
          {/* Score circle */}
          <div className={`flex h-14 w-14 flex-shrink-0 flex-col items-center justify-center rounded-full text-white ${scoreColor}`}>
            <span className="text-xl font-bold leading-none">{Math.round(match.match_score)}</span>
            <span className="text-[9px] leading-none opacity-80">score</span>
          </div>

          {/* Candidate info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={`/candidates/${c.id}`}
                className="font-semibold hover:text-primary"
              >
                {c.first_name} {c.last_name}
              </Link>
              <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${cfg.className}`}>
                <StatusIcon className="h-3 w-3" />
                {cfg.label}
              </span>
            </div>

            {c.current_title && (
              <p className="text-sm text-gray-500 truncate">{c.current_title}</p>
            )}

            <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
              {c.years_experience != null && (
                <span className="flex items-center gap-1">
                  <Briefcase className="h-3 w-3" />
                  {c.years_experience}+ yrs
                </span>
              )}
              {c.education_level && (
                <span className="flex items-center gap-1">
                  <GraduationCap className="h-3 w-3" />
                  {EDUCATION_LABELS[c.education_level] ?? c.education_level}
                </span>
              )}
              {match.matched_skills_count > 0 && (
                <span className="flex items-center gap-1 text-green-600">
                  <CheckCircle2 className="h-3 w-3" />
                  {match.matched_skills_count}/{match.required_skills_count} skills matched
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-1.5">
            {match.status !== 'shortlisted' && (
              <Button
                size="sm"
                variant="outline"
                className="border-blue-300 text-blue-700 hover:bg-blue-50"
                onClick={() => onStatusChange(match.id, 'shortlisted')}
              >
                Shortlist
              </Button>
            )}
            {match.status !== 'rejected' && match.status !== 'hired' && (
              <Button
                size="sm"
                variant="outline"
                className="border-red-200 text-red-600 hover:bg-red-50"
                onClick={() => onStatusChange(match.id, 'rejected')}
              >
                Reject
              </Button>
            )}
            {match.status === 'shortlisted' && (
              <Button
                size="sm"
                variant="outline"
                className="border-green-300 text-green-700 hover:bg-green-50"
                onClick={() => onStatusChange(match.id, 'hired')}
              >
                Mark Hired
              </Button>
            )}
          </div>
        </div>

        {/* Expand toggle */}
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-3 flex w-full items-center gap-1 text-xs text-gray-400 hover:text-gray-600"
        >
          <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          {expanded ? 'Hide details' : 'Show score breakdown & skills'}
        </button>

        {expanded && (
          <div className="mt-3 border-t pt-3 space-y-3">
            {/* Sub-scores */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-500">Score breakdown</p>
              <div className="grid gap-1.5 text-xs">
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span className="text-gray-500">Skills (60%)</span>
                  </div>
                  <ScoreBar value={match.skills_match_score ?? 0} color="bg-blue-400" />
                </div>
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span className="text-gray-500">Experience (30%)</span>
                  </div>
                  <ScoreBar value={match.experience_match_score ?? 0} color="bg-purple-400" />
                </div>
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span className="text-gray-500">Education (10%)</span>
                  </div>
                  <ScoreBar value={match.ats_match_score ?? 0} color="bg-orange-400" />
                </div>
              </div>
            </div>

            {/* Matched skills */}
            {c.skills.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-gray-500">Candidate skills</p>
                <div className="flex flex-wrap gap-1">
                  {c.skills.map((s) => (
                    <span
                      key={s.name}
                      className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700"
                    >
                      {s.name}
                      {s.years_experience !== null && (
                        <span className="ml-1 text-[10px] text-blue-400">({s.years_experience}y)</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Job required skills vs candidate skill experience */}
            {requiredComparedSkills.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-gray-500">Required skills fit</p>
                <div className="space-y-1">
                  {requiredComparedSkills.map((s) => (
                    <div key={s.name} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                      <div className="flex items-center gap-1.5">
                        {s.status === 'match' && <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />}
                        {s.status === 'partial' && <AlertCircle className="h-3.5 w-3.5 text-yellow-500" />}
                        {s.status === 'missing' && <XCircle className="h-3.5 w-3.5 text-red-400" />}
                        <span className="font-medium text-gray-700">{s.name}</span>
                      </div>
                      <div className="text-right text-gray-500">
                        {s.status === 'missing' ? (
                          <span>missing</span>
                        ) : (
                          <span>
                            {s.candidateYears !== null ? `${s.candidateYears}y` : 'n/a'}
                            {s.min_years_experience !== null && (
                              <span className="ml-1 text-[10px]">/ min {s.min_years_experience}y</span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'hired', label: 'Hired' },
  { value: 'rejected', label: 'Rejected' },
]

export default function JobMatchesPage() {
  const params = useParams()
  const jobId = params.id as string
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')

  const { data: job } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => jobService.get(jobId),
  })

  const { data, isLoading } = useQuery({
    queryKey: ['job-matches', jobId, statusFilter],
    queryFn: () => matchService.listJobMatches(jobId, { status: statusFilter || undefined, per_page: 50 }),
  })

  const runMutation = useMutation({
    mutationFn: () => matchService.runMatching(jobId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['job-matches', jobId] })
      toast.success(result.message)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Matching failed'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ matchId, status }: { matchId: string; status: string }) =>
      matchService.updateMatch(matchId, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job-matches', jobId] })
      toast.success('Status updated')
    },
    onError: () => toast.error('Update failed'),
  })

  const matches = data?.items ?? []
  const total = data?.total ?? 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link href={`/jobs/${jobId}`}>
            <Button variant="ghost" size="sm" className="mb-2">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to Job
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">Candidate Matches</h1>
          {job && <p className="text-gray-500">{job.title}</p>}
        </div>

        <Button
          onClick={() => runMutation.mutate()}
          disabled={runMutation.isPending}
          className="flex items-center gap-2"
        >
          <Zap className="h-4 w-4" />
          {runMutation.isPending ? 'Running...' : 'Run Matching'}
        </Button>
      </div>

      {/* Stats */}
      {total > 0 && (
        <div className="flex items-center gap-4 text-sm text-gray-500">
          <span><strong className="text-gray-900">{total}</strong> candidates evaluated</span>
          {matches.length > 0 && (
            <span>
              Top score: <strong className="text-gray-900">{Math.round(matches[0]?.match_score ?? 0)}</strong>
            </span>
          )}
        </div>
      )}

      {/* Status filter tabs */}
      {total > 0 && (
        <div className="flex gap-1 flex-wrap">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                statusFilter === f.value
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center text-gray-400">Loading...</div>
      ) : matches.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 py-16 text-center">
          <Zap className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-500">No matches yet</p>
          <p className="mt-1 text-sm text-gray-400">Click "Run Matching" to score all candidates against this job</p>
        </div>
      ) : (
        <div className="space-y-3">
          {matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onStatusChange={(matchId, status) =>
                updateMutation.mutate({ matchId, status })
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
