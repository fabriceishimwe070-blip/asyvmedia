'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiCallError, apiForm, apiGet, errorMessage } from '../../../api';
import { useApp } from '../../../AppContext';
import { wait } from './helpers';

declare global {
  interface Window {
    _asyvPubToken?: string | null;
  }
}

const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
const CATEGORIES = [
  { value: 'Landscape', label: 'Landscape' },
  { value: 'Street', label: 'Street Cinema' },
  { value: 'Nature', label: 'Nature & Wildlife' },
  { value: 'Architectural', label: 'Architectural' },
  { value: 'Cinematic Reel', label: 'Cinematic Reel' },
  { value: 'Commercial', label: 'Commercial' },
];

interface CallOptions {
  tries?: number;
  timeout?: number;
  allow409?: boolean;
}

interface UploadStatus {
  received?: number;
  success?: boolean;
  post_id?: number;
  file_saved?: boolean;
}

interface UploadInfo {
  max_chunk_bytes?: number;
}

interface PublishResult {
  message?: string;
  duplicate?: boolean;
  post_id?: number;
}

function randomUploadId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function waitOnline(): Promise<void> {
  if (navigator.onLine) return Promise.resolve();
  return new Promise((resolve) => window.addEventListener('online', () => resolve(), { once: true }));
}

async function upCall<T>(
  action: string,
  form: FormData | null,
  setNote: (note: string) => void,
  options: CallOptions = {},
): Promise<T> {
  const maxTries = options.tries ?? 8;
  for (let attempt = 0; ; attempt++) {
    if (!navigator.onLine) setNote('Waiting for connection...');
    await waitOnline();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), options.timeout ?? 120000);
    let data: Record<string, unknown> | null = null;
    let status = 0;
    let networkError = false;
    try {
      const result = form
        ? await apiForm<Record<string, unknown>>(action, form, { signal: controller.signal })
        : await apiGet<Record<string, unknown>>(action, {}, { signal: controller.signal });
      data = result;
      status = 200;
    } catch (error) {
      if (error instanceof ApiCallError) {
        data = error.payload;
        status = error.status;
        networkError = error.status === 0;
        if (error.status === 409 && options.allow409) return { conflict: true, data: error.payload } as T;
      } else {
        networkError = true;
        data = { error: errorMessage(error) };
      }
    } finally {
      window.clearTimeout(timer);
    }
    if (status === 200 && data && !data.error) return data as T;
    const retryable = networkError || UP_RETRY_STATUS.includes(status) || Boolean(data?.retryable);
    if (!retryable || data?.permanent || attempt >= maxTries) {
      const message = typeof data?.error === 'string' && data.error
        ? data.error
        : networkError
          ? 'Network error - connection lost.'
          : `Request failed (HTTP ${status}).`;
      const failure = new Error(message) as Error & { status?: number; data?: Record<string, unknown> };
      failure.status = status;
      failure.data = data ?? undefined;
      throw failure;
    }
    const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
    setNote(`Connection issue - retrying in ${Math.round(delay / 1000)}s (${attempt + 1}/${maxTries})...`);
    await wait(delay);
  }
}

async function uploadInChunks(file: File, setNote: (note: string) => void) {
  const fingerprint = `asyv_up:${file.name}|${file.size}|${file.lastModified}`;
  let id = '';
  try {
    id = window.localStorage.getItem(fingerprint) || '';
  } catch {
    // Storage may be unavailable in private browsing.
  }
  if (!/^[a-f0-9]{32}$/.test(id)) {
    id = randomUploadId();
    try {
      window.localStorage.setItem(fingerprint, id);
    } catch {
      // Continue without persistence.
    }
  }

  const info = await upCall<UploadInfo>('upload_info', null, setNote);
  const chunkSize = Math.max(262144, Math.min(info.max_chunk_bytes || 1048576, 4 * 1048576));
  const statusForm = new FormData();
  statusForm.append('upload_id', id);
  const status = await upCall<UploadStatus>('upload_status', statusForm, setNote);
  let offset = Number(status.received || 0);
  if (offset > file.size) {
    id = randomUploadId();
    offset = 0;
    try {
      window.localStorage.setItem(fingerprint, id);
    } catch {
      // Continue without persistence.
    }
  }

  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkSize);
    const form = new FormData();
    form.append('upload_id', id);
    form.append('offset', String(offset));
    form.append('total_size', String(file.size));
    form.append('chunk', file.slice(offset, end), 'chunk.bin');
    const result = await upCall<UploadStatus & { conflict?: boolean; data?: UploadStatus }>('upload_chunk', form, setNote, { allow409: true });
    if (result.conflict) {
      offset = Number(result.data?.received || 0);
      continue;
    }
    offset = Math.min(file.size, Math.max(end, Number(result.received || end)));
    setNote(`Uploading ${Math.floor((offset / file.size) * 100)}% (${(offset / 1048576).toFixed(1)} / ${(file.size / 1048576).toFixed(1)} MB)`);
  }
  return { id, fingerprint };
}

