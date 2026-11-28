'use client';

import type { DeviceOption } from './types';
import { HeartIcon, RecordIcon } from './icons';

const CATEGORIES = [
  'Live Streams',
  'Landscape',
  'Street Cinema',
  'Nature & Wildlife',
  'Architectural',
  'Cinematic Reel',
];

export function BroadcasterModal({
  open,
  title,
  category,
  camera,
  microphone,
  cameras,
  microphones,
  deviceError,
  launching,
  onTitle,
  onCategory,
  onCamera,
  onMicrophone,
  onClose,
  onLaunch,
}: {
  open: boolean;
  title: string;
  category: string;
  camera: string;
  microphone: string;
  cameras: DeviceOption[];
  microphones: DeviceOption[];
  deviceError: string;
  launching: boolean;
  onTitle: (value: string) => void;
  onCategory: (value: string) => void;
  onCamera: (value: string) => void;
  onMicrophone: (value: string) => void;
  onClose: () => void;
  onLaunch: () => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" id="modalBroadcaster">
      <div className="modal-dialog" style={{ maxWidth: 580 }}>
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>
            {RecordIcon} Broadcaster Studio: Audio &amp; Video Capture
          </span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: 24, fontSize: 13, color: 'var(--text-muted)' }}>
          <p>Grant camera and microphone permissions to start broadcasting. Your camera and sound are uploaded as short WebM chunks that viewers receive through this app.</p>

          <div className="form-group" style={{ marginTop: 14 }}>
            <label className="form-label" htmlFor="liveInputTitle">Broadcast Title</label>
            <input
              type="text"
              id="liveInputTitle"
              className="form-input"
              placeholder="e.g. Live Q&A from the Cinema Village"
              value={title}
              onChange={(event) => onTitle(event.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="liveInputCategory">Category</label>
            <select id="liveInputCategory" className="form-select" value={category} onChange={(event) => onCategory(event.target.value)}>
              {CATEGORIES.map((option) => <option value={option} key={option}>{option}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="cameraDeviceSelect">Select Camera Input Device</label>
            <select id="cameraDeviceSelect" className="form-select" value={camera} onChange={(event) => onCamera(event.target.value)}>
              {cameras.length === 0 ? <option value="">Default System Camera</option> : null}
              {cameras.map((option) => <option value={option.value} key={option.value || 'cam'}>{option.label}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="micDeviceSelect">Select Microphone Input Device</label>
            <select id="micDeviceSelect" className="form-select" value={microphone} onChange={(event) => onMicrophone(event.target.value)}>
              {microphones.length === 0 ? <option value="">Default Microphone</option> : null}
              {microphones.map((option) => <option value={option.value} key={option.value || 'mic'}>{option.label}</option>)}
            </select>
          </div>

          <div id="deviceErrorMessage" style={{ display: deviceError ? 'block' : 'none', padding: 10, background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', borderRadius: 8, color: '#fca5a5', fontSize: 12, marginTop: 12 }}>
            {deviceError}
          </div>

          <button
            className="btn-ig-gradient"
            id="btnLaunchLive"
            style={{ width: '100%', justifyContent: 'center', marginTop: 18, padding: 13, fontSize: 14 }}
            disabled={launching}
            onClick={onLaunch}
          >
            {launching ? 'Requesting Camera & Mic Access...' : 'Start Live Stream Broadcast'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndStreamModal({
  open,
  ending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  ending: boolean;
  onClose: () => void;
  onConfirm: (savePublicly: number) => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" id="modalEndStreamAction">
      <div className="modal-dialog" style={{ maxWidth: 520 }}>
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>⏹ End Live Broadcast</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: 24, textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--ig-pink)' }}><path d="m23 7-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: 'white', marginBottom: 8 }}>
            Do you want to make this live stream available on your public page after ending?
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
            Choosing <strong>Save and Publish</strong> will save the recorded video, title, and audio to the database, making it available as a normal video on your channel and public feed.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              className="btn-ig-gradient"
              style={{ justifyContent: 'center', padding: 12, fontSize: 14 }}
              disabled={ending}
              onClick={() => onConfirm(1)}
            >
              ✔ Save and Publish as Video Post
            </button>
            <button
              className="icon-button"
              style={{ justifyContent: 'center', padding: '12px', fontSize: 13, borderColor: 'rgba(255,255,255,0.15)' }}
              disabled={ending}
              onClick={() => onConfirm(0)}
            >
              ✖ Don&apos;t Save Publicly (End Stream Only)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const TIERS = [
  { value: 'blue', label: 'Blue highlight' },
  { value: 'green', label: 'Green highlight' },
  { value: 'gold', label: 'Gold highlight' },
  { value: 'orange', label: 'Orange highlight' },
  { value: 'magenta', label: 'Magenta highlight' },
];

export function SuperChatModal({
  open,
  tier,
  message,
  sending,
  onTier,
  onMessage,
  onClose,
  onSend,
}: {
  open: boolean;
  tier: string;
  message: string;
  sending: boolean;
  onTier: (value: string) => void;
  onMessage: (value: string) => void;
  onClose: () => void;
  onSend: () => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" id="modalSuperChat">
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: '#fbbf24' }}>{HeartIcon} Highlight a Live Message</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: 20 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
            Highlight a message in the live chat. This local demo does not process payments.
          </p>
          <div className="form-group">
            <label className="form-label" htmlFor="scTier">Highlight colour</label>
            <select id="scTier" className="form-select" value={tier} onChange={(event) => onTier(event.target.value)}>
              {TIERS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="scMsg">Message</label>
            <textarea id="scMsg" className="form-textarea" rows={3} placeholder="Message to be pinned in live stream..." value={message} onChange={(event) => onMessage(event.target.value)} />
          </div>
          <button className="btn-ig-gradient" style={{ width: '100%', justifyContent: 'center' }} disabled={sending} onClick={onSend}>
            Pin Message in Live Chat
          </button>
        </div>
      </div>
    </div>
  );
}
