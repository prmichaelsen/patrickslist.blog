/** JSON response helpers shared by the /api/* handlers. */

export function json(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const h = new Headers(extraHeaders)
  h.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(data), { status, headers: h })
}

export function err(message: string, status: number): Response {
  return json({ error: message }, status)
}
