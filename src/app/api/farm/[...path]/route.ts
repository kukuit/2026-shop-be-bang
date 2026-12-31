import { handleFarmRequest } from '@/modules/farm/server/http'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
type Context = { params: { path: string[] } }
const handle = (request: Request, context: Context) =>
  handleFarmRequest(request, context.params.path)
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE }
