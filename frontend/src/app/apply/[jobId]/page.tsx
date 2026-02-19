'use client'

import { useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2, UploadCloud } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { jobService } from '@/services/job.service'

export default function PublicApplyPage() {
  const params = useParams()
  const jobId = params.jobId as string
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const { data: job, isLoading } = useQuery({
    queryKey: ['public-job', jobId],
    queryFn: () => jobService.getPublic(jobId),
    enabled: !!jobId,
    retry: false,
  })

  const mutation = useMutation({
    mutationFn: () =>
      jobService.applyPublic(jobId, {
        file: file!,
        first_name: firstName || undefined,
        last_name: lastName || undefined,
        email: email || undefined,
        phone: phone || undefined,
      }),
    onSuccess: () => {
      toast.success('Application submitted successfully')
      setFile(null)
      setFirstName('')
      setLastName('')
      setEmail('')
      setPhone('')
    },
    onError: (e: any) => {
      const detail = e?.response?.data?.detail
      let message = 'Failed to submit application'
      if (typeof detail === 'string') message = detail
      else if (Array.isArray(detail)) message = detail.map((x) => x?.msg || JSON.stringify(x)).join(' | ')
      else if (detail && typeof detail === 'object') message = detail.msg || JSON.stringify(detail)
      toast.error(message)
    },
  })

  const canSubmit = useMemo(() => !!file && !mutation.isPending, [file, mutation.isPending])

  if (isLoading) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Loading job...</div>
  }

  if (!job) {
    return <div className="flex h-40 items-center justify-center text-gray-500">Job not found or not active.</div>
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{job.title}</CardTitle>
          <p className="text-sm text-gray-500">
            {job.location ? `${job.location} • ` : ''}{job.employment_type || 'Position'}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="mb-1 font-semibold">Description</h3>
            <p className="text-sm text-gray-700 whitespace-pre-wrap">{job.description}</p>
          </div>
          {job.requirements && (
            <div>
              <h3 className="mb-1 font-semibold">Requirements</h3>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{job.requirements}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Apply Now</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="firstName">First name</Label>
              <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lastName">Last name</Label>
              <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="cvFile">CV (PDF or DOCX)</Label>
            <Input
              id="cvFile"
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file && <p className="text-xs text-gray-500">Selected: {file.name}</p>}
          </div>

          <Button disabled={!canSubmit} onClick={() => mutation.mutate()} className="w-full">
            {mutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <UploadCloud className="mr-2 h-4 w-4" />
                Submit Application
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

