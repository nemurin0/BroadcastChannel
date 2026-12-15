import { defineCachedFunction } from 'ocache'
import { getTelegramHost } from './env'

const CHANNEL_RE = /^[a-z0-9_]{3,64}$/i
const ID_RE = /^\d{1,12}$/

const DEFAULT_HOSTS = ['telegram.me', 't.me', 'telegram.dog'] as const
const ALLOWED_TELEGRAM_HOSTS = new Set<string>(DEFAULT_HOSTS)
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

const MAX_REDIRECTS = 2
const PER_REQUEST_TIMEOUT_MS = 4000
const TOTAL_TIMEOUT_MS = 8500
const MAX_DATETIME_LENGTH = 64

const EMBED_TIME_RE = /tgme_widget_message_date[\s\S]{0,1500}?<time[^>]+datetime=["']([^"']+)["']/i
const ANY_TIME_RE = /<time[^>]+datetime=["']([^"']+)["']/i

const FETCH_HEADERS: Record<string, string> = {
  'Accept': 'text/html,application/xhtml+xml',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export interface FwdTimeLookupResult {
  datetime: string | null
  status: 'ok' | 'not_found' | 'upstream_error'
}

export interface FetchFwdTimeOptions {
  fetchImpl?: FetchLike
  hosts?: string[]
  perRequestTimeoutMs?: number
  totalTimeoutMs?: number
}

export function isValidChannel(channel: string): boolean {
  return CHANNEL_RE.test(channel)
}

export function isValidPostId(id: string): boolean {
  return ID_RE.test(id)
}

export function isValidDatetime(value: string): boolean {
  if (!value || value.length > MAX_DATETIME_LENGTH) {
    return false
  }
  return !Number.isNaN(Date.parse(value))
}

export function getFwdTimeHosts(env: Record<string, string | undefined> = {}): string[] {
  const configured = getTelegramHost(env).trim().toLowerCase()
  const ordered = configured && ALLOWED_TELEGRAM_HOSTS.has(configured)
    ? [configured, ...DEFAULT_HOSTS]
    : [...DEFAULT_HOSTS]

  return [...new Set(ordered)]
}

export function extractEmbedDatetime(html: string): string | null {
  const match = html.match(EMBED_TIME_RE) ?? html.match(ANY_TIME_RE)
  const candidate = match?.[1]?.trim() ?? ''
  return isValidDatetime(candidate) ? candidate : null
}

export function extractPreviewDatetime(html: string, channel: string, id: string): string | null {
  if (!isValidChannel(channel) || !isValidPostId(id)) {
    return null
  }
  const postTimeRe = new RegExp(
    `data-post=["']${channel}/${id}["'][\\s\\S]{0,6000}?<time[^>]+datetime=["']([^"']+)["']`,
    'i',
  )
  const match = html.match(postTimeRe)
  const candidate = match?.[1]?.trim() ?? ''
  return isValidDatetime(candidate) ? candidate : null
}

export function isAllowedFwdTimeRequest(request: Request, url: URL): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase()
  if (fetchSite === 'cross-site') {
    return false
  }

  const origin = request.headers.get('origin')?.trim()
  if (origin && origin !== 'null') {
    try {
      const originUrl = new URL(origin)
      const forwardedHost = request.headers.get('x-forwarded-host')?.split(',', 1)[0]?.trim()
      const expectedHost = (forwardedHost || request.headers.get('host')?.trim() || url.host).toLowerCase()
      if (originUrl.host.toLowerCase() !== expectedHost) {
        return false
      }
    }
    catch {
      return false
    }
  }

  return true
}

function isAllowedTelegramUrl(target: URL): boolean {
  return target.protocol === 'https:' && ALLOWED_TELEGRAM_HOSTS.has(target.hostname.toLowerCase())
}

function cancelResponseBody(response: Response): void {
  response.body?.cancel().catch(() => {})
}

async function fetchTelegramHtmlWithTimeout(
  initialUrl: string,
  timeoutMs: number,
  fetchImpl: FetchLike,
): Promise<{ ok: boolean, html: string | null }> {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort()
  }, timeoutMs)

  try {
    let currentUrl = new URL(initialUrl)

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isAllowedTelegramUrl(currentUrl)) {
        return { ok: false, html: null }
      }

      const response = await fetchImpl(currentUrl.toString(), {
        headers: FETCH_HEADERS,
        redirect: 'manual',
        signal: controller.signal,
      })

      if (REDIRECT_STATUSES.has(response.status)) {
        const location = response.headers.get('location')
        cancelResponseBody(response)
        if (!location || hop === MAX_REDIRECTS) {
          return { ok: false, html: null }
        }
        try {
          currentUrl = new URL(location, currentUrl)
        }
        catch {
          return { ok: false, html: null }
        }
        continue
      }

      if (!response.ok) {
        cancelResponseBody(response)
        return { ok: response.status === 404, html: null }
      }

      const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
      if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        cancelResponseBody(response)
        return { ok: false, html: null }
      }

      return { ok: true, html: await response.text() }
    }

    return { ok: false, html: null }
  }
  catch {
    return { ok: false, html: null }
  }
  finally {
    clearTimeout(timer)
  }
}