export function UploadModal({
  open,
  onClose,
  onPublished,
}: {
  open: boolean;
  onClose: () => void;
  onPublished?: () => void;
}) {
  const { toast } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [dropzoneTitle, setDropzoneTitle] = useState('Tap or Click to Select Media');
  const [badge, setBadge] = useState('Detected: Format');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Landscape');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(0);
  const [mediaType, setMediaType] = useState('image');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('Publish Media');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef('');

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const handleFileSelected = useCallback((selected: File | undefined) => {
    if (!selected) return;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    setFile(selected);
    setDropzoneTitle(selected.name);
    setBadge('Detected: Format');
    const url = URL.createObjectURL(selected);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    if (selected.type.startsWith('video/')) {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const seconds = Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0;
        const type = seconds <= 60 ? 'short_video' : 'long_video';
        setDuration(seconds);
        setMediaType(type);
        setBadge(`Detected: ${type === 'short_video' ? 'Vertical Short (≤60s)' : 'Long Cinema (>60s)'} — ${seconds}s`);
      };
      probe.src = url;
    } else if (selected.type.startsWith('image/')) {
      setDuration(0);
      setMediaType('image');
      setBadge('Detected: Still Photo Exhibition');
    }
  }, []);

  const resetForm = useCallback(() => {
    setFile(null);
    setTitle('');
    setCategory('Landscape');
    setDescription('');
    setDuration(0);
    setMediaType('image');
    setDropzoneTitle('Tap or Click to Select Media');
    setBadge('Detected: Format');
    setPreviewUrl('');
    setNote('Publish Media');
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleSubmit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote('Preparing...');

    const form = new FormData();
    form.append('title', title);
    form.append('category', category);
    form.append('description', description);
    form.append('duration_seconds', String(duration));
    form.append('media_type', mediaType);

    let uploadInfo: { id: string; fingerprint: string } | null = null;
    try {
      if (file) {
        uploadInfo = await uploadInChunks(file, setNote);
        setNote('Finalizing...');
        form.append('chunk_upload_id', uploadInfo.id);
        form.append('chunk_original_name', file.name);
        form.append('chunk_total_size', String(file.size));
      }
      if (!window._asyvPubToken) window._asyvPubToken = randomUploadId();
      form.append('publish_token', window._asyvPubToken);

      const result = await upCall<PublishResult>('create_post', form, setNote, { tries: 5, timeout: 300000 });
      if (uploadInfo) {
        try {
          window.localStorage.removeItem(uploadInfo.fingerprint);
        } catch {
          // Nothing to clear.
        }
      }
      window._asyvPubToken = null;
      toast(String(result.message || 'Production published successfully to ASYVMEDIA!'), 'success');
      resetForm();
      onClose();
      onPublished?.();
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (uploadInfo && status === 400) {
        try {
          window.localStorage.removeItem(uploadInfo.fingerprint);
        } catch {
          // Nothing to clear.
        }
      }
      const suffix = uploadInfo && status !== 400
        ? '\n\nProgress is saved - click Publish again to resume without restarting.'
        : '';
      toast(`${errorMessage(error)}${suffix}`, 'error');
    } finally {
      setBusy(false);
      setNote('Publish Media');
    }
  }, [busy, category, description, duration, file, mediaType, onClose, onPublished, resetForm, title, toast]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" id="modalUpload" onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>Upload &amp; Publish Media</span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <form id="uploadPostForm" onSubmit={(event) => void handleSubmit(event)} style={{ padding: 20 }}>
          <div className="form-group">
            <label className="form-label">Select Media File from Device (Phone / Tablet / PC)</label>
            <div className="dropzone-box" onClick={() => fileInputRef.current?.click()}>
              <input
                ref={fileInputRef}
                type="file"
                id="realFileInput"
                name="media_file"
                accept="image/*,video/*"
                style={{ display: 'none' }}
                onChange={(event) => handleFileSelected(event.target.files?.[0])}
              />
              <div style={{ marginBottom: 8, color: '#ffffff', display: 'flex', justifyContent: 'center' }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Select media file">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                  <path d="M12 18v-6" />
                  <path d="M9 15l3-3 3 3" />
                </svg>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'white' }} id="uploadDropzoneTitle">{dropzoneTitle}</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }} id="uploadDropzoneSub">Auto-detects format (Shorts ≤ 60s, Long Cinema &gt; 60s, Photos)</div>
            </div>
          </div>

          <div id="uploadPreviewArea" style={{ display: file ? 'block' : 'none', marginBottom: 14, padding: 12, background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, marginBottom: 6 }} id="uploadDetectedBadge">{badge}</div>
            <div id="uploadPreviewContent" style={{ display: 'flex', justifyContent: 'center', background: '#000', borderRadius: 6, overflow: 'hidden' }}>
              {file && previewUrl ? (
                file.type.startsWith('video/')
                  ? <video src={previewUrl} controls style={{ maxHeight: 180 }} />
                  : <img src={previewUrl} style={{ maxHeight: 180, objectFit: 'contain' }} alt="Selected media preview" />
              ) : null}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Media Title</label>
            <input type="text" name="title" id="uploadTitleInput" className="form-input" placeholder="e.g. Neon Tokyo Midnight Reel" required value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label">Category</label>
            <select name="category" id="uploadCategorySelect" className="form-select" value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Description / Equipment Details</label>
            <textarea name="description" id="uploadDescTextarea" className="form-textarea" rows={3} placeholder="Lenses used, location notes..." value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>

          <input type="hidden" name="duration_seconds" id="uploadDurationInput" value={duration} />
          <input type="hidden" name="media_type" id="uploadMediaTypeInput" value={mediaType} />

          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            <button type="button" className="icon-button" onClick={onClose} style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
            <button type="submit" className="btn-ig-gradient" id="submitUploadBtn" disabled={busy} style={{ flex: 2, justifyContent: 'center' }}>{note}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
