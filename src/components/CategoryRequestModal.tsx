import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, X } from 'lucide-react'
import { contact } from '../lib/api'

const field =
  'w-full rounded-xl border border-ink-900/15 bg-white px-4 py-3 text-sm text-ink-900 placeholder:text-ink-700/50 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20'

/** "Need a category not listed?" form. Sends to /api/contact, which emails
 *  BeyondX and archives the enquiry for the admin console. */
export default function CategoryRequestModal({ onClose }: { onClose: () => void }) {
  const [categoryName, setCategoryName] = useState('')
  const [details, setDetails] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!categoryName.trim()) return setError('Tell us which kind of Xpert you need.')
    if (!phone.trim() && !email.trim()) return setError('Add a phone number or email so a coordinator can reach you.')
    setBusy(true)
    try {
      await contact.send({
        category: 'category_request',
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        message: `Category requested: ${categoryName.trim()}${details.trim() ? `\n\nDetails: ${details.trim()}` : ''}`,
      })
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-ink-900/60 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="cat-req-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-cream-50 p-6 shadow-2xl sm:rounded-3xl sm:p-8">
        {!sent && (
          <div className="flex items-start justify-between gap-4">
            <h2 id="cat-req-title" className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">
              Request a new category
            </h2>
            <button type="button" onClick={onClose} aria-label="Close"
              className="rounded-full p-2 text-ink-700 hover:bg-ink-900/5"><X size={18} /></button>
          </div>
        )}

        {sent ? (
          <div className="relative px-2 py-8 text-center sm:py-12">
            <button type="button" onClick={onClose} aria-label="Close"
              className="absolute right-0 top-0 rounded-full p-2 text-ink-700 hover:bg-ink-900/5"><X size={18} /></button>
            <img src="/email/header.png" alt="" width={600} height={240} className="mx-auto mb-6 h-auto w-full max-w-md" />
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-forest-500 shadow-lg shadow-forest-500/30">
              <Check size={40} strokeWidth={3} className="text-white" aria-hidden="true" />
            </span>
            <h2 id="cat-req-title" className="mt-7 font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">
              You&rsquo;re all set!
            </h2>
            <p className="mt-3 text-sm font-semibold uppercase tracking-wide text-ink-900 sm:text-base">
              Thank you for sharing your requirement
            </p>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-700/60">
              A BeyondX coordinator will contact you shortly to talk through the kind of Xpert you need, then start sourcing and vetting for it.
            </p>
            <button type="button" onClick={onClose}
              className="mt-8 rounded-md bg-ink-900 px-8 py-3 text-sm font-semibold text-cream-50 hover:bg-ink-900/90">Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <p className="text-sm leading-relaxed text-ink-700/80">
              Tell us what you need. Our coordinators source and vet Xperts for new categories on request.
            </p>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-900">What kind of Xpert do you need?</span>
              <input ref={first} className={field} value={categoryName} onChange={(e) => setCategoryName(e.target.value)}
                placeholder="e.g. Tailor, Photographer, Tiler" maxLength={120} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-900">Details <span className="font-normal text-ink-700/60">(optional)</span></span>
              <textarea className={`${field} min-h-[96px] resize-y`} value={details} onChange={(e) => setDetails(e.target.value)}
                placeholder="What is the job, where, and when?" maxLength={1000} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-900">Your name</span>
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink-900">Phone</span>
                <input className={field} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="024 000 0000" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink-900">Email</span>
                <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </label>
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={busy}
              className="w-full rounded-md bg-forest-500 px-6 py-3.5 text-sm font-semibold text-ink-900 transition hover:bg-forest-400 disabled:opacity-60">
              {busy ? 'Sending…' : 'Send request'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
