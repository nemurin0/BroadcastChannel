import { describe, expect, it, vi } from 'vitest'
import {
  getKvNamespace,
  PAGE_INDEX_KV_KEY,
  parseValidPageIndex,
  resolvePageIndexResponse,
} from './page-index'

const SAMPLE_INDEX = {
  version: 3,
  tz: 'Asia/Shanghai',
  updated_at: '2026-12-29T12:00:00Z',
  source: 'kv',
  total_posts: 100,
  total_pages: 5,
  latest_id: 200,
  cursors: [0, 180, 160, 140, 120],
  months: { '2026-12': 1 },
  days: { '2026-12-29': 1 },
}

describe('page-index helper', () => {
  it('prefers PAGE_INDEX_KV over SESSION binding', () => {
    const dedicated = { get: vi.fn() }
    const session = { get: vi.fn() }

    expect(getKvNamespace({ PAGE_INDEX_KV: dedicated, SESSION: session })).toBe(dedicated)
    expect(getKvNamespace({ SESSION: session })).toBe(session)
    expect(getKvNamespace(null)).toBeNull()
  })

  it('validates page index JSON payload', () => {
    expect(parseValidPageIndex(JSON.stringify(SAMPLE_INDEX))).toEqual(SAMPLE_INDEX)
    expect(parseValidPageIndex('{"cursors":[]}')).toBeNull()
    expect(parseValidPageIndex('not-json')).toBeNull()
    expect(parseValidPageIndex(null)).toBeNull()
  })

  it('serves live payload from Cloudflare KV when available', async () => {
    const get = vi.fn().mockResolvedValue(JSON.stringify(SAMPLE_INDEX))
    const assetsFetch = vi.fn()
    const response = await resolvePageIndexResponse({
      url: new URL('https://example.com/api/page-index.json'),
      runtimeEnv: {
        SESSION: { get },
        ASSETS: { fetch: assetsFetch },
      },
    })

    expect(get).toHaveBeenCalledWith(PAGE_INDEX_KV_KEY, 'text')
    expect(assetsFetch).not.toHaveBeenCalled()
    expect(response.status).toBe(200)
    expect(response.headers.get('X-Page-Index-Source')).toBe('kv')
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=30')
    expect(await response.json()).toEqual(SAMPLE_INDEX)
  })

  it('falls back to ASSETS static file when KV is empty', async () => {
    const get = vi.fn().mockResolvedValue(null)
    const assetsFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ...SAMPLE_INDEX, source: 'static' }), { status: 200 }),
    )
    const response = await resolvePageIndexResponse({
      url: new URL('https://example.com/api/page-index.json'),
      runtimeEnv: {
        SESSION: { get },
        ASSETS: { fetch: assetsFetch },
      },
    })

    expect(assetsFetch).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(200)
    expect(response.headers.get('X-Page-Index-Source')).toBe('static')
    const data = await response.json() as { source: string }
    expect(data.source).toBe('static')
  })

  it('falls back to fetchImpl when KV throws and ASSETS is missing', async () => {
    const get = vi.fn().mockRejectedValue(new Error('kv down'))
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ cursors: [0, 50] }), { status: 200 }),
    )
    const response = await resolvePageIndexResponse({
      url: new URL('https://example.com/api/page-index.json'),
      runtimeEnv: { SESSION: { get } },
      fetchImpl,
    })

    expect(fetchImpl).toHaveBeenCalledWith('https://example.com/page-index.json')
    expect(response.status).toBe(200)
    expect(response.headers.get('X-Page-Index-Source')).toBe('static')
    const data = await response.json() as { source: string, cursors: number[] }
    expect(data.source).toBe('static')
    expect(data.cursors).toEqual([0, 50])
  })

  it('returns 503 when neither KV nor static fallback yields a valid index', async () => {
    const response = await resolvePageIndexResponse({
      url: new URL('https://example.com/api/page-index.json'),
      runtimeEnv: null,
      fetchImpl: vi.fn().mockResolvedValue(new Response('missing', { status: 404 })),
    })

    expect(response.status).toBe(503)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })
})
