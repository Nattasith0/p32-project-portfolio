import { readDemoAccounts } from '../../server/demoAccounts'

export const dynamic = 'force-dynamic'

export function GET() {
  const accounts = readDemoAccounts(process.env)
  const headers = { 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow' }
  return accounts.length
    ? Response.json({ accounts }, { headers })
    : new Response(null, { status: 404, headers })
}
