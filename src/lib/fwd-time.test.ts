import type { FetchLike } from './fwd-time'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createFwdTimeResponse,
  extractEmbedDatetime,
  extractPreviewDatetime,
  fetchOriginalDatetime,
  getFwdTimeHosts,
  isAllowedFwdTimeRequest,
  isValidChannel,
  isValidPostId,
} from './fwd-time'

describe('fwd-time parameter validation and parsing', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('validates Telegram channel names and numeric message IDs', () => {
    expect(isValidChannel('telegram_news')).toBe(true)
    expect(isValidChannel('ab')).toBe(false)
    expect(isValidChannel('bad-channel')).toBe(false)
    expect(isValidChannel('../etc')).toBe(false)

    expect(isValidPostId('12345')).toBe(true)
    expect(isValidPostId('')).toBe(false)
    expect(isValidPostId('123abc')).toBe(false)
    expect(isValidPostId('1234567890123')).toBe(false)
  })

  it('prioritizes whitelisted TELEGRAM_HOST and ignores untrusted hosts', () => {
    vi.stubEnv('TELEGRAM_HOST', 'telegram.dog')
    expect(getFwdTimeHosts()).toEqual(['telegram.dog', 'telegram.me', 't.me'])

    vi.stubEnv('TELEGRAM_HOST', 'evil.example')
    expect(getFwdTimeHosts()).toEqual(['telegram.me', 't.me', 'telegram.dog'])
  })

  it('extracts valid ISO datetime from embed HTML and rejects invalid values', () => {
    const html = '<a class="tgme_widget_message_date"><time datetime="2025-11-20T12:34:56+00:00">Nov 20</time></a>'
    expect(extractEmbedDatetime(html)).toBe('2025-11-20T12:34:56+00:00')

    const fallbackHtml = '<div><time datetime="2025-10-01T08:00:00Z">Oct 1</time></div>'
    expect(extractEmbedDatetime(fallbackHtml)).toBe('2025-10-01T08:00:00Z')

    const invalidHtml = '<time datetime="not-a-date">bad</time>'
    expect(extractEmbedDatetime(invalidHtml)).toBeNull()
  })

  it('extracts matching post datetime from channel preview stream HTML', () => {
    const html = [
      '<div data-post="demo_ch/100"><time datetime="2025-01-01T00:00:00Z"></time></div>',
      '<div data-post="demo_ch/101"><time datetime="2025-01-02T09:15:00Z"></time></div>',
    ].join('')

    expect(extractPreviewDatetime(html, 'demo_ch', '101')).toBe('2025-01-02T09:15:00Z')
    expect(extractPreviewDatetime(html, 'demo_ch', '999')).toBeNull()
  })
})

describe('fwd-time request security and upstream hardening', () => {
  it('blocks cross-site browser requests and mismatched Origin headers', () => {
    const url = new URL('https://blog.example/api/fwd-time?channel=demo_ch&id=42')

    const sameOriginReq = new Request(url, {
      headers: { 'Sec-Fetch-Site': 'same-origin' },
    })
    expect(isAllowedFwdTimeRequest(sameOriginReq, url)).toBe(true)

    const directNavReq = new Request(url, {
      headers: { 'Sec-Fetch-Site': 'none' },
    })
    expect(isAllowedFwdTimeRequest(directNavReq, url)).toBe(true)

    const crossSiteReq = new Request(url, {
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(isAllowedFwdTimeRequest(crossSiteReq, url)).toBe(false)

    const badOriginReq = new Request(url, {
      headers: { Origin: 'https://attacker.example' },
    })
    expect(isAllowedFwdTimeRequest(badOriginReq, url)).toBe(false)

    const proxiedReq = new Request(new URL('http://127.0.0.1:4321/api/fwd-time?channel=demo_ch&id=42'), {
      headers: {
        'Origin': 'https://blog.example',
        'X-Forwarded-Host': 'blog.example',
      },
    })
    expect(isAllowedFwdTimeRequest(proxiedReq, new URL('http://127.0.0.1:4321/api/fwd-time'))).toBe(true)
  })

  it('rejects redirects to non-Telegram domains and falls back to preview stream', async () => {
    const fetchMock = vi.fn<FetchLike>()
      .mockResolvedValueOnce(new Response(null, {
        status: 302,
        headers: { Location: 'https://evil.example/steal' },
      }))
      .mockResolvedValueOnce(new Response(
        '<div data-post="demo_ch/42"><time datetime="2025-05-06T07:08:09Z"></time></div>',
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      ))

    const result = await fetchOriginalDatetime('demo_ch', '42', {
      fetchImpl: fetchMock,
      hosts: ['t.me'],
      perRequestTimeoutMs: 1000,
      totalTimeoutMs: 3000,
    })

    expect(result).toEqual({
      datetime: '2025-05-06T07:08:09Z',
      status: 'ok',
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://t.me/demo_ch/42?embed=1&mode=tme',
      expect.objectContaining({ redirect: 'manual' }),
    )
  })

  it('aborts hung upstream requests and reports upstream_error without hanging', async () => {
    const fetchMock = vi.fn<FetchLike>((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'))
      })
    }))

    const startedAt = Date.now()
    const result = await fetchOriginalDatetime('demo_ch', '42', {
      fetchImpl: fetchMock,
      hosts: ['t.me'],
      perRequestTimeoutMs: 40,
      totalTimeoutMs: 150,
    })

    expect(fetchMock).toHaveBeenCalled()
    expect(result).toEqual({ datetime: null, status: 'upstream_error' })
    expect(Date.now() - startedAt).toBeLessThan(1000)
  })

  it('returns appropriate status codes, cache headers, and security headers', async () => {
    const url = new URL('https://blog.example/api/fwd-time?channel=demo_ch&id=42')

    const forbidden = await createFwdTimeResponse(
      new Request(url, { headers: { 'Sec-Fetch-Site': 'cross-site' } }),
      url,
    )
    expect(forbidden.status).toBe(403)
    expect(forbidden.headers.get('Cache-Control')).toBe('no-store')
    expect(forbidden.headers.get('X-Content-Type-Options')).toBe('nosniff')

    const badParamsUrl = new URL('https://blog.example/api/fwd-time?channel=x&id=bad')
    const invalid = await createFwdTimeResponse(new Request(badParamsUrl), badParamsUrl)
    expect(invalid.status).toBe(400)
    expect(invalid.headers.get('Cache-Control')).toBe('no-store')

    const ok = await createFwdTimeResponse(
      new Request(url, { headers: { 'Sec-Fetch-Site': 'same-origin' } }),
      url,
      async () => ({ datetime: '2025-11-20T12:34:56+00:00', status: 'ok' }),
    )
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ datetime: '2025-11-20T12:34:56+00:00' })
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=86400, s-maxage=604800')
    expect(ok.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin')

    const notFound = await createFwdTimeResponse(
      new Request(url),
      url,
      async () => ({ datetime: null, status: 'not_found' }),
    )
    expect(notFound.status).toBe(200)
    expect(await notFound.json()).toEqual({ datetime: null })
    expect(notFound.headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=60')

    const upstreamErr = await createFwdTimeResponse(
      new Request(url),
      url,
      async () => ({ datetime: null, status: 'upstream_error' }),
    )
    expect(upstreamErr.status).toBe(200)
    expect(await upstreamErr.json()).toEqual({ datetime: null })
    expect(upstreamErr.headers.get('Cache-Control')).toBe('no-store')
  })
})
