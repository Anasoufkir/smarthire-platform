import apiClient from '@/lib/api-client'
import { Job, PaginatedResponse } from '@/types'

export interface JobCreatePayload {
  title: string
  description: string
  requirements?: string
  responsibilities?: string
  location?: string
  location_type?: 'on_site' | 'remote' | 'hybrid'
  employment_type?: 'full_time' | 'part_time' | 'contract' | 'internship'
  seniority_level?: string
  min_experience_years?: number
  max_experience_years?: number
  salary_min?: number
  salary_max?: number
  salary_currency?: string
  salary_public?: boolean
  skills?: Array<{
    skill_id: string
    is_required: boolean
    weight: number
    min_years_experience?: number
  }>
}

export interface JobUpdatePayload extends Partial<JobCreatePayload> {
  status?: 'draft' | 'active' | 'paused' | 'closed' | 'filled'
}

export interface JobListParams {
  page?: number
  per_page?: number
  status?: string
  search?: string
}

export interface PublicJobDetails {
  id: string
  title: string
  description: string
  requirements?: string
  responsibilities?: string
  location?: string
  location_type?: 'on_site' | 'remote' | 'hybrid'
  employment_type?: 'full_time' | 'part_time' | 'contract' | 'internship'
  seniority_level?: string
  apply_url?: string
  published_at?: string | null
}

export const jobService = {
  async list(params: JobListParams = {}): Promise<PaginatedResponse<Job>> {
    const response = await apiClient.get<PaginatedResponse<Job>>('/jobs', { params })
    return response.data
  },

  async get(id: string): Promise<Job> {
    const response = await apiClient.get<Job>(`/jobs/${id}`)
    return response.data
  },

  async create(data: JobCreatePayload): Promise<Job> {
    const response = await apiClient.post<Job>('/jobs', data)
    return response.data
  },

  async update(id: string, data: JobUpdatePayload): Promise<Job> {
    const response = await apiClient.patch<Job>(`/jobs/${id}`, data)
    return response.data
  },

  async publish(id: string): Promise<Job> {
    const response = await apiClient.post<Job>(`/jobs/${id}/publish`)
    return response.data
  },

  async close(id: string): Promise<Job> {
    const response = await apiClient.post<Job>(`/jobs/${id}/close`)
    return response.data
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/jobs/${id}`)
  },

  async getPublic(id: string): Promise<PublicJobDetails> {
    const response = await apiClient.get<PublicJobDetails>(`/jobs/public/${id}`)
    return response.data
  },

  async applyPublic(
    id: string,
    payload: {
      file: File
      first_name?: string
      last_name?: string
      email?: string
      phone?: string
    }
  ): Promise<{ ok: boolean; job_id: string; candidate_id?: string; message: string }> {
    const formData = new FormData()
    formData.append('file', payload.file)
    if (payload.first_name) formData.append('first_name', payload.first_name)
    if (payload.last_name) formData.append('last_name', payload.last_name)
    if (payload.email) formData.append('email', payload.email)
    if (payload.phone) formData.append('phone', payload.phone)

    const response = await apiClient.post(`/jobs/public/${id}/apply`, formData, {
      timeout: 180000,
    })
    return response.data
  },
}
