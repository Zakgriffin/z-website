// The site's backend: the contact form posts here (POST /api/contact, the form's fields:
// `email`, the sender's, and `message`), and it's mailed to me (MAIL_TO) through Email
// Routing (the MAIL binding, wrangler.jsonc), from FROM, with the sender as Reply-To.
interface Env {
  MAIL: SendEmail
  MAIL_TO: string
}

// the address the mail comes from: any address on the domain (Email Routing must be on for it)
const FROM = 'site@zakgriffin.com'
const MAX_MESSAGE = 5000
// one address, no spaces or angle brackets
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== '/api/contact') return new Response('Not found', { status: 404 })
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })

    const form = await request.formData()
    const email = String(form.get('email') ?? '').trim()
    const message = String(form.get('message') ?? '').trim()
    if (!EMAIL.test(email)) return new Response('Bad email', { status: 400 })
    if (!message || message.length > MAX_MESSAGE) return new Response('Bad message', { status: 400 })

    try {
      await env.MAIL.send({
        from: { name: 'zakgriffin.com', email: FROM },
        to: env.MAIL_TO,
        replyTo: email,
        subject: `Message from ${email}`,
        text: `${message}\n\n— ${email}, via zakgriffin.com`,
      })
    } catch (e) {
      console.error('send failed', e)
      return new Response('Send failed', { status: 502 })
    }
    return Response.json({ ok: true })
  },
}
