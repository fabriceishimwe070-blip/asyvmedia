'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useApp } from '@/client/AppContext';
import { api, apiForm, apiGet, errorMessage } from '@/client/api';
import { ThemeSelector } from '@/client/components/ThemeSelector';
import type { AppUser } from '@/client/types';

type StudioPost = {
  id: number;
  title?: string;
  thumbnail_url?: string | null;
  media_url?: string | null;
  media_type?: string;
  category?: string | null;
  visibility?: string | null;
  views?: number | string;
  likes_count?: number | string;
  [key: string]: unknown;
};

type DashboardData = {
  stats?: {
    total_posts?: number;
    published_posts?: number;
    draft_posts?: number;
    total_views?: number;
    total_likes?: number;
    subscribers_count?: number;
  };
  posts?: StudioPost[];
  recent_comments?: Array<Record<string, unknown>>;
  subscribers?: Array<Record<string, unknown>>;
};

type MonetizationOverview = {
  success?: boolean;
  monetization?: {
    status?: string;
    confirmed_earnings?: string | number;
    available_payout?: string | number;
    total_paid_out?: string | number;
  };
  requirements?: { min_subscribers?: number; min_watch_hours?: number; min_shorts_views?: number };
  metrics?: { current_subscribers?: number; current_watch_hours?: number; current_shorts_views?: number };
  revenue_by_stream?: Record<string, number | string | undefined>;
  ledger_events?: Array<Record<string, unknown>>;
  payout_history?: Array<Record<string, unknown>>;
};

type TranscodeState = {
  job?: Record<string, unknown> | null;
  renditions?: Array<Record<string, unknown>>;
  available?: boolean;
};

const ICON_VIDEO = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>;
const ICON_DOLLAR = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>;
const ICON_TREND = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg>;
const ICON_LIVE = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg>;
const ICON_SHIELD = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
const ICON_EDIT = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>;

const UP_ICONS: Record<string, string> = {
  upload: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/><path d="M4 21h16"/></svg>',
  pause: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 5v14"/><path d="M16 5v14"/></svg>',
  retry: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
  finalize: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
  error: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.5"/></svg>',
};
function upIconForState(state: string) {
  const s = String(state || '').toLowerCase();
  if (s.indexOf('retry') === 0 || s.indexOf('connection') === 0) return UP_ICONS.retry;
  if (s.indexOf('paused') === 0 || s.indexOf('waiting') === 0) return UP_ICONS.pause;
  if (s.indexOf('finaliz') === 0 || s.indexOf('publish') === 0 || s.indexOf('assembl') === 0 || s.indexOf('import') === 0 || s.indexOf('download') === 0) return UP_ICONS.finalize;
  if (s.indexOf('fail') === 0 || s.indexOf('error') === 0) return UP_ICONS.error;
  return UP_ICONS.upload;
}

const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
const upSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const upOnline = () => (navigator.onLine ? Promise.resolve() : new Promise<void>((r) => window.addEventListener('online', () => r(), { once: true })));
const upHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

