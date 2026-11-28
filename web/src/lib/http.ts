import { NextResponse } from 'next/server';

export class ApiError extends Error {
  status: number;
  payload?: Record<string, unknown>;
  constructor(message: string, status = 400, payload?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

export function ok(data: unknown = { success: true }, status = 200) {
  return NextResponse.json(data, { status });
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { success: false, error: error.message, ...(error.payload ?? {}) },
      { status: error.status },
    );
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error';
  console.error('[api]', error);
  return NextResponse.json({ success: false, error: message }, { status: 500 });
}

export async function withErrors(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Reads both legacy form-encoded calls and the JSON calls used by the React UI.
 */
export async function readInput(request: Request): Promise<Record<string, unknown>> {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    const url = new URL(request.url);
    return Object.fromEntries(url.searchParams.entries());
  }
  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
    const form = await request.formData();
    const out: Record<string, unknown> = {};
    for (const [key, value] of form.entries()) out[key] = value;
    return out;
  }
  const raw = await request.text();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { value: parsed };
  } catch {
    return { raw };
  }
}

export function sameOrigin(request: Request): boolean {
  const host = new URL(request.url).host.toLowerCase();
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  // Non-browser tooling (old cron scripts) is allowed, as in the PHP API.
  return true;
}

export async function readRawUpload(request: Request): Promise<Buffer> {
  const array = await request.arrayBuffer();
  return Buffer.from(array);
}
