import { getUserFromRequest } from '@/lib/auth';
import { readInput } from '@/lib/http';
import { dispatch } from '@/server/dispatch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request) {
  const url = new URL(request.url);
  const input = await readInput(request);
  const user = await getUserFromRequest(request);
  return dispatch({ request, url, input, user });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
