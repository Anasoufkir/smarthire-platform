'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Search, User, MapPin, Briefcase, GraduationCap, Mail } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { InviteModal } from '@/components/invite-modal'
import { candidateService } from '@/services/cv.service'
import { Candidate } from '@/types'

const EDUCATION_LABELS: Record<string, string> = {
  phd: 'PhD',
  master: 'Master',
  bachelor: 'Bachelor',
  associate: 'Associate',
}

function getEducationText(candidate: Candidate): string | undefined {
  const detail = candidate.cv?.parsed_data?.education_detail as string | undefined
  if (detail) return detail
  if (candidate.education_level && EDUCATION_LABELS[candidate.education_level]) {
    return EDUCATION_LABELS[candidate.education_level]
  }
  return candidate.education_level
}

export default function CandidatesPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [inviteCandidate, setInviteCandidate] = useState<Candidate | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['candidates', page, search],
    queryFn: () => candidateService.list({ page, per_page: 20, search: search || undefined }),
  })

  const candidates = data?.items ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Candidates</h1>
          <p className="text-gray-600">{total} candidate{total !== 1 ? 's' : ''}</p>
        </div>
        <Link href="/cvs">
          <Button variant="outline">Upload CV</Button>
        </Link>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input
          placeholder="Search by name, email, title..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          className="pl-9"
        />
      </div>

      {/* Candidates Grid */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center text-gray-400">Loading...</div>
      ) : candidates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <User className="mb-4 h-12 w-12 text-gray-300" />
            <h3 className="text-lg font-semibold text-gray-700">No candidates yet</h3>
            <p className="mt-1 text-sm text-gray-500">Upload CVs to create candidate profiles automatically.</p>
            <Link href="/cvs" className="mt-4">
              <Button>Upload CV</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {candidates.map((c: Candidate) => (
            <Card key={c.id} className="h-full hover:shadow-md transition-shadow">
              <CardContent className="p-5">
                {/* Profile section — clickable */}
                <Link href={`/candidates/${c.id}`} className="block">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-lg">
                      {c.first_name[0]}{c.last_name[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{c.first_name} {c.last_name}</p>
                      {c.current_title && (
                        <p className="text-sm text-gray-500 truncate">{c.current_title}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-sm text-gray-600">
                    {c.location && (
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
                        {c.location}
                      </div>
                    )}
                    {c.years_experience != null && (
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
                        {c.years_experience} years experience
                      </div>
                    )}
                    {getEducationText(c) && (
                      <div className="flex items-center gap-1.5">
                        <GraduationCap className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
                        <span className="truncate">{getEducationText(c)}</span>
                      </div>
                    )}
                  </div>

                  {c.skills && c.skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {c.skills.slice(0, 4).map((cs) => (
                        <span key={cs.id} className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">
                          {cs.skill.name}
                        </span>
                      ))}
                      {c.skills.length > 4 && (
                        <span className="text-xs text-gray-400">+{c.skills.length - 4}</span>
                      )}
                    </div>
                  )}

                  {c.ats_score != null && (
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-gray-500">ATS Score</span>
                      <span className={`font-bold ${c.ats_score >= 70 ? 'text-green-600' : c.ats_score >= 40 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {Math.round(c.ats_score)}%
                      </span>
                    </div>
                  )}
                </Link>

                {/* Invite button — outside Link to avoid nested anchor */}
                <div className="mt-4 border-t pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-2 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                    onClick={() => setInviteCandidate(c)}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Inviter à un entretien
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span className="text-sm text-gray-600">Page {page} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}

      {/* Invite Modal */}
      {inviteCandidate && (
        <InviteModal
          candidate={inviteCandidate}
          open={!!inviteCandidate}
          onClose={() => setInviteCandidate(null)}
        />
      )}
    </div>
  )
}
