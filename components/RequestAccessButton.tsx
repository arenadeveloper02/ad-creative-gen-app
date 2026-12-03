'use client';

import { useState } from 'react';

export default function RequestAccessButton() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function onClick() {
    if (status === 'loading' || status === 'done') return;
    setStatus('loading');
    setMessage('');
    try {
      const res = await fetch('/api/request-access', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatus('error');
        setMessage(data.error || 'Failed to submit access request.');
        return;
      }
      setStatus('done');
      setMessage(
        data.message ||
          "Request received. Our team is working on it, and you'll be notified once access is granted.",
      );
    } catch {
      setStatus('error');
      setMessage('Failed to submit access request.');
    }
  }

  if (status === 'done') {
    return (
      <>
        <p>{message}</p>
        <button type="button" className="btn block" disabled>
          Request received
        </button>
      </>
    );
  }

  return (
    <>
      {status === 'error' ? <p>{message}</p> : null}
      <button
        type="button"
        className="btn block"
        onClick={() => void onClick()}
        disabled={status === 'loading'}
      >
        {status === 'loading' ? 'Requesting…' : 'Request access'}
      </button>
    </>
  );
}
