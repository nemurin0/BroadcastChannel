export const PAGE_INDEX_KV_KEY = 'page-index:public'

export interface CloudflareKvLike {
  get: (key: string, type?: 'text' | 'json') => Promise<unknown>
}

export interface CloudflareAssetsLike {
  fetch: (input: Request | URL | string) => Promise<Response>
}

export interface CloudflareRuntimeEnv {
  PAGE_INDEX_KV?: CloudflareKvLike
  SESSION?: CloudflareKvLike
  ASSETS?: CloudflareAssetsLike
}

export interface PageIndexPayload {
  version?: number
  tz?: string
  updated_at?: string
  source?: string
  total_posts?: number
  total_pages?: number
  latest_id?: number
  cursors: number[]
  months?: Record<string, number>
  days?: Record<string, number>
}

export interface ResolvePageIndexOptions {
  url: URL
  runtimeEnv?: CloudflareRuntimeEnv | null
  fetchImpl?: (input: string) => Promise<Response>
}

const COMMON_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json; charset=utf-8',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'X-Content-Type-Options': 'nosniff',
}

export function getKvNamespace(runtimeEnv?: CloudflareRuntimeEnv | null): CloudflareKvLike | null {
  return runtimeEnv?.PAGE_INDEX_KV ?? runtimeEnv?.SESSION ?? null
}

export function parseValidPageIndex(raw: unknown): PageIndexPayload | null {
  if (raw === null || raw === undefined)
    return null

  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    }
    catch {
      return null
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    return null

  const candidate = parsed as Partial<PageIndexPayload>
  if (!Array.isArray(candidate.cursors) || candidate.cursors.length === 0)
    return null

  return candidate as PageIndexPayload
}

function buildJsonResponse(body: string, source: 'kv' | 'static'): Response {
  const cacheControl = source === 'kv'
    ? 'public, max-age=15, s-maxage=30, stale-while-revalidate=60'
    : 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600'

  return new Response(body, {
    status: 200,
    headers: {
      ...COMMON_HEADERS,
      'Cache-Control': cacheControl,
      'X-Page-Index-Source': source,
    },
  })
}

async function readFromKv(runtimeEnv?: CloudflareRuntimeEnv | null): Promise<string | null> {
  const kv = getKvNamespace(runtimeEnv)
  if (!kv)
    return null

  try {
    const raw = await kv.get(PAGE_INDEX_KV_KEY, 'text')
    const parsed = parseValidPageIndex(raw)
    if (!parsed)
      return null

    if (typeof raw === 'string' && parsed.source === 'kv')
      return raw

    return JSON.stringify({ ...parsed, source: 'kv' })
  }
  catch {
    return null
  }
}

async function readFromStaticFallback(
  url: URL,
  runtimeEnv?: CloudflareRuntimeEnv | null,
  fetchImpl: (input: string) => Promise<Response> = input => fetch(input),
): Promise<string | null> {
  const staticUrl = new URL('/page-index.json', url.origin)

  try {
    const response = runtimeEnv?.ASSETS
      ? await runtimeEnv.ASSETS.fetch(staticUrl)
      : await fetchImpl(staticUrl.toString())

    if (!response.ok)
      return null

    const raw = await response.text()
    const parsed = parseValidPageIndex(raw)
    if (!parsed)
      return null

    if (parsed.source === 'static')
      return raw

    return JSON.stringify({ ...parsed, source: 'static' })
  }
  catch {
    return null
  }
}

export async function resolvePageIndexResponse({
  url,
  runtimeEnv,
  fetchImpl,
}: ResolvePageIndexOptions): Promise<Response> {
  const kvBody = await readFromKv(runtimeEnv)
  if (kvBody)
    return buildJsonResponse(kvBody, 'kv')

  const staticBody = await readFromStaticFallback(url, runtimeEnv, fetchImpl)
  if (staticBody)
    return buildJsonResponse(staticBody, 'static')

  return Response.json(
    { error: 'page_index_unavailable' },
    {
      status: 503,
      headers: {
        ...COMMON_HEADERS,
        'Cache-Control': 'no-store',
      },
    },
  )
}
