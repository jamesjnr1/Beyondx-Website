// api/contact.js
//
// Receives contact enquiries and post-registration onboarding answers, then
// emails them to BeyondX via Resend.
//
// ESM: this project sets "type": "module" in package.json, so /api files must
// use `export default`, not module.exports.
//
// Required environment variable:
//   RESEND_API_KEY   from resend.com → API Keys
//
// Optional:
//   CONTACT_TO       destination inbox (defaults to beyondx26@gmail.com)
//   CONTACT_FROM     verified sender. Until you verify a domain in Resend, the
//                    shared sender below works for testing.

// Optional:
//   CONTACT_TO        who receives these emails. Comma-separated for several.
//                     Defaults to the address below.
//   CONTACT_REPLY_TO  where replies go. Comma-separated for several.
//   CONTACT_FROM      verified sender, e.g. "BeyondX <noreply@beyondxco.com>".

// Optional archive of inbound messages, read by the admin console.
async function storeMessage(row) {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_KEY
  if (!url || !key) return
  const r = await fetch(`${url}/rest/v1/support_messages`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      category: row.category,
      name: row.name || null,
      email: row.email || null,
      phone: row.phone || null,
      message: row.message,
    }),
  })
  if (!r.ok) console.error('[contact] archive failed', r.status, (await r.text()).slice(0, 200))
}

const SITE = process.env.SITE_URL || 'https://www.beyondxco.com'

const DEFAULT_TO = 'beyondx26@gmail.com'
const DEFAULT_FROM = 'BeyondX <onboarding@resend.dev>'

// Accepts commas, semicolons, spaces or newlines between addresses, and
// ignores anything that is not a plausible email so one typo cannot break the
// whole send.
function addresses(value) {
  return String(value || '')
    .split(/[,;\s]+/)
    .map((a) => a.trim().replace(/^[<"']+|[>"']+$/g, ''))
    .filter((a) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a))
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error('[contact] RESEND_API_KEY is not set')
    return res.status(500).json({ error: 'Email is not configured on the server (RESEND_API_KEY missing).' })
  }

  // Vercel usually parses JSON bodies; fall back for safety.
  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { body = {} }
  }
  const { name, email, phone, message, category } = body || {}

  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'A message is required.' })
  }

  const KINDS = {
    worker_onboarding: ['New Xpert onboarding', 'Onboarding'],
    employer_onboarding: ['New employer onboarding', 'Onboarding'],
    worker_registered: ['New Xpert registered', 'Registration'],
    employer_registered: ['New employer registered', 'Registration'],
    category_request: ['New category request', 'Category request'],
    payment_due: ['Payment due', 'Payment'],
    worker_report: ['Report from an Xpert', 'Report'],
    employer_report: ['Report from an employer', 'Report'],
    worker_support: ['Support request from an Xpert', 'Support'],
    employer_support: ['Support request from an employer', 'Support'],
  }
  const [title, badge] = KINDS[category] || ['New contact request', 'Enquiry']
  const label = `${title} | BeyondX`

  const subject = label

  const rows = [
    ['Name', name],
    ['Email', email],
    ['Phone', phone],
  ].filter(([, v]) => v)

  // Workers register with a phone number, not an email — say so plainly rather
  // than leaving the reader wondering how to reach them.
  const noEmailNote = !email && phone
    ? 'No email on file — use the phone number above to follow up.'
    : ''

  const isSupport = ['worker_support', 'employer_support', 'worker_report', 'employer_report'].includes(category)
  const received = new Date().toLocaleString('en-GB', {
    timeZone: 'Africa/Accra', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })

  const btn = (href, label) =>
    `<a href="${href}" style="display:block;background:#6BAB21;color:#12180E;font-weight:600;font-size:16px;text-align:center;text-decoration:none;padding:15px 24px;border-radius:4px;">${label}</a>`
  const replyButton = email
    ? btn(`mailto:${escapeHtml(email)}`, `Reply to ${escapeHtml(name || 'sender')} &rarr;`)
    : phone
      ? btn(`tel:${escapeHtml(phone)}`, `Call ${escapeHtml(name || phone)} &rarr;`)
      : ''

  const detailRows = rows.map(([k, v]) => {
    const value = k === 'Email'
      ? `<a href="mailto:${escapeHtml(v)}" style="color:#3F7A0A;text-decoration:none;">${escapeHtml(v)}</a>`
      : k === 'Phone'
        ? `<a href="tel:${escapeHtml(v)}" style="color:#3F7A0A;text-decoration:none;">${escapeHtml(v)}</a>`
        : escapeHtml(v)
    return `<tr>
      <td style="padding:6px 0;width:80px;font-size:14px;color:#6B7280;vertical-align:top;">${escapeHtml(k)}</td>
      <td style="padding:6px 0;font-size:15px;color:#12180E;">${value}</td>
    </tr>`
  }).join('')

  const font = "Inter,system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
  const headFont = "Sora,Inter,system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Sora:wght@700&display=swap" rel="stylesheet">
