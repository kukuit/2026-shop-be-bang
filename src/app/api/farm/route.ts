import { handleFarmRequest } from '@/modules/farm/server/http'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const GET = (request: Request) => handleFarmRequest(request)
export const POST = (request: Request) => handleFarmRequest(request)
