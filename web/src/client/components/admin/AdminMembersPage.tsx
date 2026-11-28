'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '@/client/AppContext';
import { api, apiGet, errorMessage } from '@/client/api';
import { ThemeSelector } from '@/client/components/ThemeSelector';
import { AdminAccessDenied } from './AdminAccessDenied';

type Row = Record<string, unknown>;

export function AdminMembersPage() {
  const { user, toast } = useApp();
  const isAdmin = user?.role === 'admin';
  const [users, setUsers] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'member'>('all');

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ users?: Row[] }>('admin_get_users');
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (isAdmin) void loadMembers();
  }, [isAdmin, loadMembers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const role = String(u.role ?? '');
      if (role !== 'member' && role !== 'admin') return false;
      if (roleFilter !== 'all' && role !== roleFilter) return false;
      if (!q) return true;
      const hay = `${String(u.name ?? '')} ${String(u.username ?? '')} ${String(u.email ?? '')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [users, search, roleFilter]);

  const createMember = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setCreating(true);
    setMsg(null);
    try {
      const fd = new FormData(form);
      const data = await api<{ success?: boolean; message?: string; error?: string }>('admin_create_member', fd);
      if (data.success) {
        setMsg({ text: String(data.message || 'Member registered.'), ok: true });
        form.reset();
        await loadMembers();
      } else {
        setMsg({ text: String(data.error || 'Could not register member.'), ok: false });
      }
    } catch (error) {
      setMsg({ text: errorMessage(error), ok: false });
    } finally {
      setCreating(false);
    }
  };

  const removeMember = async (id: unknown) => {
    const userId = Number(id);
    if (!Number.isFinite(userId) || userId <= 0) return;
    if (!window.confirm('Remove this member account?')) return;
    try {
      const data = await api<{ success?: boolean; error?: string }>('admin_delete_user', { user_id: userId });
      if (data.success === false) window.alert(String(data.error || 'Could not remove member.'));
      await loadMembers();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  if (!isAdmin) return <AdminAccessDenied />;

  return (
    <div className="am-wrap">
      <div className="am-top">
        <h1 className="am-title">Register Members</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeSelector loggedIn />
          <Link href="/admin" className="icon-button">← Admin Center</Link>
          <Link href="/" className="icon-button">Home</Link>
        </div>
      </div>

      <div className="am-card">
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
          Only you can create member accounts. A registered member can sign in at the member login, upload and publish media, chat, go live and use all member features.
        </p>
        <form id="createMemberForm" onSubmit={(e) => void createMember(e)}>
          <div className="am-grid">
            <div className="form-group"><label className="form-label">Full name</label><input className="form-input" name="name" required /></div>
            <div className="form-group"><label className="form-label">Username</label><input className="form-input" name="username" placeholder="letters, numbers, . _ -" required /></div>
            <div className="form-group"><label className="form-label">Email</label><input className="form-input" type="email" name="email" required /></div>
            <div className="form-group"><label className="form-label">Password (min 6)</label><input className="form-input" type="text" name="password" minLength={6} required /></div>
            <div className="form-group">
              <label className="form-label">Specialty</label>
              <select className="form-select" name="specialty" defaultValue="Cinematographer">
                <option>Cinematographer</option><option>Photographer</option><option>Director</option>
                <option>Editor</option><option>Drone Pilot</option><option>Producer</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn-ig-gradient" id="createBtn" disabled={creating}>
            {creating ? 'Registering...' : 'Register Member'}
          </button>
          <div className="am-msg" id="createMsg" style={{ color: msg ? (msg.ok ? '#4ade80' : '#fca5a5') : undefined }}>
            {msg?.text}
          </div>
        </form>
      </div>

      <div className="am-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Registered members</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className="form-input"
              placeholder="Search name, username, email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ minWidth: 220 }}
              aria-label="Search members"
            />
            <select className="form-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'member')} aria-label="Filter by role">
              <option value="all">All roles</option>
              <option value="member">Members</option>
              <option value="admin">Admins</option>
            </select>
          </div>
        </div>
        <div className="am-scroll">
          <table className="am-table">
            <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Role</th><th>Posts</th><th></th></tr></thead>
            <tbody id="memberRows">
              {loading ? (
                <tr><td colSpan={6} style={{ color: 'var(--text-dim)' }}>Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ color: 'var(--text-dim)' }}>No members yet.</td></tr>
              ) : filtered.map((u) => {
                const role = String(u.role ?? '');
                return (
                  <tr key={String(u.id)}>
                    <td>{String(u.name ?? '')}</td>
                    <td>{String(u.username ?? '')}</td>
                    <td>{String(u.email ?? '')}</td>
                    <td>{role}</td>
                    <td>{Number(u.posts_count || 0)}</td>
                    <td>{role === 'member' ? <button className="btn-danger-sm" onClick={() => void removeMember(u.id)}>Remove</button> : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