</head><body style="margin:0;padding:0;background:#F6F7F3;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(title)}${name ? ` from ${escapeHtml(name)}` : ''}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F3;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;font-family:${font};color:#12180E;">
        <tr><td style="padding:28px 32px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td><a href="${SITE}"><img src="${SITE}/email/logo.png" width="150" alt="BeyondX" style="display:block;border:0;height:auto;"></a></td>
            <td align="right" style="font-size:14px;font-weight:600;"><a href="${SITE}/admin" style="color:#3F7A0A;text-decoration:none;">Open admin &rarr;</a></td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:20px 32px 0;"><img src="${SITE}/email/header.png" width="536" alt="" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:6px;"></td></tr>
        <tr><td style="padding:28px 32px 0;">
          <h1 style="margin:0;font-family:${headFont};font-size:26px;line-height:1.25;font-weight:700;color:#12180E;">${escapeHtml(title)}</h1>
          <p style="margin:10px 0 0;font-size:13px;color:#6B7280;">${escapeHtml(badge)} &middot; ${escapeHtml(received)}</p>
        </td></tr>
        ${rows.length ? `<tr><td style="padding:18px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detailRows}</table></td></tr>` : ''}
        <tr><td style="padding:18px 32px 0;">
          <div style="font-size:15px;line-height:1.7;color:#374151;white-space:pre-wrap;">${escapeHtml(message)}</div>
          ${noEmailNote ? `<p style="margin:12px 0 0;color:#6B7280;font-size:13px;">${escapeHtml(noEmailNote)}</p>` : ''}
        </td></tr>
        ${replyButton ? `<tr><td style="padding:26px 32px 0;">${replyButton}</td></tr>` : ''}
        <tr><td style="padding:28px 32px 0;font-size:15px;line-height:1.6;color:#4B5563;">
          ${isSupport ? 'This one needs a quick response.<br>' : ''}BeyondX Notifications
        </td></tr>
        <tr><td style="padding:32px 32px 28px;">
          <div style="font-size:12px;line-height:1.7;color:#9CA3AF;text-align:center;">
            Sent automatically from <a href="${SITE}" style="color:#6B7280;">beyondxco.com</a>${email ? '. Replying to this email reaches the sender.' : '. No email was given, so use the phone number above.'}<br>
            BeyondX &middot; Verified Xperts across Greater Accra
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`

  const text = [
    label,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Message:',
    message,
    ...(noEmailNote ? ['', noEmailNote] : []),
  ].join('\n')

  try {
    // Replying should reach the person who signed up when we have their email,
    // then the BeyondX addresses so the team is looped in.
    const replyTo = [
      ...(email ? [String(email).trim()] : []),
      ...addresses(process.env.CONTACT_REPLY_TO),
    ].filter((a, i, all) => all.indexOf(a) === i)

    const to = addresses(process.env.CONTACT_TO).length
      ? addresses(process.env.CONTACT_TO)
      : [DEFAULT_TO]
    const from = process.env.CONTACT_FROM || DEFAULT_FROM

    // Visible in the Vercel function log — the quickest way to confirm which
    // addresses the server actually resolved.
    console.log(`[contact] sending to ${to.length}: ${to.join(', ')} | from: ${from}`)

    if (to.length > 1 && from.includes('resend.dev')) {
      console.warn('[contact] Multiple recipients with the shared resend.dev sender — Resend only delivers to your own account email until CONTACT_FROM uses a verified domain.')
    }

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
        text,
        ...(replyTo.length ? { reply_to: replyTo } : {}),
      }),
    })

    const detail = await r.text()
    if (!r.ok) {
      console.error('[contact] Resend responded', r.status, detail.slice(0, 300))
      // Surface the provider's own reason — without it, a 403 is undiagnosable.
      let reason = ''
      try {
        const parsed = JSON.parse(detail)
        reason = parsed?.message || parsed?.error?.message || ''
      } catch {
        reason = detail.slice(0, 200)
      }
      return res.status(502).json({
        error: `Email provider rejected the message (${r.status}).`,
        reason: reason || undefined,
        hint:
          r.status === 403
            ? 'Resend only delivers to your own account email until you verify a sending domain. Verify a domain and set CONTACT_FROM to an address on it, or send to the address your Resend account is registered with.'
            : undefined,
      })
    }

    // Best effort: also file it so the admin console has a record. A storage
    // failure must never stop the email from being reported as sent.
    await storeMessage({ category: category || 'contact', name, email, phone, message }).catch(() => null)

    return res.status(200).json({
      ok: true,
      recipients: to.length,
      usingSharedSender: from.includes('resend.dev') || undefined,
    })
  } catch (err) {
    console.error('[contact] send failed:', err.message)
    return res.status(500).json({ error: 'Could not send the message. Please try again.' })
  }
}
