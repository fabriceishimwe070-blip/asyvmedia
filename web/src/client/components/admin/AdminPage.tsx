'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/client/AppContext';
import { api, apiGet, errorMessage } from '@/client/api';
import { ThemeSelector } from '@/client/components/ThemeSelector';
import { AdminAccessDenied } from './AdminAccessDenied';
import { adminBytes, escapeHtml, fmtMoney } from './utils';

type Tab = 'monetization' | 'users' | 'audit' | 'downloads' | 'transcode';

type Row = Record<string, unknown>;

export function AdminPage() {
  const { user, setUser, toast } = useApp();
  const [tab, setTab] = useState<Tab>('monetization');
  const [stats, setStats] = useState<Row | null>(null);
  const [payouts, setPayouts] = useState<Row[]>([]);
  const [users, setUsers] = useState<Row[]>([]);
  const [auditLogs, setAuditLogs] = useState<Row[]>([]);
  const [downloadRequests, setDownloadRequests] = useState<Row[]>([]);
  const [downloadLogs, setDownloadLogs] = useState<Row[]>([]);
  const [transcodeJobs, setTranscodeJobs] = useState<Row[]>([]);
  const [engine, setEngine] = useState<Row | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const isAdmin = user?.role === 'admin';

  const markLoading = (key: string, value: boolean) =>
    setLoading((prev) => ({ ...prev, [key]: value }));

  const loadAdminStats = useCallback(async () => {
    try {
      const data = await apiGet<{ stats?: Row }>('admin_get_stats');
      setStats(data.stats ?? null);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  }, [toast]);

  const loadAdminFinancials = useCallback(async () => {
    markLoading('payouts', true);
    try {
      const data = await apiGet<{ payout_requests?: Row[] }>('admin_get_financial_overview');
      setPayouts(Array.isArray(data.payout_requests) ? data.payout_requests : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('payouts', false);
    }
  }, [toast]);

  const loadAdminUsers = useCallback(async () => {
    markLoading('users', true);
    try {
      const data = await apiGet<{ users?: Row[] }>('admin_get_users');
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('users', false);
    }
  }, [toast]);

  const loadAdminAudit = useCallback(async () => {
    markLoading('audit', true);
    try {
      const data = await apiGet<{ logs?: Row[] }>('admin_get_audit_logs');
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('audit', false);
    }
  }, [toast]);

  const loadDownloadRequests = useCallback(async () => {
    markLoading('dlRequests', true);
    try {
      const data = await apiGet<{ requests?: Row[] }>('admin_list_download_requests');
      setDownloadRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('dlRequests', false);
    }
  }, [toast]);

  const loadDownloadLogs = useCallback(async () => {
    markLoading('dlLogs', true);
    try {
      const data = await apiGet<{ downloads?: Row[] }>('admin_download_logs');
      setDownloadLogs(Array.isArray(data.downloads) ? data.downloads : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('dlLogs', false);
    }
  }, [toast]);

  const loadTranscode = useCallback(async () => {
    markLoading('transcode', true);
    try {
      const [queue, engineStatus] = await Promise.all([
        apiGet<{ jobs?: Row[]; engine?: Row }>('admin_get_transcode_queue'),
        apiGet<{ engine?: Row }>('media_engine_status'),
      ]);
      setTranscodeJobs(Array.isArray(queue.jobs) ? queue.jobs : []);
      setEngine((queue.engine as Row | undefined) ?? (engineStatus.engine as Row | undefined) ?? null);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      markLoading('transcode', false);
    }
  }, [toast]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadAdminStats();
    void loadAdminFinancials();
  }, [isAdmin, loadAdminStats, loadAdminFinancials]);

  useEffect(() => {
    if (!isAdmin) return;
    if (tab === 'monetization') void loadAdminFinancials();
    if (tab === 'users') void loadAdminUsers();
    if (tab === 'audit') void loadAdminAudit();
    if (tab === 'downloads') {
      void loadDownloadRequests();
      void loadDownloadLogs();
    }
    if (tab === 'transcode') void loadTranscode();
  }, [tab, isAdmin, loadAdminFinancials, loadAdminUsers, loadAdminAudit, loadDownloadRequests, loadDownloadLogs, loadTranscode]);

  const processPayout = async (id: unknown, status: 'completed' | 'rejected') => {
    const requestId = Number(id);
    if (!Number.isFinite(requestId) || requestId <= 0) return;
    const note = window.prompt(`Notes for payout (${status}):`, 'Disbursed via bank transfer.');
    if (note === null) return;
    try {
      await api('admin_process_payout', { request_id: requestId, status, notes: note || '' });
      await Promise.all([loadAdminFinancials(), loadAdminStats()]);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const deleteUser = async (id: unknown) => {
    const userId = Number(id);
    if (!Number.isFinite(userId) || userId <= 0) return;
    if (!window.confirm('Permanently remove user?')) return;
    try {
      await api('admin_delete_user', { user_id: userId });
      await Promise.all([loadAdminUsers(), loadAdminStats()]);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const openBroadcastModal = async () => {
    const title = window.prompt('Broadcast Title:', '🛡️ Official ASYVMEDIA Announcement');
    if (!title) return;
    const msg = window.prompt('Broadcast Message Body:');
    if (!msg) return;
    try {
      const data = await api<{ recipients_count?: number }>('admin_send_broadcast', { title, message: msg });
      window.alert(`Announcement delivered to ${Number(data.recipients_count ?? 0)} users.`);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const handleAdminLogout = async () => {
    try {
      await api('logout');
    } catch {
      // still redirect
    }
    setUser(null);
    window.ASYV_LOGGED_IN = false;
    window.ASYV_ROLE = 'guest';
    window.location.href = '/';
  };

  const decideDownloadRequest = async (id: unknown, decision: 'accepted' | 'rejected') => {
    const requestId = Number(id);
    if (!Number.isFinite(requestId) || requestId <= 0) return;
    const message = notes[String(requestId)] ?? '';
    try {
      const data = await api<{ success?: boolean; error?: string }>('admin_decide_download_request', {
        request_id: requestId,
        decision,
        message,
      });
      if (data.success === false) window.alert(String(data.error || 'The decision could not be saved.'));
      await loadDownloadRequests();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const processTranscodeQueue = async () => {
    try {
      await api('admin_process_transcode_queue');
      await loadTranscode();
      toast('Transcode queue processed.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const backfillTranscode = async () => {
    try {
      const data = await api<{ message?: string }>('admin_transcode_backfill', { limit: 12 });
      await loadTranscode();
      if (data.message) window.alert(String(data.message));
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const runTranscodeJob = async (jobId: unknown) => {
    const id = Number(jobId);
    if (!Number.isFinite(id) || id <= 0) return;
    try {
      await api('transcode_run', { job_id: id });
      await loadTranscode();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  if (!isAdmin) return <AdminAccessDenied />;

  return (
    <>
      <header className="yt-header">
        <div className="header-left">
          <Link href="/" className="brand-badge">
            <div className="brand-logo-icon">🛡️</div>
            <div>
              <span className="brand-title">ASYVMEDIA</span>
              <span className="brand-region-tag">ADMIN SUPER-CONTROL</span>
            </div>
          </Link>
        </div>

        <div className="header-right">
          <ThemeSelector loggedIn />
          <Link href="/live" className="icon-button" style={{ color: '#ef4444' }}>🔴 Live Console</Link>
          <Link href="/admin/members" className="icon-button" style={{ color: '#38bdf8' }}>➕ Register Members</Link>
          <Link href="/member" className="icon-button">🎬 Creator Studio</Link>
          <Link href="/" className="icon-button">← Back to Feed</Link>
          <button className="icon-button" onClick={() => void handleAdminLogout()}>Sign Out</button>
        </div>
      </header>

      <div className="admin-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#fb7185', textTransform: 'uppercase' }}>Super-Administrator Operations</div>
            <h1 style={{ fontSize: 26, fontWeight: 900, color: 'white' }}>Executive Oversight &amp; Financial Control</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-ig-gradient" onClick={() => void openBroadcastModal()}>📢 Global Announcement</button>
          </div>
        </div>

        <div className="admin-stat-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-title">Total Users</div>
            <div className="admin-stat-num" id="statTotalUsers">{stats ? String(stats.total_users ?? '...') : '...'}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-title" style={{ color: '#38bdf8' }}>Media Members</div>
            <div className="admin-stat-num" style={{ color: '#38bdf8' }} id="statMemberUsers">{stats ? String(stats.member_users ?? '...') : '...'}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-title">Total Productions</div>
            <div className="admin-stat-num" id="statTotalPosts">{stats ? String(stats.total_posts ?? '...') : '...'}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-title" style={{ color: '#34d399' }}>Creator Net Earnings</div>
            <div className="admin-stat-num" style={{ color: '#34d399' }} id="statCreatorEarnings">{stats ? fmtMoney(stats.creator_total_earnings) : '$0.00 USD'}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-title" style={{ color: '#f43f5e' }}>Platform Net Profit</div>
            <div className="admin-stat-num" style={{ color: '#f43f5e' }} id="statPlatformProfit">{stats ? fmtMoney(stats.net_platform_revenue) : '$0.00 USD'}</div>
          </div>
        </div>

        <div className="admin-tabs-bar">
          <button className={`admin-tab-btn${tab === 'monetization' ? ' active' : ''}`} id="tabMonetization" onClick={() => setTab('monetization')}>💰 Payouts &amp; Monetization</button>
          <button className={`admin-tab-btn${tab === 'users' ? ' active' : ''}`} id="tabUsers" onClick={() => setTab('users')}>👥 User Directory</button>
          <button className={`admin-tab-btn${tab === 'audit' ? ' active' : ''}`} id="tabAudit" onClick={() => setTab('audit')}>📜 Financial Audit Logs</button>
          <button className={`admin-tab-btn${tab === 'downloads' ? ' active' : ''}`} id="tabDownloads" onClick={() => setTab('downloads')}>
            <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg> Download Access
          </button>
          <button className={`admin-tab-btn${tab === 'transcode' ? ' active' : ''}`} id="tabTranscode" onClick={() => setTab('transcode')}>🎞️ Transcode Queue</button>
        </div>

        <div className="admin-section" id="secMonetization" style={{ display: tab === 'monetization' ? 'block' : 'none' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }}>Pending Creator Payout Requests (Min $50.00)</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead>
                <tr><th>Ref</th><th>Creator</th><th>Amount</th><th>Account Details</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody id="adminPayoutsTbody">
                {loading.payouts ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading payouts...</td></tr>
                ) : payouts.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>No payout requests.</td></tr>
                ) : payouts.map((p) => {
                  const status = String(p.status ?? '');
                  return (
                    <tr key={String(p.id)}>
                      <td style={{ fontFamily: 'monospace' }}>{String(p.request_ref ?? '')}</td>
                      <td><strong>{String(p.creator_name ?? '')}</strong></td>
                      <td><strong>${Number(p.amount ?? 0).toFixed(2)} USD</strong></td>
                      <td><span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{String(p.admin_notes ?? 'Direct details')}</span></td>
                      <td><span className={`badge-status ${status === 'completed' ? 'status-active' : 'status-pending'}`}>{status.toUpperCase()}</span></td>
                      <td>
                        {status === 'requested' ? (
                          <>
                            <button className="btn-ig-gradient" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void processPayout(p.id, 'completed')}>Disburse</button>{' '}
                            <button className="btn-danger-sm" onClick={() => void processPayout(p.id, 'rejected')}>Decline</button>
                          </>
                        ) : <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Processed</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="admin-section" id="secUsers" style={{ display: tab === 'users' ? 'block' : 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white' }}>Platform User Accounts</h3>
            <Link href="/admin/members" className="btn-ig-gradient" style={{ padding: '7px 16px', fontSize: 12 }}>➕ Register New Member</Link>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Subscribers</th><th>Posts</th><th>Action</th></tr></thead>
              <tbody id="adminUsersTbody">
                {loading.users ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading users...</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>No users found.</td></tr>
                ) : users.map((u) => {
                  const role = String(u.role ?? '');
                  return (
                    <tr key={String(u.id)}>
                      <td><strong>{String(u.name ?? '')}</strong></td>
                      <td>@{String(u.username ?? 'user')}</td>
                      <td><span className={`badge-status ${role === 'admin' ? 'status-expired' : 'status-active'}`}>{role.toUpperCase()}</span></td>
                      <td>{Number(u.subscribers_count || 0).toLocaleString()}</td>
                      <td>{String(u.posts_count ?? 0)}</td>
                      <td>
                        {role !== 'admin' ? (
                          <button className="btn-danger-sm" onClick={() => void deleteUser(u.id)}>Remove</button>
                        ) : <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Super Admin</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="admin-section" id="secAudit" style={{ display: tab === 'audit' ? 'block' : 'none' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }}>Financial &amp; Admin Action Audit Trail</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead><tr><th>ID</th><th>Admin</th><th>Action</th><th>Target</th><th>IP Address</th><th>Timestamp</th></tr></thead>
              <tbody id="adminAuditTbody">
                {loading.audit ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading audit trail...</td></tr>
                ) : auditLogs.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>No audit logs.</td></tr>
                ) : auditLogs.map((l) => (
                  <tr key={String(l.id)}>
                    <td>#{String(l.id ?? '')}</td>
                    <td>{String(l.admin_name ?? 'System / Automated')}</td>
                    <td><strong>{String(l.action ?? '')}</strong></td>
                    <td>{String(l.target_type ?? '')} #{String(l.target_id ?? '')}</td>
                    <td style={{ fontFamily: 'monospace' }}>{String(l.ip_address ?? '')}</td>
                    <td style={{ fontSize: 11, color: 'var(--text-dim)' }}>{String(l.created_at ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="admin-section" id="secDownloads" style={{ display: tab === 'downloads' ? 'block' : 'none' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 6 }}>Subscription requests for download access</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>Only viewers you accept here can download productions. Your message is delivered to them as a notification.</p>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead><tr><th>Name / Email</th><th>Account</th><th>Status</th><th>Downloads</th><th>Requested</th><th>Decision</th></tr></thead>
              <tbody id="dlRequestsTbody">
                {loading.dlRequests ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading requests...</td></tr>
                ) : downloadRequests.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Nobody has asked for download access yet.</td></tr>
                ) : downloadRequests.map((r) => {
                  const status = String(r.status ?? '');
                  const id = String(r.id ?? '');
                  return (
                    <tr key={id}>
                      <td>
                        <strong>{String(r.subscriber_name ?? '')}</strong><br />
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{String(r.subscriber_email ?? '')}</span>
                      </td>
                      <td>
                        {String(r.account_name ?? '')}<br />
                        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>@{String(r.account_username ?? 'user')} - {String(r.account_role ?? '')}</span>
                      </td>
                      <td>
                        <span className={`badge-status ${status === 'accepted' ? 'status-active' : (status === 'rejected' ? 'status-expired' : 'status-pending')}`}>{status.toUpperCase()}</span>
                        {r.admin_note ? <><br /><span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Note: {String(r.admin_note)}</span></> : null}
                      </td>
                      <td>{Number(r.downloads_count || 0)}</td>
                      <td style={{ fontSize: 11, color: 'var(--text-dim)' }}>{String(r.requested_at ?? '')}</td>
                      <td>
                        <input
                          type="text"
                          id={`dlNote-${id}`}
                          className="form-input"
                          placeholder="Message sent back to the viewer"
                          style={{ fontSize: 12, marginBottom: 6 }}
                          value={notes[id] ?? ''}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [id]: e.target.value }))}
                        />
                        <button className="btn-ig-gradient" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => void decideDownloadRequest(r.id, 'accepted')}>Accept</button>{' '}
                        <button className="btn-danger-sm" onClick={() => void decideDownloadRequest(r.id, 'rejected')}>Reject</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', margin: '26px 0 6px' }}>Download activity</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>Every file that left the platform, with who took it and when.</p>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead><tr><th>When</th><th>Who</th><th>Production</th><th>File</th><th>Size</th><th>IP</th></tr></thead>
              <tbody id="dlLogsTbody">
                {loading.dlLogs ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading downloads...</td></tr>
                ) : downloadLogs.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Nothing has been downloaded yet.</td></tr>
                ) : downloadLogs.map((d, i) => (
                  <tr key={String(d.id ?? i)}>
                    <td style={{ fontSize: 11, color: 'var(--text-dim)' }}>{String(d.created_at ?? '')}</td>
                    <td>
                      <strong>{String(d.downloader_name ?? 'deleted user')}</strong><br />
                      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{String(d.downloader_email ?? '')}</span>
                    </td>
                    <td>
                      {String(d.post_title ?? 'deleted production')}<br />
                      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>by {String(d.creator_name ?? '-')}</span>
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{String(d.file_name ?? '')}</td>
                    <td>{adminBytes(d.filesize_bytes)}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{String(d.ip_address ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="admin-section" id="secTranscode" style={{ display: tab === 'transcode' ? 'block' : 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 6 }}>Transcode Queue &amp; Media Engine</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Engine: {engine?.available ? 'Available' : 'Unavailable'}{engine?.requirement ? ` — ${String(engine.requirement)}` : ''}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn-ig-gradient" style={{ padding: '7px 14px', fontSize: 12 }} onClick={() => void processTranscodeQueue()}>Process Queue</button>
              <button className="icon-button" onClick={() => void backfillTranscode()}>Backfill</button>
              <button className="icon-button" onClick={() => void loadTranscode()}>Refresh</button>
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="media-table">
              <thead><tr><th>Job</th><th>Post</th><th>Creator</th><th>Status</th><th>Renditions</th><th>Action</th></tr></thead>
              <tbody id="adminTranscodeTbody">
                {loading.transcode ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>Loading transcode queue...</td></tr>
                ) : transcodeJobs.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 30 }}>No transcode jobs.</td></tr>
                ) : transcodeJobs.map((j) => (
                  <tr key={String(j.id)}>
                    <td>#{String(j.id ?? '')}</td>
                    <td><strong>{String(j.title ?? '')}</strong><br /><span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{String(j.media_type ?? '')}</span></td>
                    <td>{String(j.creator_name ?? '')}</td>
                    <td><span className={`badge-status ${String(j.status) === 'done' ? 'status-active' : 'status-pending'}`}>{String(j.status ?? '').toUpperCase()}</span>{j.error_message ? <><br /><span style={{ fontSize: 11, color: '#fca5a5' }}>{String(j.error_message)}</span></> : null}</td>
                    <td>{String(j.renditions_ready ?? 0)}</td>
                    <td><button className="btn-ig-gradient" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void runTranscodeJob(j.id)}>Run</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
