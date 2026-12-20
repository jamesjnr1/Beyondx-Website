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

  const detailRows = rows.map(([k, v]) => {
    const value = k === 'Email'
      ? `<a href="mailto:${escapeHtml(v)}" style="color:#3F7A0A;text-decoration:none;">${escapeHtml(v)}</a>`
      : k === 'Phone'
        ? `<a href="tel:${escapeHtml(v)}" style="color:#3F7A0A;text-decoration:none;">${escapeHtml(v)}</a>`
        : escapeHtml(v)
    return `<tr>
      <td style="padding:10px 0;width:96px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6B7280;vertical-align:top;border-bottom:1px solid #EEF0EA;">${escapeHtml(k)}</td>
      <td style="padding:10px 0;font-size:15px;color:#12180E;border-bottom:1px solid #EEF0EA;">${value}</td>
    </tr>`
  }).join('')

  const replyButton = email
    ? `<a href="mailto:${escapeHtml(email)}" style="display:inline-block;background:#6BAB21;color:#12180E;font-weight:600;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:999px;">Reply to ${escapeHtml(name || 'sender')}</a>`
    : phone
      ? `<a href="tel:${escapeHtml(phone)}" style="display:inline-block;background:#6BAB21;color:#12180E;font-weight:600;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:999px;">Call ${escapeHtml(name || phone)}</a>`
      : ''

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#F3F4EF;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(title)}${name ? ` from ${escapeHtml(name)}` : ''}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4EF;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;font-family:system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#12180E;">
        <tr><td style="background:#12180E;padding:22px 32px;">
          <span style="font-size:22px;font-weight:800;letter-spacing:-.01em;color:#FFFFFF;">Beyond<span style="color:#6BAB21;">X</span></span>
          <span style="float:right;font-size:12px;color:#A8B39A;line-height:30px;">${escapeHtml(received)}</span>
        </td></tr>
        <tr><td style="padding:32px 32px 8px;">
          <span style="display:inline-block;background:#EAF5D9;color:#3F7A0A;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:5px 12px;border-radius:999px;">${escapeHtml(badge)}</span>
          <h1 style="margin:14px 0 0;font-size:24px;line-height:1.25;color:#12180E;">${escapeHtml(title)}</h1>
        </td></tr>
        ${rows.length ? `<tr><td style="padding:12px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #EEF0EA;">${detailRows}</table></td></tr>` : ''}
        <tr><td style="padding:24px 32px 8px;">
          <div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6B7280;margin-bottom:8px;">Message</div>
          <div style="background:#F7F8F4;border-left:3px solid #6BAB21;border-radius:8px;padding:16px 18px;font-size:15px;line-height:1.65;white-space:pre-wrap;">${escapeHtml(message)}</div>
          ${noEmailNote ? `<p style="margin:14px 0 0;color:#6B7280;font-size:13px;">${escapeHtml(noEmailNote)}</p>` : ''}
        </td></tr>
        ${replyButton ? `<tr><td style="padding:20px 32px 8px;">${replyButton}</td></tr>` : ''}
        <tr><td style="padding:28px 32px 30px;">
          <div style="border-top:1px solid #EEF0EA;padding-top:18px;font-size:12px;line-height:1.6;color:#6B7280;">
            ${isSupport ? 'This needs a prompt response from the BeyondX team. ' : ''}Sent automatically from <a href="${SITE}" style="color:#6B7280;">beyondxco.com</a>. Replying to this email reaches the sender${email ? '' : ' only if they gave an email, otherwise use the phone number above'}.<br>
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
