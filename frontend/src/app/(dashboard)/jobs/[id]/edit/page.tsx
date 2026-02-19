'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { toast } from 'sonner'
import { ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { jobService } from '@/services/job.service'

const jobSchema = z.object({
  title: z.string().min(2, 'Title must be at least 2 characters'),
  description: z.string().min(20, 'Description must be at least 20 characters'),
  requirements: z.string().optional(),
  responsibilities: z.string().optional(),
  location: z.string().optional(),
  location_type: z.enum(['on_site', 'remote', 'hybrid']).optional(),
  employment_type: z.enum(['full_time', 'part_time', 'contract', 'internship']).optional(),
  seniority_level: z.string().optional(),
  min_experience_years: z.coerce.number().min(0).optional().or(z.literal('')),
  max_experience_years: z.coerce.number().min(0).optional().or(z.literal('')),
  salary_min: z.coerce.number().min(0).optional().or(z.literal('')),
  salary_max: z.coerce.number().min(0).optional().or(z.literal('')),
  salary_currency: z.string().default('USD'),
  salary_public: z.boolean().default(false),
})

type JobFormData = z.infer<typeof jobSchema>

export default function EditJobPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const jobId = params.id as string
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { data: job, isLoading } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => jobService.get(jobId),
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
  })

  useEffect(() => {
    if (job) {
      reset({
        title: job.title,
        description: job.description,
        requirements: job.requirements ?? '',
        responsibilities: job.responsibilities ?? '',
        location: job.location ?? '',
        location_type: (job.location_type as any) ?? undefined,
        employment_type: (job.employment_type as any) ?? undefined,
        seniority_level: job.seniority_level ?? '',
        min_experience_years: job.min_experience_years ?? '',
        max_experience_years: job.max_experience_years ?? '',
        salary_min: job.salary_min ?? '',
        salary_max: job.salary_max ?? '',
        salary_currency: job.salary_currency ?? 'USD',
        salary_public: job.salary_public,
      })
    }
  }, [job, reset])

  const onSubmit = async (data: JobFormData) => {
    setIsSubmitting(true)
    try {
      await jobService.update(jobId, {
        title: data.title,
        description: data.description,
        requirements: data.requirements || undefined,
        responsibilities: data.responsibilities || undefined,
        location: data.location || undefined,
        location_type: data.location_type || undefined,
        employment_type: data.employment_type || undefined,
        seniority_level: data.seniority_level || undefined,
        min_experience_years: data.min_experience_years !== '' ? Number(data.min_experience_years) : undefined,
        max_experience_years: data.max_experience_years !== '' ? Number(data.max_experience_years) : undefined,
        salary_min: data.salary_min !== '' ? Number(data.salary_min) : undefined,
        salary_max: data.salary_max !== '' ? Number(data.salary_max) : undefined,
        salary_currency: data.salary_currency,
        salary_public: data.salary_public,
      })
      queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job updated!')
      router.push(`/jobs/${jobId}`)
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to update job')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) return <div className="flex h-40 items-center justify-center text-gray-500">Loading...</div>
  if (!job) return <div className="text-center text-gray-500">Job not found</div>

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-4">
        <Link href={`/jobs/${jobId}`}>
          <Button variant="ghost" size="sm"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">Edit Job</h1>
          <p className="text-gray-600">{job.title}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Basic Information</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Job Title *</Label>
              <Input id="title" {...register('title')} disabled={isSubmitting} />
              {errors.title && <p className="text-sm text-red-600">{errors.title.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <textarea id="description" rows={6} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" {...register('description')} disabled={isSubmitting} />
              {errors.description && <p className="text-sm text-red-600">{errors.description.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="requirements">Requirements</Label>
              <textarea id="requirements" rows={4} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" {...register('requirements')} disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="responsibilities">Responsibilities</Label>
              <textarea id="responsibilities" rows={4} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" {...register('responsibilities')} disabled={isSubmitting} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Location & Type</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Location</Label>
              <Input {...register('location')} disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
              <Label>Work Mode</Label>
              <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('location_type')} disabled={isSubmitting}>
                <option value="">Select...</option>
                <option value="on_site">On-site</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Employment Type</Label>
              <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('employment_type')} disabled={isSubmitting}>
                <option value="">Select...</option>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="contract">Contract</option>
                <option value="internship">Internship</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Seniority</Label>
              <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('seniority_level')} disabled={isSubmitting}>
                <option value="">Select...</option>
                <option value="intern">Intern</option>
                <option value="junior">Junior</option>
                <option value="mid">Mid-level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Min Experience (yrs)</Label>
              <Input type="number" min={0} step={0.5} {...register('min_experience_years')} disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
              <Label>Max Experience (yrs)</Label>
              <Input type="number" min={0} step={0.5} {...register('max_experience_years')} disabled={isSubmitting} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Salary</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Min Salary</Label>
              <Input type="number" min={0} {...register('salary_min')} disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
              <Label>Max Salary</Label>
              <Input type="number" min={0} {...register('salary_max')} disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
              <Label>Currency</Label>
              <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('salary_currency')} disabled={isSubmitting}>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
            <div className="col-span-full flex items-center gap-2">
              <input id="salary_public" type="checkbox" className="h-4 w-4 rounded border-gray-300" {...register('salary_public')} disabled={isSubmitting} />
              <Label htmlFor="salary_public" className="font-normal cursor-pointer">Show salary publicly</Label>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
          <Link href={`/jobs/${jobId}`}>
            <Button type="button" variant="outline" disabled={isSubmitting}>Cancel</Button>
          </Link>
        </div>
      </form>
    </div>
  )
}
