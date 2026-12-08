export function jsonResponse(body: unknown, status = 200, origin = '*') {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  })
  if (origin) headers.set('Access-Control-Allow-Origin', origin)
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

export function safeError(message: string, status = 400, origin = '*') {
  return jsonResponse({ error: message }, status, origin)
}
