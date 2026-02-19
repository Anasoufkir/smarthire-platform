import apiClient from '@/lib/api-client'
import { CV, Candidate, PaginatedResponse } from '@/types'

export interface ParsedSkill {
  name: string
  years_experience: number | null
}

export interface UploadResult {
  cv: CV
  candidate_id: string | null
  parsed: {
    name: string
    email: string | null
    phone: string | null
    title: string | null
    current_company?: string | null
    education: string | null
    education_detail?: string | null
    years_experience: number | null
    location?: string | null
    skills?: Array<string | ParsedSkill>
    languages?: string[]
    summary?: string | null
    profile_image_url?: string | null
    parsed_by?: 'ai' | 'regex'
    word_count: number
  }
}

export const cvService = {
  async upload(file: File): Promise<UploadResult> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post<UploadResult>('/cvs/upload', formData, {
      // CV parsing (especially AI mode) can take longer than default API timeout
      timeout: 180000,
    })
    return response.data
  },

  async list(params: { page?: number; per_page?: number } = {}): Promise<PaginatedResponse<CV>> {
    const response = await apiClient.get<PaginatedResponse<CV>>('/cvs', { params })
    return response.data
  },

  async get(id: string): Promise<CV> {
    const response = await apiClient.get<CV>(`/cvs/${id}`)
    return response.data
  },
}

export const candidateService = {
  async list(params: { page?: number; per_page?: number; search?: string } = {}): Promise<PaginatedResponse<Candidate>> {
    const response = await apiClient.get<PaginatedResponse<Candidate>>('/candidates', { params })
    return response.data
  },

  async get(id: string): Promise<Candidate> {
    const response = await apiClient.get<Candidate>(`/candidates/${id}`)
    return response.data
  },
}
