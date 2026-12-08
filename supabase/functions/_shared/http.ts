export function jsonResponse(body: unknown, status = 200, origin = '*') {
  const headers = new Headers({
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-region',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  })
  if (origin) headers.set('Access-Control-Allow-Origin', origin)
  if (status === 204 || status === 205 || status === 304) {
    return new Response(null, { status, headers })
  }
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), {
    status,
    headers,
  })
}

export function requestOrigin(request: Request) {
  const origin = request.headers.get('Origin')
  const allowList = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (!origin) return '*'
  const allowedOrigins = allowList.length > 0
    ? allowList
    : ['http://localhost:5173', 'http://127.0.0.1:5173']
  if (allowedOrigins.includes(origin)) return origin
  return ''
}

export function isValidEmail(email: unknown): email is string {
  return typeof email === 'string'
    && email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
}

export function normalizeUsername(username: unknown) {
  return typeof username === 'string' ? username.trim().toLowerCase() : ''
}

export function isValidUsername(username: unknown): username is string {
  const normalized = normalizeUsername(username)
  return /^(?!\d+$)[a-z0-9][a-z0-9._-]{2,49}$/.test(normalized)
}

export function safeError(message: string, status = 400, origin = '*') {
  return jsonResponse({ error: message }, status, origin)
}