function esc(str: unknown): string {
  if (str == null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtNum(v: unknown) { return Number(v || 0).toLocaleString(); }
function money(v: unknown) { return `$${Number(v || 0).toFixed(2)} USD`; }

async function upCall<T = Record<string, unknown>>(action: string, fd: FormData | null, setNote: (t: string) => void, setProgress: (pct: number | null, state?: string, bytes?: string) => void, opts: { tries?: number; timeout?: number; allow409?: boolean } = {}): Promise<T & { conflict?: boolean; data?: any }> {
  const maxTries = opts.tries || 8;
  for (let attempt = 0; ; attempt++) {
    if (!navigator.onLine) {
      setProgress(null, 'Paused - offline');
      setNote('Waiting for connection...');
    }
    await upOnline();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeout || 120000);
    let res: Response | null = null;
    let data: any = null;
    let netErr = false;
    try {
      res = await fetch(`/api?action=${encodeURIComponent(action)}`, { method: fd ? 'POST' : 'GET', body: fd || undefined, signal: ctl.signal, credentials: 'same-origin' });
      try { data = await res.json(); } catch { /* ignore */ }
    } catch { netErr = true; }
    clearTimeout(timer);
    if (res && res.ok && data && !data.error) return data as T & { conflict?: boolean; data?: any };
    if (res && res.status === 409 && opts.allow409 && data) return { conflict: true, data } as any;
    const retryable = netErr || (res && UP_RETRY_STATUS.includes(res.status)) || (data && data.retryable);
    const permanent = data && data.permanent;
    if (!retryable || permanent || attempt >= maxTries) {
      const err: any = new Error((data && data.error) || (netErr ? 'Network error - connection lost.' : `Request failed (HTTP ${res && res.status}).`));
      err.status = res && res.status; err.data = data;
      throw err;
    }
    const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
    setProgress(null, `Retrying (attempt ${attempt + 1}/${maxTries})`);
    setNote(`Connection issue - retrying in ${Math.round(delay / 1000)}s (attempt ${attempt + 1}/${maxTries})...`);
    await upSleep(delay);
  }
}
export function StudioPage() {
  const { user, refreshUser, setUser, toast } = useApp();
  const [tab, setTab] = useState<'content' | 'monetization' | 'analytics'>('content');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [monetization, setMonetization] = useState<MonetizationOverview | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [loadingMon, setLoadingMon] = useState(false);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishBtnText, setPublishBtnText] = useState('Publish to ASYVMEDIA');
  const [draftBtnText, setDraftBtnText] = useState('Save as Draft');
  const [progress, setProgress] = useState<{ pct: number | null; state: string; bytes: string; icon: string; visible: boolean }>({ pct: null, state: 'Uploading', bytes: '', icon: UP_ICONS.upload, visible: false });
  const [engineStatus, setEngineStatus] = useState<Record<string, unknown> | null>(null);
  const [callHistory, setCallHistory] = useState<Array<Record<string, unknown>>>([]);
  const [transcodes, setTranscodes] = useState<Record<number, TranscodeState>>({});
  const pubTokenRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const avatarPreviewUrlRef = useRef('');

  const isMember = user?.role === 'member' || user?.role === 'admin';

  const setPublishProgress = useCallback((pct: number | null, state = 'Uploading', bytes = '') => {
    if (pct === null && state === 'Uploading' && !bytes) {
      setProgress((p) => ({ ...p, visible: false, pct: null }));
      return;
    }
    setProgress((p) => ({
      pct: typeof pct === 'number' ? pct : p.pct,
      state: state || 'Uploading',
      bytes: bytes !== undefined ? bytes : p.bytes,
      icon: upIconForState(state || p.state),
      visible: pct !== null || state !== 'Uploading' || !!bytes || p.visible,
    }));
  }, []);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => { if (publishBusy) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [publishBusy]);

  useEffect(() => () => {
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
  }, []);

  const onAvatarFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
    const file = event.target.files?.[0];
    avatarPreviewUrlRef.current = file ? URL.createObjectURL(file) : '';
    setAvatarPreview(avatarPreviewUrlRef.current);
  };

  const loadStudioData = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await apiGet<DashboardData>('get_member_dashboard_data');
      setDashboard(data);
      // load transcode status for recent video posts
      const posts = (data.posts || []).slice(0, 12).filter((p) => p.media_type !== 'image');
      const entries = await Promise.all(posts.map(async (p) => {
        try {
          const t = await apiGet<TranscodeState>('transcode_status', { post_id: p.id });
          return [p.id, t] as const;
        } catch { return [p.id, { job: null, renditions: [] } as TranscodeState] as const; }
      }));
      setTranscodes((prev) => {
        const next = { ...prev };
        for (const [id, t] of entries) next[id] = t;
        return next;
      });
    } catch (e) { toast(errorMessage(e), 'error'); }
    finally { setLoadingDash(false); }
  }, [toast]);

  const loadMonetizationData = useCallback(async () => {
    setLoadingMon(true);
    try {
      const data = await apiGet<MonetizationOverview>('get_creator_monetization_overview');
      setMonetization(data);
    } catch (e) { toast(errorMessage(e), 'error'); }
    finally { setLoadingMon(false); }
  }, [toast]);

  const loadEngineAndCalls = useCallback(async () => {
    try { const e = await apiGet<{ engine?: Record<string, unknown> }>('media_engine_status'); setEngineStatus(e.engine || e as any); } catch { /* ignore */ }
    try { const c = await apiGet<{ calls?: Array<Record<string, unknown>> }>('get_call_history'); setCallHistory(c.calls || []); } catch { /* ignore */ }
  }, []);

  useEffect(() => { if (isMember) void loadStudioData(); }, [isMember, loadStudioData]);
  useEffect(() => { if (tab === 'monetization' && isMember) void loadMonetizationData(); }, [tab, isMember, loadMonetizationData]);
  useEffect(() => { if (tab === 'analytics' && isMember) void loadEngineAndCalls(); }, [tab, isMember, loadEngineAndCalls]);

  async function handleLogout() {
    try { await api('logout'); } catch { /* ignore */ }
    setUser(null);
    window.ASYV_LOGGED_IN = false;
    window.ASYV_ROLE = 'guest';
    window.location.href = '/';
  }

  async function handleDeletePost(id: number) {
    if (!confirm('Permanently delete this production?')) return;
    try {
      await api('delete_post', { post_id: id });
      await loadStudioData();
      toast('Production removed.', 'success');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }

  async function togglePostVisibility(id: number, want: 'draft' | 'published') {
    try {
      await api('set_post_visibility', { post_id: id, visibility: want });
      await loadStudioData();
    } catch (e) { toast(errorMessage(e), 'error'); }
  }

  async function retryTranscode(postId: number) {
    try {
      await api('transcode_retry', { post_id: postId });
      toast('Transcode requeued.', 'success');
      const t = await apiGet<TranscodeState>('transcode_status', { post_id: postId });
      setTranscodes((p) => ({ ...p, [postId]: t }));
    } catch (e) { toast(errorMessage(e), 'error'); }
  }
  function detectFileDetails(input: HTMLInputElement) {
    const form = formRef.current;
    if (!form || !input.files || !input.files[0]) return;
    const file = input.files[0];
    const durEl = form.elements.namedItem('duration_seconds') as HTMLInputElement | null;
    const typeEl = form.elements.namedItem('media_type') as HTMLSelectElement | null;
    if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        const dur = Math.round(v.duration);
        if (durEl) durEl.value = String(dur);
        if (typeEl) typeEl.value = dur <= 60 ? 'short_video' : 'long_video';
        URL.revokeObjectURL(v.src);
      };
      v.src = URL.createObjectURL(file);
    } else if (file.type.startsWith('image/')) {
      if (typeEl) typeEl.value = 'image';
      if (durEl) durEl.value = '0';
    }
  }

  function detectUrlDetails(url: string) {
    const form = formRef.current;
    if (!form || !url) return;
    const lower = url.toLowerCase();
    const durEl = form.elements.namedItem('duration_seconds') as HTMLInputElement | null;
    const typeEl = form.elements.namedItem('media_type') as HTMLSelectElement | null;
    if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) {
      if (durEl && parseInt(durEl.value || '0', 10) === 0) {
        durEl.value = '18';
        if (typeEl) typeEl.value = 'short_video';
      }
    } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.webp')) {
      if (typeEl) typeEl.value = 'image';
      if (durEl) durEl.value = '0';
    }
  }

  async function chunkedUpload(file: File, setNote: (t: string) => void) {
    const fpKey = `asyv_up:${file.name}|${file.size}|${file.lastModified}`;
    let id: string | null = null;
    try { id = localStorage.getItem(fpKey); } catch { /* */ }
    if (!id || !/^[a-f0-9]{32}$/.test(id)) { id = upHex(); try { localStorage.setItem(fpKey, id); } catch { /* */ } }
    const info = await upCall<{ max_chunk_bytes?: number }>('upload_info', null, setNote, setPublishProgress);
    const maxChunk = Math.max(262144, Number(info.max_chunk_bytes || 1048576));
    const csz = Math.max(262144, Math.min(maxChunk, 4 * 1048576));
    const sfd = new FormData(); sfd.append('upload_id', id);
    const st = await upCall<{ received?: number; post_id?: number }>('upload_status', sfd, setNote, setPublishProgress);
    let offset = Number(st.received || 0);
    if (offset > file.size) { id = upHex(); offset = 0; try { localStorage.setItem(fpKey, id); } catch { /* */ } }
    const t0 = Date.now(); const startOffset = offset;
    while (offset < file.size) {
      const end = Math.min(file.size, offset + csz);
      const cfd = new FormData();
      cfd.append('upload_id', id);
      cfd.append('offset', String(offset));
      cfd.append('total_size', String(file.size));
      cfd.append('chunk', file.slice(offset, end), 'chunk.bin');
      const r = await upCall<{ received?: number }>('upload_chunk', cfd, setNote, setPublishProgress, { allow409: true });
      if ((r as any).conflict) { offset = Number((r as any).data?.received || 0); continue; }
      offset = Math.min(file.size, Math.max(end, Number(r.received || end)));
      const pct = Math.floor((offset / file.size) * 100);
      const speed = (offset - startOffset) / Math.max(1, (Date.now() - t0) / 1000);
      const bytes = `${(offset / 1048576).toFixed(1)} / ${(file.size / 1048576).toFixed(1)} MB${speed > 0 ? ` — ${(speed / 1048576).toFixed(2)} MB/s` : ''}`;
      setPublishProgress(pct, 'Uploading', bytes);
      setNote(`Uploading ${pct}% (${(offset / 1048576).toFixed(1)} / ${(file.size / 1048576).toFixed(1)} MB${speed > 0 ? `, ${(speed / 1048576).toFixed(2)} MB/s` : ''})`);
    }
    return { id, fpKey, alreadyPublished: st.post_id || null };
  }

  async function urlImport(url: string, setNote: (t: string) => void) {
    const fpKey = `asyv_up:url|${url}`;
    let id: string | null = null;
    try { id = localStorage.getItem(fpKey); } catch { /* */ }
    if (!id || !/^[a-f0-9]{32}$/.test(id)) { id = upHex(); try { localStorage.setItem(fpKey, id); } catch { /* */ } }
    let res: any = null; let total = 0;
    for (;;) {
      const fd = new FormData();
      fd.append('upload_id', id);
      fd.append('media_url', url);
      res = await upCall<any>('import_media_url', fd, setNote, setPublishProgress, { timeout: 180000 });
      total = res.total || total;
      const received = res.received || 0;
      const pct = total > 0 ? Math.min(99, Math.floor((received / total) * 100)) : 0;
      setPublishProgress(pct, res.complete ? 'Downloaded' : 'Importing from URL', `${(received / 1048576).toFixed(1)} MB${total > 0 ? ` / ${(total / 1048576).toFixed(1)} MB` : ''} from URL`);
      setNote(`Importing from URL... ${(received / 1048576).toFixed(1)} MB`);
      if (res.complete) break;
    }
    return { id, fpKey, total: res.received || total, filename: res.filename || 'media_import.bin' };
  }
  async function submitStudioUpload(e: FormEvent<HTMLFormElement> | { preventDefault: () => void }, visibility: 'published' | 'draft') {
    e.preventDefault();
    if (publishBusy) return;
    const form = formRef.current;
    if (!form) return;
    setPublishBusy(true);
    const setNote = (t: string) => { setPublishBtnText(t); };
    setPublishBtnText('Preparing...');
    setDraftBtnText('Save as Draft');
    let upInfo: { id: string; fpKey: string; total?: number; filename?: string } | null = null;
    try {
      const fd = new FormData(form);
      fd.set('visibility', visibility);
      // normalize fields expected by API
      const title = String(fd.get('title') || '').trim();
      if (!title) throw new Error('Please give the production a title first.');
      const fileInput = form.querySelector('#mediaFileInput') as HTMLInputElement | null;
      const urlVal = String(fd.get('media_url') || '').trim();
      fd.set('description', String(fd.get('description') || ''));
      fd.set('category', String(fd.get('category') || 'General'));
      fd.set('duration_seconds', String(fd.get('duration_seconds') || '0'));
      fd.set('media_type', String(fd.get('media_type') || ''));
      fd.delete('media_file'); // we'll handle file via chunk/upload
      if (fileInput?.files && fileInput.files.length > 0) {
        const f = fileInput.files[0];
        upInfo = await chunkedUpload(f, setNote);
        fd.set('chunk_upload_id', upInfo.id);
        fd.set('chunk_total_size', String(f.size));
        fd.set('chunk_original_name', f.name);
        fd.delete('media_url');
      } else if (urlVal) {
        upInfo = await urlImport(urlVal, setNote);
        fd.set('chunk_upload_id', upInfo.id);
        fd.set('chunk_total_size', String(upInfo.total || 0));
        fd.set('chunk_original_name', upInfo.filename || 'media_import.bin');
        fd.delete('media_url');
      } else {
        if (!pubTokenRef.current) pubTokenRef.current = upHex();
        fd.set('publish_token', pubTokenRef.current);
      }

      setPublishProgress(100, 'Finalizing', visibility === 'draft' ? 'Saving as draft...' : 'Assembling and publishing...');
      setNote(visibility === 'draft' ? 'Saving draft...' : 'Publishing...');
      const data = await upCall<any>('create_post', fd, setNote, setPublishProgress, { tries: 5, timeout: 300000 });
      if (upInfo) { try { localStorage.removeItem(upInfo.fpKey); } catch { /* */ } }
      pubTokenRef.current = null;
      setPublishProgress(null, 'Uploading', '');
      setProgress((p) => ({ ...p, visible: false }));
      alert(data.message || (visibility === 'draft' ? 'Saved as draft!' : 'Published!'));
      form.reset();
      const durEl = form.elements.namedItem('duration_seconds') as HTMLInputElement | null;
      if (durEl) durEl.value = '0';
      await loadStudioData();
    } catch (err: any) {
      setPublishProgress(null, 'Failed');
      if (upInfo && err.status === 400) { try { localStorage.removeItem(upInfo.fpKey); } catch { /* */ } }
      alert((err.message || 'Upload failed.') + (upInfo && err.status !== 400 ? '\n\nYour progress is saved. Click Publish again to resume - it will not restart or create a duplicate.' : ''));
    }
    setPublishBusy(false);
    setPublishBtnText('Publish to ASYVMEDIA');
    setDraftBtnText('Save as Draft');
  }

  function handleMediaPublish(e: FormEvent<HTMLFormElement>) { void submitStudioUpload(e, 'published'); }
  function saveStudioAsDraft() {
    const form = formRef.current;
    if (!form) return;
    const title = String((form.elements.namedItem('title') as HTMLInputElement | null)?.value || '').trim();
    const fileInput = form.querySelector('#mediaFileInput') as HTMLInputElement | null;
    const hasFile = !!(fileInput?.files && fileInput.files.length > 0);
    const hasUrl = String((form.elements.namedItem('media_url') as HTMLInputElement | null)?.value || '').trim();
    if (!title) { alert('Please give the production a title first.'); return; }
    if (!hasFile && !hasUrl) { alert('Please choose a media file or paste a media URL first.'); return; }
    void submitStudioUpload({ preventDefault() {} }, 'draft');
  }

  async function applyForPartnerProgram() {
    try {
      const res = await api<{ success?: boolean; message?: string; error?: string }>('apply_for_monetization', {});
      if (res.success) { alert(res.message || 'Applied.'); await loadMonetizationData(); }
      else alert(res.error || 'Failed to submit application.');
    } catch (e) { alert(errorMessage(e)); }
  }

  async function handlePayoutSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ success?: boolean; message?: string; error?: string }>('request_creator_payout', { amount: payoutAmount, payout_account_details: payoutAccount });
      if (res.success) {
        alert(res.message || 'Payout requested.');
        setPayoutOpen(false);
        setPayoutAmount(''); setPayoutAccount('');
        await loadMonetizationData();
      } else alert(res.error || 'Payout request failed.');
    } catch (e) { alert(errorMessage(e)); }
  }

  async function handleProfileUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const photoFile = fd.get('avatar_file');
    const hasPhotoFile = Boolean(photoFile && typeof File !== 'undefined' && photoFile instanceof File && photoFile.size > 0);
    const photoUrl = String(fd.get('avatar_url') || '').trim();
    if (hasPhotoFile && photoUrl) {
      alert('Choose either a photo from your computer or a photo URL, not both.');
      return;
    }
    try {
      await apiForm('update_member_profile', fd);
      alert('Updated!');
      setProfileOpen(false);
      await refreshUser();
      window.location.reload();
    } catch (err) { alert(errorMessage(err)); }
  }
  const stats = dashboard?.stats || {};
  const posts = dashboard?.posts || [];
  const recentComments = (dashboard?.recent_comments || []) as Array<Record<string, unknown>>;
  const subscribers = (dashboard?.subscribers || []) as Array<Record<string, unknown>>;
  const drafts = Number(stats.draft_posts || 0);
  const pubCount = Number(stats.published_posts != null ? stats.published_posts : stats.total_posts || 0);

  const mon = monetization?.monetization;
  const reqs = monetization?.requirements;
  const metrics = monetization?.metrics;
  const rev = monetization?.revenue_by_stream || {};
  const ledger = (monetization?.ledger_events || []) as Array<Record<string, unknown>>;

  const monetizationBadge = (() => {
    const status = String(mon?.status || '');
    if (status === 'approved') return { text: '✔ MONETIZED PARTNER', style: { background: 'rgba(16, 185, 129, 0.2)', color: '#34d399' } as const };
    if (status === 'pending_review') return { text: '⏳ APPLICATION PENDING', style: { background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24' } as const };
    return { text: 'NOT MONETIZED', style: { background: 'rgba(148, 163, 184, 0.2)', color: '#94a3b8' } as const };
  })();

  const subPct = Math.min(100, Math.round((Number(metrics?.current_subscribers || 0) / Number(reqs?.min_subscribers || 500)) * 100));
  const hourPct = Math.min(100, Math.round((Number(metrics?.current_watch_hours || 0) / Number(reqs?.min_watch_hours || 3000)) * 100));
  const shortPct = Math.min(100, Math.round((Number(metrics?.current_shorts_views || 0) / Number(reqs?.min_shorts_views || 3000000)) * 100));

  if (!user || (user.role !== 'member' && user.role !== 'admin')) {
    return (
      <>
        <header className="yt-header">
          <div className="header-left">
            <Link href="/" className="brand-badge">
              <div className="brand-logo-icon">{ICON_VIDEO}</div>
              <div><span className="brand-title">ASYVMEDIA</span><span className="brand-region-tag">CREATOR STUDIO</span></div>
            </Link>
          </div>
          <div className="header-right">
            <ThemeSelector loggedIn={Boolean(user)} />
            <Link href="/" className="icon-button">← Back to Feed</Link>
          </div>
        </header>
        <div className="studio-container">
          <div className="section-card" style={{ textAlign: 'center', padding: 40 }}>
            <h2 style={{ fontSize: 22, fontWeight: 900, color: 'white', marginBottom: 8 }}>Creator Studio Access Required</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 18 }}>You must sign in as a Media Member or Administrator to access the Creator Studio.</p>
            <Link href="/login?role=member" className="btn-ig-gradient" style={{ display: 'inline-flex', textDecoration: 'none' }}>Sign In</Link>
          </div>
        </div>
      </>
    );
  }

  const avatar = user.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
  return (
    <>
      <header className="yt-header">
        <div className="header-left">
          <Link href="/" className="brand-badge">
            <div className="brand-logo-icon">{ICON_VIDEO}</div>
            <div>
              <span className="brand-title">ASYVMEDIA</span>
              <span className="brand-region-tag">CREATOR STUDIO</span>
            </div>
          </Link>
        </div>
        <div className="header-right">
          <ThemeSelector loggedIn={true} />
          <Link href="/live" className="icon-button" style={{ color: '#f87171' }}>{ICON_LIVE} Go Live</Link>
          <Link href="/" className="icon-button">← Back to Feed</Link>
          {user.role === 'admin' && <Link href="/admin" className="icon-button" style={{ color: '#fb7185' }}>{ICON_SHIELD} Admin Control</Link>}
          <button className="icon-button" onClick={() => void handleLogout()}>Sign Out</button>
        </div>
      </header>

      <div className="studio-container">
        <div className="creator-banner-card">
          <div className="creator-cover"></div>
          <div className="creator-header-content">
            <div className="creator-avatar-wrap">
              <img src={avatar} alt={user.name} className="creator-avatar-img" />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h1 style={{ fontSize: 28, fontWeight: 900, color: 'white', margin: 0 }}>{user.name}</h1>
                  <span id="monetizationBadge" style={{ fontSize: 10, fontWeight: 800, padding: '4px 10px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: 0.5, ...monetizationBadge.style }}>{monetizationBadge.text}</span>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>{user.specialty || 'Media Creator'}{user.username ? ` • @${user.username}` : ''}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 6, maxWidth: 720 }}>{user.bio || 'Manage your productions, monetization, and channel growth from ASYVMEDIA Creator Studio.'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="icon-button" onClick={() => setProfileOpen(true)}>{ICON_EDIT} Edit Profile</button>
            </div>
          </div>
        </div>

        <div className="studio-tab-bar">
          <button className={`studio-tab-btn${tab === 'content' ? ' active' : ''}`} id="tabBtnContent" onClick={() => setTab('content')}>{ICON_VIDEO} Content &amp; Uploads</button>
          <button className={`studio-tab-btn${tab === 'monetization' ? ' active' : ''}`} id="tabBtnMonetization" onClick={() => setTab('monetization')} style={{ color: '#fbbf24' }}>{ICON_DOLLAR} Monetization &amp; Earnings</button>
          <button className={`studio-tab-btn${tab === 'analytics' ? ' active' : ''}`} id="tabBtnAnalytics" onClick={() => setTab('analytics')}>{ICON_TREND} Channel Analytics</button>
        </div>

        <div id="sectionContent" style={{ display: tab === 'content' ? 'block' : 'none' }}>
          <div className="studio-stats-grid">
            <div className="studio-stat-card"><div className="studio-stat-title">My Productions</div><div className="studio-stat-val" id="myTotalPosts">{loadingDash ? '...' : String(stats.total_posts ?? 0)}</div></div>
            <div className="studio-stat-card"><div className="studio-stat-title" style={{ color: '#38bdf8' }}>Total Channel Views</div><div className="studio-stat-val" style={{ color: '#38bdf8' }} id="myTotalViews">{loadingDash ? '...' : fmtNum(stats.total_views)}</div></div>
            <div className="studio-stat-card"><div className="studio-stat-title" style={{ color: 'var(--ig-pink)' }}>Community Likes</div><div className="studio-stat-val" style={{ color: 'var(--ig-pink)' }} id="myTotalLikes">{loadingDash ? '...' : fmtNum(stats.total_likes)}</div></div>
            <div className="studio-stat-card"><div className="studio-stat-title">Channel Subscribers</div><div className="studio-stat-val" id="mySubscribers">{loadingDash ? '...' : String(stats.subscribers_count ?? user.subscribers_count ?? 0)}</div></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: 24 }}>
            <div className="section-card">
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ig-pink)', textTransform: 'uppercase' }}>Media Member Exclusive</div>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: 'white', marginTop: 2 }}>Publish New Media</h2>
                <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>Only Media Members can publish. Photos, shorts (&le; 60s), and cinema features (&gt; 60s) are automatically organized.</p>
              </div>

              <form id="studioUploadForm" ref={formRef} onSubmit={handleMediaPublish}>
                <div className="form-group">
                  <label className="form-label">Select File (JPG, PNG, WEBP, MP4, MOV)</label>
                  <input type="file" id="mediaFileInput" name="media_file" className="form-input" accept="image/*,video/*" onChange={(e) => detectFileDetails(e.target)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Or External Media URL</label>
                  <input type="url" id="mediaUrlInput" name="media_url" className="form-input" placeholder="https://...mp4 or image url" onInput={(e) => detectUrlDetails((e.target as HTMLInputElement).value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Production Title</label>
                  <input type="text" id="postTitle" name="title" className="form-input" placeholder="e.g. Sunset Drone Flight Over Hills" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select id="postCategory" name="category" className="form-select" defaultValue="Landscape">
                    <option value="Landscape">Landscape</option>
                    <option value="Street">Street Cinema</option>
                    <option value="Nature">Nature & Wildlife</option>
                    <option value="Architectural">Architectural</option>
                    <option value="Cinematic Reel">Cinematic Reel</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Manual Media Format (Optional Override)</label>
                  <select id="manualMediaType" name="media_type" className="form-select" defaultValue="">
                    <option value="">Auto-Detect from duration/file</option>
                    <option value="short_video">Short Video (&le; 60s)</option>
                    <option value="long_video">Long Video (&gt; 60s)</option>
                    <option value="image">Still Photo Exhibition</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Video Duration in Seconds (0 for photos)</label>
                  <input type="number" id="postDurationSeconds" name="duration_seconds" className="form-input" defaultValue={0} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description / Equipment Details</label>
                  <textarea id="postDescription" name="description" className="form-textarea" rows={3} placeholder="Tell the visual story..." />
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                  <button type="submit" id="btnPublish" className="btn-ig-gradient" style={{ flex: 2, justifyContent: 'center' }} disabled={publishBusy}>{publishBtnText}</button>
                  <button type="button" id="btnSaveDraft" className="icon-button" onClick={saveStudioAsDraft} style={{ flex: 1, justifyContent: 'center' }} title="Save privately - only you can see it until you publish it" disabled={publishBusy}>{draftBtnText}</button>
                </div>
                <div id="publishProgressWrap" style={{ display: progress.visible ? 'block' : 'none', marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span id="publishProgressIcon" aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center' }} dangerouslySetInnerHTML={{ __html: progress.icon }} />
                      <span id="publishProgressState">{progress.state}</span>
                    </span>
                    <span id="publishProgressPct">{Math.max(0, Math.min(100, Math.round(progress.pct ?? 0)))}%</span>
                  </div>
                  <div className="progress-bar-bg"><div className="progress-bar-fill" id="publishProgressFill" style={{ width: `${Math.max(0, Math.min(100, progress.pct ?? 0))}%` }} /></div>
                  <div id="publishProgressBytes" style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>{progress.bytes}</div>
                </div>
              </form>
            </div>
            <div className="section-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Channel Archive</div>
                  <h2 style={{ fontSize: 18, fontWeight: 800, color: 'white' }}>My Published Productions</h2>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }} id="postCountBadge">{pubCount} public{drafts ? ` • ${drafts} draft${drafts > 1 ? 's' : ''}` : ''}</span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="media-table">
                  <thead>
                    <tr>
                      <th>Thumbnail &amp; Title</th>
                      <th>Format</th>
                      <th>Category</th>
                      <th>Stats</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody id="myPostsTbody">
                    {loadingDash ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-dim)' }}>Loading productions...</td></tr>
                    ) : posts.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>No productions published yet. Use the form on the left to upload your first video or exhibition!</td></tr>
                    ) : posts.map((p) => {
                      const isDraft = String(p.visibility || 'published') === 'draft';
                      const statusPill = isDraft
                        ? <span style={{ fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 999, background: 'rgba(148,163,184,0.15)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.4)' }}>DRAFT · private</span>
                        : <span style={{ fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 999, background: 'rgba(52,211,153,0.12)', color: '#34d399', border: '1px solid rgba(52,211,153,0.4)' }}>PUBLISHED · public</span>;
                      const formatColor = p.media_type === 'short_video' ? '#f43f5e' : (p.media_type === 'image' ? '#38bdf8' : '#a855f7');
                      return (
                        <tr key={p.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <img src={String(p.thumbnail_url || p.media_url || '')} style={{ width: 48, height: 32, borderRadius: 6, objectFit: 'cover' }} onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800'; }} alt="" />
                              <div style={{ minWidth: 0 }}>
                                <span style={{ fontWeight: 700, color: 'white', display: 'block' }}>{String(p.title || '')}</span>
                                {statusPill}
                              </div>
                            </div>
                          </td>
                          <td><span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: formatColor }}>{String(p.media_type || '').replace('_', ' ')}</span></td>
                          <td style={{ color: 'var(--text-muted)' }}>{String(p.category || '')}</td>
                          <td>{fmtNum(p.views)} views • ♥ {fmtNum(p.likes_count)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {isDraft
                                ? <button className="btn-ig-gradient" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => void togglePostVisibility(p.id, 'published')}>Publish</button>
                                : <button className="icon-button" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => void togglePostVisibility(p.id, 'draft')} title="Hide from the public feed (keeps the file)">Unpublish</button>}
                              <button className="btn-danger-sm" onClick={() => void handleDeletePost(p.id)}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
        <div id="sectionMonetization" style={{ display: tab === 'monetization' ? 'block' : 'none' }}>
          <div className="studio-stats-grid">
            <div className="studio-stat-card">
              <div className="studio-stat-title" style={{ color: '#fbbf24' }}>Recorded Creator Earnings</div>
              <div className="studio-stat-val" style={{ color: '#fbbf24' }} id="monetizationConfirmedEarnings">{money(mon?.confirmed_earnings)}</div>
            </div>
            <div className="studio-stat-card">
              <div className="studio-stat-title" style={{ color: '#34d399' }}>Available Balance On Record</div>
              <div className="studio-stat-val" style={{ color: '#34d399' }} id="monetizationAvailablePayout">{money(mon?.available_payout)}</div>
            </div>
            <div className="studio-stat-card">
              <div className="studio-stat-title">Total Paid Out</div>
              <div className="studio-stat-val" id="monetizationTotalPaidOut">{money(mon?.total_paid_out)}</div>
            </div>
            <div className="studio-stat-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <button className="btn-ig-gradient" onClick={() => setPayoutOpen(true)} style={{ width: '100%', justifyContent: 'center', padding: 12, fontSize: 13 }}>{ICON_DOLLAR} Request Payout</button>
            </div>
          </div>

          <div className="section-card" id="cardEligibilityMeter">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ig-pink)', textTransform: 'uppercase' }}>Partner Program Criteria</div>
                <h2 style={{ fontSize: 20, fontWeight: 900, color: 'white' }}>Monetization Eligibility Progress</h2>
                <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>Requirements are checked against account metrics. Approval is recorded in the database.</p>
              </div>
              {String(mon?.status || '') !== 'approved' && (
                <button id="btnApplyMonetization" className="btn-ig-gradient" onClick={() => void applyForPartnerProgram()} disabled={String(mon?.status || '') === 'pending_review'}>
                  {String(mon?.status || '') === 'pending_review' ? 'Application Under Review' : 'Apply for Monetization Partner Status'}
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', padding: 16, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: 'white' }}><span>Subscribers</span><span id="meterSubsText">{Number(metrics?.current_subscribers || 0)} / {Number(reqs?.min_subscribers || 500)}</span></div>
                <div className="progress-bar-bg"><div className="progress-bar-fill" id="meterSubsBar" style={{ width: `${subPct}%` }} /></div>
              </div>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', padding: 16, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: 'white' }}><span>Valid Watch Hours</span><span id="meterHoursText">{Number(metrics?.current_watch_hours || 0).toFixed(0)} / {Number(reqs?.min_watch_hours || 3000).toLocaleString()} hrs</span></div>
                <div className="progress-bar-bg"><div className="progress-bar-fill" id="meterHoursBar" style={{ width: `${hourPct}%`, background: '#38bdf8' }} /></div>
              </div>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', padding: 16, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: 'white' }}><span>Shorts Views (90 Days)</span><span id="meterShortsText">{(Number(metrics?.current_shorts_views || 0) / 1000000).toFixed(1)}M / {(Number(reqs?.min_shorts_views || 3000000) / 1000000).toFixed(0)}M</span></div>
                <div className="progress-bar-bg"><div className="progress-bar-fill" id="meterShortsBar" style={{ width: `${shortPct}%`, background: '#f43f5e' }} /></div>
              </div>
            </div>
          </div>

          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }}>Revenue Events by Source</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Highlighted Chat Events</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: 'white', marginTop: 4 }} id="streamRevSuperChats">${Number(rev.super_chat || 0).toFixed(2)}</div>
                <span style={{ fontSize: 10, color: '#10b981' }}>No payment processed in-app</span>
              </div>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Appreciation Events</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: 'white', marginTop: 4 }} id="streamRevSuperThanks">${Number(rev.super_thanks || 0).toFixed(2)}</div>
                <span style={{ fontSize: 10, color: '#10b981' }}>No payment processed in-app</span>
              </div>
              <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Channel Memberships</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: 'white', marginTop: 4 }} id="streamRevMemberships">${Number(rev.channel_membership || 0).toFixed(2)}</div>
                <span style={{ fontSize: 10, color: '#10b981' }}>70% Creator Share</span>
              </div>
            </div>
          </div>
          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 14 }}>Revenue Events Ledger</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="media-table">
                <thead><tr><th>Event UUID</th><th>Stream / Source</th><th>Gross</th><th>Creator Cut (%)</th><th>Net Credited</th><th>Date</th><th>Status</th></tr></thead>
                <tbody id="creatorLedgerTbody">
                  {loadingMon ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-dim)' }}>Loading ledger...</td></tr>
                  ) : ledger.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 24 }}>No ledger transactions recorded yet.</td></tr>
                  ) : ledger.map((ev, i) => (
                    <tr key={String(ev.id ?? i)}>
                      <td style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--text-dim)' }}>{String(ev.event_uuid || '').substring(0, 13)}...</td>
                      <td style={{ fontWeight: 700, color: 'white', textTransform: 'uppercase', fontSize: 11 }}>{String(ev.content_type || '').replace('_', ' ')}</td>
                      <td>${Number(ev.gross_amount || 0).toFixed(2)}</td>
                      <td style={{ color: '#10b981', fontWeight: 800 }}>{String(ev.creator_share_percentage ?? '')}%</td>
                      <td style={{ color: '#34d399', fontWeight: 900 }}>+${Number(ev.net_creator_amount || 0).toFixed(2)} USD</td>
                      <td style={{ color: 'var(--text-dim)', fontSize: 11 }}>{String(ev.created_at || '')}</td>
                      <td><span style={{ color: '#34d399', fontSize: 10, fontWeight: 800, textTransform: 'uppercase' }}>{String(ev.status || '')}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 14 }}>Payout History</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="media-table">
                <thead><tr><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th><th>Details</th></tr></thead>
                <tbody>
                  {((monetization?.payout_history || []) as Array<Record<string, unknown>>).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 20 }}>No payout requests yet.</td></tr>
                  ) : ((monetization?.payout_history || []) as Array<Record<string, unknown>>).map((p, i) => (
                    <tr key={String(p.id ?? i)}>
                      <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{String(p.request_ref || '')}</td>
                      <td style={{ fontWeight: 700, color: '#34d399' }}>${Number(p.amount || 0).toFixed(2)} {String(p.currency || 'USD')}</td>
                      <td style={{ textTransform: 'uppercase', fontSize: 11, fontWeight: 800 }}>{String(p.status || '')}</td>
                      <td style={{ color: 'var(--text-dim)', fontSize: 11 }}>{String(p.created_at || '')}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{String(p.admin_notes || '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div id="sectionAnalytics" style={{ display: tab === 'analytics' ? 'block' : 'none' }}>
          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }}>Audience Feedback &amp; Comments</h3>
            <div id="recentCommentsList" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recentComments.length === 0 ? (
                <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>No comments yet.</div>
              ) : recentComments.map((c, i) => (
                <div key={String(c.id ?? i)} style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 700, color: 'white', fontSize: 13 }}>{String(c.commenter_name || '')} on <em style={{ color: 'var(--ig-pink)' }}>{String(c.post_title || '')}</em></div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>{String(c.comment_text || '')}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }}>Channel Subscribers</h3>
            <div id="subscribersList" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {subscribers.length === 0 ? (
                <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>No subscribers yet. Share your channel productions!</div>
              ) : subscribers.map((s, i) => (
                <div key={String(s.id ?? i)} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.02)', padding: '8px 12px', borderRadius: 20, border: '1px solid var(--border)' }}>
                  <img src={String(s.avatar || '')} className="story-avatar" style={{ width: 24, height: 24 }} alt="" />
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'white' }}>{String(s.name || '')}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 14 }}>Media Engine / Transcode Status</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              Engine: {engineStatus ? (engineStatus.available ? <span style={{ color: '#34d399', fontWeight: 700 }}>Available</span> : <span style={{ color: '#fbbf24', fontWeight: 700 }}>Unavailable</span>) : 'Loading...'}
              {engineStatus && engineStatus.requirement ? <span> — {String(engineStatus.requirement)}</span> : null}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="media-table">
                <thead><tr><th>Production</th><th>Job Status</th><th>Renditions</th><th>Action</th></tr></thead>
                <tbody>
                  {posts.filter((p) => p.media_type !== 'image').slice(0, 12).map((p) => {
                    const t = transcodes[p.id];
                    const job: any = t?.job || null;
                    const renditions = (t?.renditions || []) as Array<Record<string, unknown>>;
                    return (
                      <tr key={`t-${p.id}`}>
                        <td style={{ fontWeight: 700, color: 'white' }}>{String(p.title || '')}</td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{job ? `${String(job.status || '')}${job.step_label ? ` — ${String(job.step_label)}` : ''}` : 'No job'}</td>
                        <td style={{ fontSize: 12 }}>{renditions.length ? renditions.map((r) => String(r.label || r.profile || '')).join(', ') : '—'}</td>
                        <td>{String(p.visibility || 'published') === 'published' && <button className="icon-button" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => void retryTranscode(p.id)}>Retry Transcode</button>}</td>
                      </tr>
                    );
                  })}
                  {posts.filter((p) => p.media_type !== 'image').length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 16 }}>No video productions.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="section-card">
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 14 }}>Call History</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="media-table">
                <thead><tr><th>Partner</th><th>Direction</th><th>Type</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {callHistory.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 16 }}>No call history yet.</td></tr>
                  ) : callHistory.map((c, i) => (
                    <tr key={String(c.id ?? i)}>
                      <td style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <img src={String(c.partner_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200')} style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover' }} alt="" />
                        <span style={{ fontWeight: 700, color: 'white' }}>{String(c.partner_name || 'Unknown')}</span>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{String(c.direction || '')}</td>
                      <td style={{ textTransform: 'capitalize' }}>{String(c.call_type || '')}</td>
                      <td style={{ textTransform: 'capitalize' }}>{String(c.status || '')}</td>
                      <td style={{ color: 'var(--text-dim)', fontSize: 11 }}>{String(c.created_at || '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop" id="modalPayoutRequest" style={{ display: payoutOpen ? 'flex' : 'none' }} onClick={(e) => { if (e.target === e.currentTarget) setPayoutOpen(false); }}>
        <div className="modal-dialog">
          <div className="modal-header-bar">
            <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>{ICON_DOLLAR} Request Creator Earnings Payout</span>
            <button onClick={() => setPayoutOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
          </div>
          <form onSubmit={handlePayoutSubmit} style={{ padding: 24 }}>
            <div className="form-group">
              <label className="form-label">Available Balance</label>
              <input type="text" id="payoutAvailableDisplay" className="form-input" readOnly value={money(mon?.available_payout)} />
            </div>
            <div className="form-group">
              <label className="form-label">Request Amount (USD, Min $50.00)</label>
              <input type="number" step="0.01" id="payoutAmountInput" className="form-input" min="50" max={Number(mon?.available_payout || 0)} placeholder="50.00" required value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} />
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>This records a request only. Payment is completed by an administrator outside this app.</div>
            </div>
            <div className="form-group">
              <label className="form-label">Payout Method &amp; Account Details</label>
              <textarea id="payoutAccountInfo" className="form-textarea" rows={3} placeholder="e.g. MTN Mobile Money: +250 788 123 456 (Jean Habimana) or Bank of Kigali Account #000123456" required value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} />
            </div>
            <button type="submit" className="btn-ig-gradient" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>Submit Payout Request</button>
          </form>
        </div>
      </div>

      <div className="modal-backdrop" id="modalProfile" style={{ display: profileOpen ? 'flex' : 'none' }} onClick={(e) => { if (e.target === e.currentTarget) setProfileOpen(false); }}>
        <div className="modal-dialog">
          <div className="modal-header-bar">
            <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>{ICON_EDIT} Update Creator Profile</span>
            <button onClick={() => setProfileOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
          </div>
          <form onSubmit={handleProfileUpdate} style={{ padding: 24 }}>
            <div className="form-group">
              <label className="form-label">Profile Photo</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                <img
                  src={avatarPreview || avatar}
                  alt="Profile photo preview"
                  style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }}
                />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {avatarPreview ? 'New photo from your computer' : 'Current photo'}
                </span>
              </div>
              <label className="form-label" htmlFor="editAvatarFile">From Local Computer</label>
              <input
                type="file"
                id="editAvatarFile"
                name="avatar_file"
                className="form-input"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={onAvatarFileChange}
              />
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
                JPG, PNG, WEBP or GIF up to 8 MB.
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="editAvatarUrl">Or From an Online Image URL / App Media</label>
              <input
                type="text"
                id="editAvatarUrl"
                name="avatar_url"
                className="form-input"
                placeholder="https://example.com/your-photo.jpg or /uploads/images/photo.jpg"
              />
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
                Leave both photo fields empty to keep the current photo.
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Display Name</label>
              <input type="text" id="editName" name="name" className="form-input" defaultValue={user.name} required />
            </div>
            <div className="form-group">
              <label className="form-label">Specialty / Role Tag</label>
              <input type="text" id="editSpecialty" name="specialty" className="form-input" defaultValue={String(user.specialty || '')} />
            </div>
            <div className="form-group">
              <label className="form-label">Gear &amp; Equipment</label>
              <input type="text" id="editGear" name="gear" className="form-input" defaultValue={String(user.gear || '')} />
            </div>
            <div className="form-group">
              <label className="form-label">Bio</label>
              <textarea id="editBio" name="bio" className="form-textarea" rows={3} defaultValue={String(user.bio || '')} />
            </div>
            <button type="submit" className="btn-ig-gradient" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>Save Changes</button>
          </form>
        </div>
      </div>
    </>
  );
}
