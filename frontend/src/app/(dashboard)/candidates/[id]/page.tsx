'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { ArrowLeft, Mail, Phone, MapPin, Linkedin, Github, Briefcase, GraduationCap, FileText, ExternalLink, Zap, CalendarCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { InviteModal } from '@/components/invite-modal'
import { candidateService } from '@/services/cv.service'
import { matchService } from '@/services/match.service'

const EDUCATION_LABELS: Record<string, string> = {
  phd: 'PhD / Doctorat',
  master: "Master's Degree",
  bachelor: "Bachelor's Degree",
  associate: 'Associate Degree / BTS / DUT',
}

export default function CandidateDetailPage() {
  const params = useParams()
  const candidateId = params.id as string
  const [inviteOpen, setInviteOpen] = useState(false)

  const { data: candidate, isLoading } = useQuery({
    queryKey: ['candidate', candidateId],
    queryFn: () => candidateService.get(candidateId),
  })

  const { data: matchesData } = useQuery({
    queryKey: ['candidate-matches', candidateId],
    queryFn: () => matchService.listCandidateMatches(candidateId, { per_page: 5 }),
    enabled: !!candidateId,
  })

  if (isLoading) return <div className="flex h-40 items-center justify-center text-gray-400">Loading...</div>
  if (!candidate) return <div className="text-center text-gray-500">Candidate not found</div>

  const initials = `${candidate.first_name[0] ?? ''}${candidate.last_name[0] ?? ''}`
  const profileImageUrl = candidate.cv?.parsed_data?.profile_image_url as string | undefined
  const educationDetail = candidate.cv?.parsed_data?.education_detail as string | undefined
  const certifications = (candidate.certifications ??
    candidate.cv?.parsed_data?.certifications ??
    []) as Array<string | { name?: string; authority?: string | null; issuer?: string | null }>
  const educationLabel = educationDetail || (candidate.education_level ? (EDUCATION_LABELS[candidate.education_level] ?? candidate.education_level) : undefined)

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <Link href="/candidates">
          <Button variant="ghost" size="sm"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
        </Link>
        <Button
          onClick={() => setInviteOpen(true)}
          className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          <CalendarCheck className="h-4 w-4" />
          Inviter à un entretien
        </Button>
      </div>

      {/* Profile Card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-start gap-5">
            <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary text-2xl font-bold">
              {profileImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profileImageUrl} alt={`${candidate.first_name} ${candidate.last_name}`} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold">{candidate.first_name} {candidate.last_name}</h1>
              {candidate.current_title && (
                <p className="text-gray-500">{candidate.current_title}
                  {candidate.current_company && ` @ ${candidate.current_company}`}
                </p>
              )}

              {/* Contact */}
              <div className="mt-3 flex flex-wrap gap-3">
                {candidate.email && (
                  <a href={`mailto:${candidate.email}`} className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
                    <Mail className="h-3.5 w-3.5" />{candidate.email}
                  </a>
                )}
                {candidate.phone && (
                  <span className="flex items-center gap-1.5 text-sm text-gray-600">
                    <Phone className="h-3.5 w-3.5" />{candidate.phone}
                  </span>
                )}
                {candidate.location && (
                  <span className="flex items-center gap-1.5 text-sm text-gray-600">
                    <MapPin className="h-3.5 w-3.5" />{candidate.location}
                  </span>
                )}
                {candidate.linkedin_url && (
                  <a href={candidate.linkedin_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
                    <Linkedin className="h-3.5 w-3.5" />LinkedIn <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {candidate.github_url && (
                  <a href={candidate.github_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-gray-700 hover:underline">
                    <Github className="h-3.5 w-3.5" />GitHub <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {/* ATS Score */}
            {candidate.ats_score != null && (
              <div className="flex-shrink-0 text-center">
                <div className={`text-3xl font-bold ${
                  candidate.ats_score >= 70 ? 'text-green-600' :
                  candidate.ats_score >= 40 ? 'text-yellow-600' : 'text-red-600'
                }`}>
                  {Math.round(candidate.ats_score)}
                </div>
                <div className="text-xs text-gray-400">ATS Score</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left column */}
        <div className="space-y-4 lg:col-span-2">
          {/* Skills */}
          <Card>
            <CardHeader><CardTitle>Skills</CardTitle></CardHeader>
            <CardContent>
              {candidate.skills && candidate.skills.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-500">
                        <th className="py-2 pr-4 font-medium">Skill</th>
                        <th className="py-2 pr-4 font-medium">Experience</th>
                        <th className="py-2 pr-4 font-medium">Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidate.skills.map((cs) => (
                        <tr key={cs.id} className="border-b last:border-0">
                          <td className="py-2 pr-4 font-medium text-gray-800">{cs.skill.name}</td>
                          <td className="py-2 pr-4 text-gray-600">
                            {cs.years_experience != null ? `${cs.years_experience} years` : '-'}
                          </td>
                          <td className="py-2 pr-4">
                            <span className={`rounded-full px-2 py-0.5 text-xs ${
                              cs.is_primary ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                            }`}>
                              {cs.is_primary ? 'Primary' : 'Secondary'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500">No skills extracted yet</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Certifications</CardTitle></CardHeader>
            <CardContent>
              {certifications.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-500">
                        <th className="py-2 pr-4 font-medium">Certification</th>
                        <th className="py-2 pr-4 font-medium">Authority</th>
                        <th className="py-2 pr-4 font-medium">Issuer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {certifications.map((cert, idx) => {
                        const name = typeof cert === 'string' ? cert : cert.name || '-'
                        const authority = typeof cert === 'string' ? '-' : cert.authority || '-'
                        const issuer = typeof cert === 'string' ? '-' : cert.issuer || '-'
                        return (
                          <tr key={`${name}-${idx}`} className="border-b last:border-0">
                            <td className="py-2 pr-4 font-medium text-gray-800">{name}</td>
                            <td className="py-2 pr-4 text-gray-600">{authority}</td>
                            <td className="py-2 pr-4 text-gray-600">{issuer}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500">No certifications extracted yet</p>
              )}
            </CardContent>
          </Card>

          {/* CV Info */}
          {candidate.cv && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4" /> Original CV</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">File</span>
                  <span className="font-medium truncate max-w-xs">{candidate.cv.original_filename}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Status</span>
                  <span className={`font-medium ${candidate.cv.status === 'parsed' ? 'text-green-600' : 'text-red-600'}`}>
                    {candidate.cv.status.charAt(0).toUpperCase() + candidate.cv.status.slice(1)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Uploaded</span>
                  <span>{new Date(candidate.cv.created_at).toLocaleDateString()}</span>
                </div>
                {candidate.cv.parsing_error && (
                  <p className="text-xs text-red-500 mt-1">{candidate.cv.parsing_error}</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {candidate.years_experience != null && (
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-gray-500 text-xs">Experience</p>
                    <p className="font-medium">{candidate.years_experience} years</p>
                  </div>
                </div>
              )}
              {educationLabel && (
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-gray-500 text-xs">Education</p>
                    <p className="font-medium">{educationLabel}</p>
                  </div>
                </div>
              )}
              {candidate.availability && (
                <div>
                  <p className="text-gray-500 text-xs">Availability</p>
                  <p className="font-medium">{candidate.availability}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Job matches */}
          {matchesData && matchesData.total > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Zap className="h-4 w-4 text-purple-500" />
                  Job Matches
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {matchesData.items.map((match) => (
                  <div key={match.id} className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                      match.match_score >= 70 ? 'bg-green-500' :
                      match.match_score >= 45 ? 'bg-yellow-400' : 'bg-red-400'
                    }`}>
                      {Math.round(match.match_score)}
                    </div>
                    {match.job && (
                      <div className="min-w-0 flex-1">
                        <Link href={`/jobs/${match.job.id}/matches`} className="text-sm font-medium hover:text-primary truncate block">
                          {match.job.title}
                        </Link>
                        <p className="text-xs text-gray-400 capitalize">{match.status}</p>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Invite Modal */}
      <InviteModal
        candidate={candidate}
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
      />
    </div>
  )
}
