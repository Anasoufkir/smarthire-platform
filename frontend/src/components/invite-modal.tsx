'use client'

import { useState, useCallback, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { X, Copy, Mail, Calendar, MapPin, CheckCheck, Briefcase } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import { jobService } from '@/services/job.service'
import { Candidate } from '@/types'

interface InviteModalProps {
  candidate: Pick<Candidate, 'first_name' | 'last_name' | 'email' | 'current_title'>
  defaultJobTitle?: string
  open: boolean
  onClose: () => void
}

export function InviteModal({ candidate, defaultJobTitle = '', open, onClose }: InviteModalProps) {
  const { user } = useAuth()

  // Pre-fill sender name from logged-in user
  const [selectedJobId, setSelectedJobId] = useState('')
  const [customJobTitle, setCustomJobTitle] = useState(defaultJobTitle)
  const [interviewDate, setInterviewDate] = useState('')
  const [interviewTime, setInterviewTime] = useState('')
  const [locationOrLink, setLocationOrLink] = useState('')
  const [copied, setCopied] = useState(false)

  // Reset when modal opens
  useEffect(() => {
    if (open) {
      setSelectedJobId('')
      setCustomJobTitle(defaultJobTitle)
      setInterviewDate('')
      setInterviewTime('')
      setLocationOrLink('')
      setCopied(false)
    }
  }, [open, defaultJobTitle])

  // Fetch active jobs for the dropdown
  const { data: jobsData } = useQuery({
    queryKey: ['jobs-for-invite'],
    queryFn: () => jobService.list({ page: 1, per_page: 100, status: 'active' }),
    enabled: open,
    staleTime: 60_000,
  })
  const activeJobs = jobsData?.items ?? []

  // Resolve the final job title: selected job > custom input > candidate current title
  const selectedJob = activeJobs.find((j) => j.id === selectedJobId)
  const jobDisplay =
    selectedJob?.title ||
    customJobTitle ||
    candidate.current_title ||
    '[INTITULÉ DU POSTE]'

  const senderDisplay =
    user ? `${user.first_name} ${user.last_name}`.trim() : '[VOTRE NOM]'

  const fullName = `${candidate.first_name} ${candidate.last_name}`.trim()

  const dateStr = interviewDate
    ? new Date(interviewDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : ''
  const dateTime = [dateStr, interviewTime ? `à ${interviewTime}` : ''].filter(Boolean).join(' ')
  const dateDisplay = dateTime || '[DATE ET HEURE À CONFIRMER]'
  const locationDisplay = locationOrLink || '[LIEU / LIEN VISIOCONFÉRENCE]'

  const emailSubject = `Convocation à un entretien – ${jobDisplay}`

  const emailBody = `Madame / Monsieur ${fullName},

Nous avons bien étudié votre candidature au poste de ${jobDisplay} et nous avons le plaisir de vous informer que votre profil a retenu toute notre attention.

Nous vous invitons à un entretien afin de vous rencontrer et d'échanger sur votre parcours et vos motivations.

📅 Date et heure : ${dateDisplay}
📍 Lieu / Lien de visioconférence : ${locationDisplay}

Merci de bien vouloir confirmer votre disponibilité par retour de mail ou en cliquant sur le lien ci-dessus.

Dans l'attente de vous rencontrer, nous vous souhaitons une agréable journée.

Cordialement,
${senderDisplay}
SmartHire – Équipe RH`

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(emailBody).then(() => {
      setCopied(true)
      toast.success('Email copié dans le presse-papier')
      setTimeout(() => setCopied(false), 2500)
    })
  }, [emailBody])

  const handleMailto = useCallback(() => {
    if (!candidate.email) {
      toast.error("Ce candidat n'a pas d'email enregistré")
      return
    }
    const url = `mailto:${candidate.email}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
    window.open(url, '_blank')
  }, [candidate.email, emailSubject, emailBody])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative z-10 mx-4 w-full max-w-2xl rounded-xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="text-lg font-bold">Invitation à un entretien</h2>
            <p className="text-sm text-gray-500">Pour {fullName}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-gray-100">
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6" style={{ maxHeight: '75vh' }}>

          {/* Sender — auto from logged-in user */}
          <div className="flex items-center gap-2 rounded-lg bg-indigo-50 px-4 py-2.5 text-sm text-indigo-700">
            <Mail className="h-4 w-4 shrink-0" />
            <span>Envoyé en tant que <strong>{senderDisplay}</strong></span>
          </div>

          {/* Job selection */}
          <div className="space-y-2">
            <Label htmlFor="jobSelect" className="flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5" /> Poste concerné
            </Label>
            {activeJobs.length > 0 ? (
              <select
                id="jobSelect"
                value={selectedJobId}
                onChange={(e) => {
                  setSelectedJobId(e.target.value)
                  if (e.target.value) setCustomJobTitle('')
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">— Sélectionner un poste actif —</option>
                {activeJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}{job.location ? ` (${job.location})` : ''}
                  </option>
                ))}
              </select>
            ) : null}
            {!selectedJobId && (
              <Input
                value={customJobTitle}
                onChange={(e) => setCustomJobTitle(e.target.value)}
                placeholder={candidate.current_title || 'Ex: Développeur Full Stack Senior'}
              />
            )}
          </div>

          {/* Date + Time */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="iDate" className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> Date de l'entretien
              </Label>
              <Input
                id="iDate"
                type="date"
                value={interviewDate}
                onChange={(e) => setInterviewDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="iTime">Heure</Label>
              <Input
                id="iTime"
                type="time"
                value={interviewTime}
                onChange={(e) => setInterviewTime(e.target.value)}
              />
            </div>
          </div>

          {/* Location / Link */}
          <div className="space-y-1">
            <Label htmlFor="location" className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> Lieu ou lien visioconférence
              <span className="ml-1 text-xs text-gray-400">(adresse physique ou lien Teams / Zoom / Meet)</span>
            </Label>
            <Input
              id="location"
              value={locationOrLink}
              onChange={(e) => setLocationOrLink(e.target.value)}
              placeholder="Ex: 12 Rue de la Paix, Casablanca  —  ou  —  https://meet.google.com/xxx"
            />
          </div>

          {/* Email preview */}
          <div className="rounded-lg border bg-gray-50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Aperçu de l'email</p>
            <p className="mb-0.5 text-xs text-gray-500">
              <span className="font-medium">Objet :</span> {emailSubject}
            </p>
            <p className="mb-2 text-xs text-gray-500">
              <span className="font-medium">À :</span> {candidate.email || '[email non renseigné]'}
            </p>
            <hr className="mb-3" />
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-700">
              {emailBody}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t px-6 py-4">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button variant="outline" onClick={handleCopy} className="gap-2">
            {copied ? <CheckCheck className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copié !' : 'Copier le texte'}
          </Button>
          <Button onClick={handleMailto} disabled={!candidate.email} className="gap-2">
            <Mail className="h-4 w-4" />
            Ouvrir dans la messagerie
          </Button>
        </div>
      </div>
    </div>
  )
}
