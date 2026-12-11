import type { APIRoute } from 'astro'

const CHANNEL_RE = /^[a-z0-9_]{3,64}$/i
const ID_RE = /^\d{1,12}$/
const DATE_TIME_RE = /tgme_widget_message_date[\s\S]*?<time[^>]+datetime="([^"]+)"/i
const FALLBACK_TIME_RE = /<time[^>]+datetime="([^"]+)"/i

export const GET: APIRoute = async ({ url }) => {
  const channel = (url.searchParams.get('channel') || '').trim()
  const id = (url.searchParams.get('id') || '').trim()

  if (!CHANNEL_RE.test(channel) || !ID_RE.test(id)) {
    return Response.json({ datetime: null }, { status: 400 })
  }

  try {
    const res = await fetch(`https://t.me/${channel}/${id}?embed=1`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BroadcastChannel/1.0)',
      },
    })

    if (!res.ok) {
      return Response.json(
        { datetime: null },
        { headers: { 'Cache-Control': 'public, max-age=1800' } },
      )
    }

    const html = await res.text()
    const match = html.match(DATE_TIME_RE) || html.match(FALLBACK_TIME_RE)
    const datetime = match?.[1] || null

    return Response.json(
      { datetime },
      {
        headers: {
          'Cache-Control': datetime
            ? 'public, max-age=86400, s-maxage=604800'
            : 'public, max-age=3600',
        },
      },
    )
  }
  catch {
    return Response.json({ datetime: null }, { status: 502 })
  }
}
