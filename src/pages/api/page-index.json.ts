import type { APIRoute } from 'astro'
import type { CloudflareRuntimeEnv } from '../../lib/page-index'
import { resolvePageIndexResponse } from '../../lib/page-index'

async function loadCloudflareEnv(): Promise<CloudflareRuntimeEnv | null> {
  try {
    const mod = await import('cloudflare:workers')
    return (mod.env ?? null) as CloudflareRuntimeEnv | null
  }
  catch {
    return null
  }
}

export const GET: APIRoute = async ({ url }) => {
  const runtimeEnv = await loadCloudflareEnv()
  return resolvePageIndexResponse({ url, runtimeEnv })
}
