import { Readable } from 'node:stream'

export async function request(url, { params, headers, json, timeout = 10000, stream = false, streamContentType } = {}) {
  const target = new URL(url)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value == null) continue
    for (const item of Array.isArray(value) ? value : [value]) {
      target.searchParams.append(key, item)
    }
  }

  const requestHeaders = new Headers(headers)
  if (json !== undefined) requestHeaders.set('Content-Type', 'application/json')
  const response = await fetch(target, {
    method: json === undefined ? 'GET' : 'POST',
    headers: requestHeaders,
    body: JSON.stringify(json),
    signal: timeout ? AbortSignal.timeout(timeout) : undefined
  })

  const contentType = response.headers.get('content-type')?.split(';')[0]
  if (!response.ok || (streamContentType && contentType !== streamContentType)) {
    const body = await response.json().catch(() => null)
    throw Object.assign(new Error(response.ok ? 'Unexpected response content type' : 'HTTP request failed with status ' + response.status), {
      status: response.status,
      body,
      unexpectedContentType: response.ok
    })
  }
  if (stream) return response.body ? Readable.fromWeb(response.body) : null

  const text = await response.text()
  return text ? JSON.parse(text) : null
}
