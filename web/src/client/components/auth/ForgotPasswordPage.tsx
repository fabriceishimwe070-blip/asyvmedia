'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { api, errorMessage } from '@/client/api';

type Step = 1 | 2 | 3;

export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>(1);
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleRequestCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    const id = identifier.trim();
    try {
      const data = await api<{ message?: string; code?: string; email?: string }>('request_password_code', {
        identifier: id,
        email: id,
        username: id,
      });
      const resolvedEmail = String(data.email ?? id).trim().toLowerCase();
      setEmail(resolvedEmail);
      setStep(2);
      setMessage(data.message ?? 'Recovery request recorded. Contact an administrator for the code.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setMessage('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      setStep(2);
      return;
    }
    setSubmitting(true);
    try {
      await api('reset_password', {
        email,
        identifier: email,
        username: email,
        code: code.trim(),
        password: newPassword,
        new_password: newPassword,
      });
      setMessage(
        "Your password has been updated! <a href='/login?role=member' style='color: #e1306c; text-decoration: underline; font-weight: 700;'>Return to Login</a>",
      );
      setStep(3);
    } catch (err) {
      setError(errorMessage(err));
      setStep(2);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
    <div className="auth-card">
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div className="brand-logo-icon" style={{ margin: '0 auto 12px', width: 44, height: 44, fontSize: 20 }}>A</div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Creator Password Recovery</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>
          Recover access to your ASYVMEDIA creator channel
        </p>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}
      {message ? <div className="alert alert-success" dangerouslySetInnerHTML={{ __html: message }} /> : null}

      {step === 1 ? (
        <form onSubmit={handleRequestCode}>
          <input type="hidden" name="action" value="request_code" />
          <div className="form-group">
            <label className="form-label" htmlFor="identifier">Username or Channel Email</label>
            <input
              type="text"
              id="identifier"
              name="identifier"
              className="form-input"
              placeholder="e.g. elenavance or elena@lens.com"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
            />
          </div>
          <button type="submit" className="btn-ig-gradient" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} disabled={submitting}>
            {submitting ? 'Requesting...' : 'Request Recovery Code'}
          </button>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={handleResetPassword}>
          <input type="hidden" name="action" value="reset_pass" />
          <input type="hidden" name="email" value={email} />

          <div className="form-group">
            <label className="form-label" htmlFor="code">6-Digit Verification Code</label>
            <input
              type="text"
              id="code"
              name="code"
              className="form-input"
              placeholder="123456"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="new_password">New Password</label>
            <input
              type="password"
              id="new_password"
              name="new_password"
              className="form-input"
              placeholder="Minimum 6 characters"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <button type="submit" className="btn-ig-gradient" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} disabled={submitting}>
            {submitting ? 'Updating...' : 'Update Password & Authenticate'}
          </button>
        </form>
      ) : null}

      <div style={{ textAlign: 'center', marginTop: 24, fontSize: 12 }}>
        <Link href="/login?role=member" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>← Back to ASYVMEDIA Login</Link>
      </div>
    </div>
    </div>
  );
}