export async function fetchOriginalDatetime(
  channel: string,
  id: string,
  options: FetchFwdTimeOptions = {},
): Promise<FwdTimeLookupResult> {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init))
  const hosts = options.hosts ?? getFwdTimeHosts(import.meta.env)
  const perRequestTimeoutMs = options.perRequestTimeoutMs ?? PER_REQUEST_TIMEOUT_MS
  const totalTimeoutMs = options.totalTimeoutMs ?? TOTAL_TIMEOUT_MS
  const deadline = Date.now() + totalTimeoutMs
  let sawValidResponse = false

  // 1. 优先请求单条消息嵌入页（与 BroadcastChannel 原生方式一致）
  for (const host of hosts) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      break
    }

    const result = await fetchTelegramHtmlWithTimeout(
      `https://${host}/${channel}/${id}?embed=1&mode=tme`,
      Math.min(perRequestTimeoutMs, remaining),
      fetchImpl,
    )
    if (result.ok) {
      sawValidResponse = true
    }
    if (result.html) {
      const datetime = extractEmbedDatetime(result.html)
      if (datetime) {
        return { datetime, status: 'ok' }
      }
    }
  }

  // 2. 兜底：从频道公开预览流定位精确 data-post 节点
  for (const host of hosts) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      break
    }

    const result = await fetchTelegramHtmlWithTimeout(
      `https://${host}/s/${channel}/${id}`,
      Math.min(perRequestTimeoutMs, remaining),
      fetchImpl,
    )
    if (result.ok) {
      sawValidResponse = true
    }
    if (result.html) {
      const datetime = extractPreviewDatetime(result.html, channel, id)
      if (datetime) {
        return { datetime, status: 'ok' }
      }
    }
  }

  return {
    datetime: null,
    status: sawValidResponse ? 'not_found' : 'upstream_error',
  }
}

const loadCachedOriginalDatetime = defineCachedFunction(
  async ({ channel, id }: { channel: string, id: string }) => {
    const result = await fetchOriginalDatetime(channel, id)
    if (result.status === 'upstream_error') {
      throw new Error('Upstream Telegram fetch failed')
    }
    return result
  },
  {
    name: 'fwd-time',
    maxAge: 60 * 5,
    // Match telegram-html cache config: avoid detached SWR refreshes on Cloudflare Workers.
    swr: false,
    getKey: ({ channel, id }) => `${channel.toLowerCase()}/${id}`,
  },
)

export async function lookupOriginalDatetime(channel: string, id: string): Promise<FwdTimeLookupResult> {
  try {
    return await loadCachedOriginalDatetime({ channel, id })
  }
  catch {
    return { datetime: null, status: 'upstream_error' }
  }
}

export async function createFwdTimeResponse(
  request: Request,
  url: URL,
  lookup: (channel: string, id: string) => Promise<FwdTimeLookupResult> = lookupOriginalDatetime,
): Promise<Response> {
  if (!isAllowedFwdTimeRequest(request, url)) {
    return Response.json(
      { datetime: null, error: 'forbidden' },
      {
        status: 403,
        headers: {
          ...SECURITY_HEADERS,
          'Cache-Control': 'no-store',
        },
      },
    )
  }

  const channel = (url.searchParams.get('channel') || '').trim()
  const id = (url.searchParams.get('id') || '').trim()

  if (!isValidChannel(channel) || !isValidPostId(id)) {
    return Response.json(
      { datetime: null, error: 'invalid_params' },
      {
        status: 400,
        headers: {
          ...SECURITY_HEADERS,
          'Cache-Control': 'no-store',
        },
      },
    )
  }

  const result = await lookup(channel, id)
  const cacheControl = result.datetime
    ? 'public, max-age=86400, s-maxage=604800'
    : result.status === 'not_found'
      ? 'public, max-age=60, s-maxage=60'
      : 'no-store'

  return Response.json(
    { datetime: result.datetime },
    {
      headers: {
        ...SECURITY_HEADERS,
        'Cache-Control': cacheControl,
      },
    },
  )
}
