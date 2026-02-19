'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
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

export default function NewJobPage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      salary_currency: 'USD',
      salary_public: false,
    },
  })

  const salaryPublic = watch('salary_public')

  const onSubmit = async (data: JobFormData) => {
    setIsLoading(true)
    try {
      const payload = {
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
        skills: [],
      }
      const job = await jobService.create(payload)
      toast.success('Job created as draft!')
      router.push(`/jobs/${job.id}`)
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to create job')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-4">
        <Link href="/jobs">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">New Job</h1>
          <p className="text-gray-600">Create a job posting (saved as draft)</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader><CardTitle>Basic Information</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Job Title *</Label>
              <Input id="title" placeholder="e.g. Senior React Developer" {...register('title')} disabled={isLoading} />
              {errors.title && <p className="text-sm text-red-600">{errors.title.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <textarea
                id="description"
                rows={6}
                placeholder="Describe the role, what the candidate will be working on..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('description')}
                disabled={isLoading}
              />
              {errors.description && <p className="text-sm text-red-600">{errors.description.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="requirements">Requirements</Label>
              <textarea
                id="requirements"
                rows={4}
                placeholder="List the required qualifications and skills..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('requirements')}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="responsibilities">Responsibilities</Label>
              <textarea
                id="responsibilities"
                rows={4}
                placeholder="List the main responsibilities..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('responsibilities')}
                disabled={isLoading}
              />
            </div>
          </CardContent>
        </Card>

        {/* Location & Type */}
        <Card>
          <CardHeader><CardTitle>Location & Type</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input id="location" placeholder="e.g. Paris, France" {...register('location')} disabled={isLoading} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="location_type">Work Mode</Label>
              <select
                id="location_type"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...register('location_type')}
                disabled={isLoading}
              >
                <option value="">Select...</option>
                <option value="on_site">On-site</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="employment_type">Employment Type</Label>
              <select
                id="employment_type"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...register('employment_type')}
                disabled={isLoading}
              >
                <option value="">Select...</option>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="contract">Contract</option>
                <option value="internship">Internship</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="seniority_level">Seniority Level</Label>
              <select
                id="seniority_level"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...register('seniority_level')}
                disabled={isLoading}
              >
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
              <Label htmlFor="min_experience_years">Min Experience (years)</Label>
              <Input
                id="min_experience_years"
                type="number"
                min={0}
                step={0.5}
                placeholder="e.g. 2"
                {...register('min_experience_years')}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="max_experience_years">Max Experience (years)</Label>
              <Input
                id="max_experience_years"
                type="number"
                min={0}
                step={0.5}
                placeholder="e.g. 5"
                {...register('max_experience_years')}
                disabled={isLoading}
              />
            </div>
          </CardContent>
        </Card>

        {/* Salary */}
        <Card>
          <CardHeader><CardTitle>Salary (optional)</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="salary_min">Minimum Salary</Label>
              <Input
                id="salary_min"
                type="number"
                min={0}
                placeholder="e.g. 50000"
                {...register('salary_min')}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="salary_max">Maximum Salary</Label>
              <Input
                id="salary_max"
                type="number"
                min={0}
                placeholder="e.g. 80000"
                {...register('salary_max')}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="salary_currency">Currency</Label>
              <select
                id="salary_currency"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...register('salary_currency')}
                disabled={isLoading}
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="MAD">MAD</option>
              </select>
            </div>

            <div className="col-span-full flex items-center gap-2">
              <input
                id="salary_public"
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300"
                {...register('salary_public')}
                disabled={isLoading}
              />
              <Label htmlFor="salary_public" className="font-normal cursor-pointer">
                Show salary publicly
              </Label>
            </div>
          </CardContent>
        </Card>

        {/* Submit */}
        <div className="flex gap-3">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save as Draft
          </Button>
          <Link href="/jobs">
            <Button type="button" variant="outline" disabled={isLoading}>
              Cancel
            </Button>
          </Link>
        </div>
      </form>
    </div>
  )
}
