import apiClient from '@/lib/api-client'

export interface MatchCandidateSkill {
  name: string
  years_experience: number | null
}

export interface MatchCandidate {
  id: string
  first_name: string
  last_name: string
  email: string | null
  current_title: string | null
  years_experience: number | null
  education_level: string | null
  skills: MatchCandidateSkill[]
  certifications?: Array<{ name?: string; issuer?: string | null; authority?: string | null } | string>
}

export interface MatchJobSkill {
  name: string
  is_required: boolean
  min_years_experience: number | null
  weight: number
}

export interface MatchJob {
  id: string
  title: string
  location: string | null
  employment_type: string | null
  seniority_level: string | null
  min_experience_years: number | null
  required_skills: MatchJobSkill[]
}

export interface Match {
  id: string
  match_score: number
  skills_match_score: number | null
  experience_match_score: number | null
  ats_match_score: number | null
  matched_skills_count: number
  required_skills_count: number
  matched_skills: string[]
  missing_skills: string[]
  status: 'pending' | 'shortlisted' | 'rejected' | 'hired'
  recruiter_notes: string | null
  reviewed_at: string | null
  created_at: string
  candidate?: MatchCandidate
  job?: MatchJob
}

export interface MatchListResponse {
  items: Match[]
  total: number
  page: number
  pages: number
}

export interface RunMatchingResult {
  message: string
  total_matched: number
  top_score: number
}

export const matchService = {
  runMatching: async (jobId: string): Promise<RunMatchingResult> => {
    const { data } = await apiClient.post(`/jobs/${jobId}/run-matching`)
    return data
  },

  listJobMatches: async (
    jobId: string,
    params?: { status?: string; page?: number; per_page?: number }
  ): Promise<MatchListResponse> => {
    const { data } = await apiClient.get(`/jobs/${jobId}/matches`, { params })
    return data
  },

  listCandidateMatches: async (
    candidateId: string,
    params?: { page?: number; per_page?: number }
  ): Promise<MatchListResponse> => {
    const { data } = await apiClient.get(`/candidates/${candidateId}/matches`, { params })
    return data
  },

  updateMatch: async (
    matchId: string,
    payload: { status?: string; recruiter_notes?: string }
  ): Promise<Match> => {
    const { data } = await apiClient.patch(`/matches/${matchId}`, payload)
    return data
  },
}
