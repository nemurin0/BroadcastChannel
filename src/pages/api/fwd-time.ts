import type { APIRoute } from 'astro'
import { createFwdTimeResponse } from '../../lib/fwd-time'

export const GET: APIRoute = async ({ request, url }) => {
  return createFwdTimeResponse(request, url)
}
