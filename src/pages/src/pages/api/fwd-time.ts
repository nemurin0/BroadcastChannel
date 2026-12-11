import type { APIRoute } from 'astro'

const CHANNEL_RE = /^[a-z0-9_]{3,64}$/i
const ID_RE = /^\d{1,12}$/
const HOSTS = ['telegram.me', 't.me', 'telegram.dog']
const EMBED_TIME_RE = /tgme_widget_message_date[\s\S]*?<time[^>]+datetime=["']([^"']+)["']/i
const ANY_TIME_RE = /<time[^>]+datetime=["']([^"']+)["']/i

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
}

async function fetchOriginalDatetime(channel: string, id: string): Promise<string | null> {
  // 1. 优先请求单条消息嵌入页（与 BroadcastChannel 原生方式一致）
  for (const host of HOSTS) {
    try {
      const res = await fetch(`https://${host}/${channel}/${id}?embed=1&mode=tme`, {
        headers: FETCH_HEADERS,
        redirect: 'follow',
      })
      if (!res.ok) continue
      const html = await res.text()
      const m = html.match(EMBED_TIME_RE) || html.match(ANY_TIME_RE)
      if (m?.[1]) return m[1]
    }
    catch {}
  }

  // 2. 兜底：从频道公开预览流定位精确 data-post 节点
  const postTimeRe = new RegExp(
    `data-post=["']${channel}/${id}["'][\\s\\S]{0,6000}?<time[^>]+datetime=["']([^"']+)["']`,
    'i',
  )
  for (const host of HOSTS) {
    try {
      const res = await fetch(`https://${host}/s/${channel}/${id}`, {
        headers: FETCH_HEADERS,
        redirect: 'follow',
      })
      if (!res.ok) continue
      const html = await res.text()
      const m = html.match(postTimeRe)
      if (m?.[1]) return m[1]
    }
    catch {}
  }

  return null
}

export const GET: APIRoute = async ({ url }) => {
  const channel = (url.searchParams.get('channel') || '').trim()
  const id = (url.searchParams.get('id') || '').trim()

  if (!CHANNEL_RE.test(channel) || !ID_RE.test(id)) {
    return Response.json({ datetime: null, error: 'invalid_params' }, { status: 400 })
  }

  const datetime = await fetchOriginalDatetime(channel, id)

  return Response.json(
    { datetime },
    {
      headers: {
        'Cache-Control': datetime
          ? 'public, max-age=86400, s-maxage=604800'
          : 'no-store',
      },
    },
  )
}
