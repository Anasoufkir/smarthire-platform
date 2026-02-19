'use client'

import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Upload, FileText, CheckCircle, XCircle, Clock, User } from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cvService, ParsedSkill } from '@/services/cv.service'
import { CV } from '@/types'

const STATUS_ICONS: Record<string, React.ReactNode> = {
  uploaded: <Clock className="h-4 w-4 text-yellow-500" />,
  processing: <Clock className="h-4 w-4 text-blue-500 animate-pulse" />,
  parsed: <CheckCircle className="h-4 w-4 text-green-500" />,
  failed: <XCircle className="h-4 w-4 text-red-500" />,
}

const STATUS_COLORS: Record<string, string> = {
  uploaded: 'bg-yellow-50 text-yellow-700',
  processing: 'bg-blue-50 text-blue-700',
  parsed: 'bg-green-50 text-green-700',
  failed: 'bg-red-50 text-red-700',
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatParsedSkill(skill: string | ParsedSkill): string {
  if (typeof skill === 'string') return skill
  const name = skill.name?.trim() || 'unknown'
  if (skill.years_experience == null) return name
  return `${name} (${skill.years_experience}y)`
}

export default function CVsPage() {
  const queryClient = useQueryClient()
  const [isDragging, setIsDragging] = useState(false)
  const [uploadResult, setUploadResult] = useState<any>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['cvs'],
    queryFn: () => cvService.list({ page: 1, per_page: 50 }),
  })

  const uploadMutation = useMutation({
    mutationFn: (file: File) => cvService.upload(file),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['cvs'] })
      queryClient.invalidateQueries({ queryKey: ['candidates'] })
      const parsed = result?.parsed ?? {}
      const hasMeaningfulData = Boolean(
        parsed?.name ||
        parsed?.email ||
        parsed?.phone ||
        parsed?.title ||
        parsed?.education ||
        parsed?.education_detail ||
        parsed?.years_experience ||
        (Array.isArray(parsed?.skills) && parsed.skills.length > 0)
      )
      const failed = result?.cv?.status === 'failed' || Boolean(result?.cv?.parsing_error) || !hasMeaningfulData
      setUploadResult({ ...result, extraction_failed: failed })

      if (failed) {
        toast.error(result?.cv?.parsing_error || 'CV uploaded, but extraction failed or returned empty data')
      } else {
        toast.success(`CV uploaded! Candidate: ${result.parsed.name || 'Unknown'}`)
      }
    },
    onError: (e: any) => {
      const detail = e?.response?.data?.detail
      let message = 'Upload failed'
      if (typeof detail === 'string') {
        message = detail
      } else if (Array.isArray(detail)) {
        message = detail
          .map((item) => (typeof item?.msg === 'string' ? item.msg : JSON.stringify(item)))
          .join(' | ')
      } else if (detail && typeof detail === 'object') {
        message = typeof detail.msg === 'string' ? detail.msg : JSON.stringify(detail)
      }
      toast.error(message)
    },
  })

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type)) {
      toast.error('Only PDF and DOCX files are accepted')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large (max 10MB)')
      return
    }
    uploadMutation.mutate(file)
  }, [uploadMutation])

  const cvs = data?.items ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">CV Upload</h1>
        <p className="text-gray-600">{data?.total ?? 0} CVs uploaded</p>
      </div>

      <Card
        className={`border-2 border-dashed transition-colors cursor-pointer ${
          isDragging ? 'border-primary bg-primary/5' : 'border-gray-300 hover:border-primary/50'
        } ${uploadMutation.isPending ? 'opacity-50 pointer-events-none' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files) }}
        onClick={() => document.getElementById('cv-file-input')?.click()}
      >
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          {uploadMutation.isPending ? (
            <>
              <div className="mb-3 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <p className="text-gray-600">Uploading and parsing CV...</p>
            </>
          ) : (
            <>
              <Upload className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-lg font-medium">Drop your CV here</p>
              <p className="mt-1 text-sm text-gray-500">or click to browse</p>
              <p className="mt-2 text-xs text-gray-400">PDF or DOCX - Max 10MB</p>
            </>
          )}
        </CardContent>
      </Card>
      <input
        id="cv-file-input"
        type="file"
        accept=".pdf,.docx"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {uploadResult && (
        <Card
          className={
            uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error
              ? 'border-red-200 bg-red-50'
              : 'border-green-200 bg-green-50'
          }
        >
          <CardHeader className="pb-2">
            <CardTitle
              className={`flex items-center gap-2 ${
                uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error
                  ? 'text-red-800'
                  : 'text-green-800'
              }`}
            >
              {uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error ? (
                <XCircle className="h-5 w-5" />
              ) : (
                <CheckCircle className="h-5 w-5" />
              )}
              {uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error
                ? 'CV Extraction Failed'
                : 'CV Parsed Successfully'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error) && (
              <div className="mb-3 rounded bg-red-100 p-2 text-sm text-red-800">
                {uploadResult?.cv?.parsing_error || 'No structured data could be extracted from this file.'}
              </div>
            )}

            {uploadResult.parsed.profile_image_url && (
              <div className="mb-3">
                <p className="text-xs text-green-600 mb-1">Profile image extracted</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={uploadResult.parsed.profile_image_url}
                  alt="Extracted profile"
                  className="h-20 w-20 rounded-full border border-green-300 object-cover"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {[
                ['Name', uploadResult.parsed.name || '-'],
                ['Email', uploadResult.parsed.email || '-'],
                ['Phone', uploadResult.parsed.phone || '-'],
                ['Title', uploadResult.parsed.title || '-'],
                ['Education', uploadResult.parsed.education_detail || uploadResult.parsed.education || '-'],
                ['Experience', uploadResult.parsed.years_experience != null ? `${uploadResult.parsed.years_experience} yrs` : '-'],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className={`text-xs ${uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error ? 'text-red-600' : 'text-green-600'}`}>{label}</p>
                  <p className={`font-medium truncate ${uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error ? 'text-red-900' : 'text-green-900'}`}>{value}</p>
                </div>
              ))}
            </div>

            {uploadResult.parsed.summary && (
              <div className="mt-3 rounded bg-green-100 p-3 text-sm text-green-900">
                <p className="text-xs font-medium text-green-600 mb-1">Résumé du profil</p>
                {uploadResult.parsed.summary}
              </div>
            )}

            {uploadResult.parsed.skills && uploadResult.parsed.skills.length > 0 && (
              <div className="mt-3">
                <p className="text-xs text-green-600 mb-1">Skills detected ({uploadResult.parsed.skills.length})</p>
                <div className="flex flex-wrap gap-1">
                  {uploadResult.parsed.skills.slice(0, 12).map((s: string | ParsedSkill, i: number) => (
                    <span key={`${typeof s === 'string' ? s : s.name}-${i}`} className="rounded bg-green-200 px-2 py-0.5 text-xs text-green-800">
                      {formatParsedSkill(s)}
                    </span>
                  ))}
                  {uploadResult.parsed.skills.length > 12 && (
                    <span className="text-xs text-green-600">+{uploadResult.parsed.skills.length - 12} more</span>
                  )}
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between">
              <span className={`text-xs ${uploadResult?.extraction_failed || uploadResult?.cv?.status === 'failed' || uploadResult?.cv?.parsing_error ? 'text-red-500' : 'text-green-500'}`}>
                Extraction: <strong>{uploadResult.parsed.parsed_by === 'regex' ? 'Standard' : 'Avancée'}</strong>
              </span>
              {uploadResult.candidate_id && (
                <Link href={`/candidates/${uploadResult.candidate_id}`}>
                  <Button size="sm" variant="outline" className="border-green-400 text-green-700">
                    <User className="mr-1 h-4 w-4" /> View Candidate Profile
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="flex h-32 items-center justify-center text-gray-400">Loading...</div>
      ) : cvs.length === 0 ? (
        <p className="text-center text-gray-400 py-8">No CVs uploaded yet</p>
      ) : (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Recent Uploads</h2>
          {cvs.map((cv: CV) => (
            <Card key={cv.id} className="hover:shadow-sm transition-shadow">
              <CardContent className="flex items-center gap-4 py-3 px-4">
                <FileText className="h-8 w-8 flex-shrink-0 text-gray-400" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{cv.original_filename}</p>
                  <p className="text-xs text-gray-500">
                    {formatSize(cv.file_size)} - {new Date(cv.created_at).toLocaleDateString()}
                  </p>
                </div>
                <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${STATUS_COLORS[cv.status] || ''}`}>
                  {STATUS_ICONS[cv.status]}
                  {cv.status.charAt(0).toUpperCase() + cv.status.slice(1)}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
