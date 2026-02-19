// ============================================
// USER & AUTH
// ============================================
export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  role: 'admin' | 'recruiter' | 'viewer'
  company_id: string
  avatar_url?: string
  is_active: boolean
  created_at: string
}

export interface AuthTokens {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
}

export interface LoginResponse {
  user: User
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
}

// ============================================
// COMPANY
// ============================================
export interface Company {
  id: string
  name: string
  slug: string
  website?: string
  industry?: string
  size?: string
  logo_url?: string
  description?: string
  status: string
  created_at: string
}

// ============================================
// CANDIDATE & CV
// ============================================
export interface CV {
  id: string
  filename: string
  original_filename: string
  file_size: number
  file_type: string
  status: 'uploaded' | 'processing' | 'parsed' | 'failed'
  parsed_data?: any
  parsing_error?: string
  created_at: string
  parsed_at?: string
}

export interface Candidate {
  id: string
  first_name: string
  last_name: string
  email?: string
  phone?: string
  location?: string
  linkedin_url?: string
  github_url?: string
  current_title?: string
  current_company?: string
  years_experience?: number
  education_level?: string
  ats_score?: number
  availability?: string
  cv: CV
  skills: CandidateSkill[]
  certifications?: Array<{ name?: string; issuer?: string | null; authority?: string | null } | string>
  created_at: string
}

export interface Skill {
  id: string
  name: string
  category?: string
  normalized_name: string
}

export interface CandidateSkill {
  id: string
  skill: Skill
  proficiency_level?: string
  years_experience?: number
  is_primary: boolean
}

// ============================================
// JOB
// ============================================
export interface Job {
  id: string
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
  salary_currency: string
  salary_public: boolean
  status: 'draft' | 'active' | 'paused' | 'closed' | 'filled'
  apply_url?: string
  skills: JobSkill[]
  applications_count: number
  views_count: number
  published_at?: string
  created_at: string
}

export interface JobSkill {
  id: string
  skill: Skill
  is_required: boolean
  min_years_experience?: number
  weight: number
}

// ============================================
// MATCH
// ============================================
export interface Match {
  id: string
  candidate: Candidate
  job: Job
  match_score: number
  skills_match_score: number
  experience_match_score: number
  ats_match_score: number
  matched_skills: Skill[]
  missing_skills: Skill[]
  matched_skills_count: number
  required_skills_count: number
  status: 'pending' | 'reviewed' | 'shortlisted' | 'rejected' | 'contacted'
  recruiter_notes?: string
  reviewed_at?: string
  created_at: string
}

// ============================================
// SUBSCRIPTION & BILLING
// ============================================
export interface Subscription {
  id: string
  plan: 'starter' | 'professional' | 'enterprise'
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'unpaid'
  current_period_start?: string
  current_period_end?: string
  cancel_at_period_end: boolean
  quotas: {
    max_cv_uploads_per_month: number
    max_active_jobs: number
    max_team_members: number
  }
  usage: {
    cv_uploads_this_month: number
    active_jobs_count: number
    team_members_count: number
  }
  stripe_customer_id: string
  created_at: string
}

export interface Payment {
  id: string
  amount: number
  currency: string
  status: 'pending' | 'succeeded' | 'failed' | 'refunded'
  receipt_url?: string
  paid_at?: string
  created_at: string
}

// ============================================
// ANALYTICS
// ============================================
export interface DashboardAnalytics {
  cvs: {
    total_uploaded: number
    parsed_successfully: number
    failed: number
    avg_ats_score: number
    upload_trend: Array<{ date: string; count: number }>
  }
  candidates: {
    total: number
    avg_years_experience: number
    top_skills: Array<{ name: string; count: number }>
  }
  jobs: {
    total: number
    active: number
    closed: number
    avg_applications: number
  }
  matches: {
    total_computed: number
    avg_match_score: number
    shortlisted: number
    rejected: number
  }
}

// ============================================
// API RESPONSES
// ============================================
export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  pages: number
}

export interface ApiError {
  error: string
  detail?: string | any
  request_id?: string
}
