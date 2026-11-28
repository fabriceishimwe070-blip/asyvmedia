import type { SessionUser } from '@/lib/auth';

export type ActionInput = Record<string, unknown>;

export interface ActionContext {
  request: Request;
  url: URL;
  input: ActionInput;
  user: SessionUser | null;
}

export type ActionHandler = (ctx: ActionContext) => Promise<unknown>;
