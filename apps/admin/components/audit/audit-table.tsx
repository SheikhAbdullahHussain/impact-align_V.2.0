'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AuditEvent, type AuditPageDto } from '@impactalign/types';
import { Badge, Button, Card } from '@impactalign/ui';
import { adminAuditApi, authApi } from '@impactalign/api-client';
import { reason } from '../../lib/errors';

const box = 'mt-1 block rounded-md border border-navy-700 p-2';

export function AuditTable() {
  const [action, setAction] = useState('');
  const [outcome, setOutcome] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState({ action: '', outcome: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditPageDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await authApi.me();
      setData(
        await adminAuditApi.list({
          action: applied.action,
          outcome: applied.outcome,
          from: applied.from ? `${applied.from}T00:00:00.000Z` : '',
          to: applied.to ? `${applied.to}T23:59:59.999Z` : '',
          page,
        }),
      );
      setError(null);
    } catch (cause) {
      setError(reason(cause));
      setData({ items: [], total: 0, page, pageSize: 50 });
    }
  }, [applied, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the awaited request, not synchronously
    void load();
  }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl font-bold text-navy-900">Audit log</h1>
        <p className="mt-2 text-navy-800">
          <Link href="/console" className="underline underline-offset-4">
            Back to console
          </Link>
        </p>
        <p className="mt-2 max-w-2xl text-sm text-navy-700">
          Read only. Entries cannot be edited or deleted. Newest first.
        </p>
      </header>

      <Card className="flex flex-wrap items-end gap-3">
        <label className="font-semibold text-navy-900">
          Action
          <select
            aria-label="Action"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className={box}
          >
            <option value="">All</option>
            {Object.values(AuditEvent).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="font-semibold text-navy-900">
          Outcome
          <select
            aria-label="Outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
            className={box}
          >
            <option value="">All</option>
            <option value="success">success</option>
            <option value="failure">failure</option>
          </select>
        </label>
        <label className="font-semibold text-navy-900">
          From
          <input
            aria-label="From date"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={box}
          />
        </label>
        <label className="font-semibold text-navy-900">
          To
          <input
            aria-label="To date"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={box}
          />
        </label>
        <Button
          onClick={() => {
            setPage(1);
            setApplied({ action, outcome, from, to });
          }}
        >
          Apply filters
        </Button>
      </Card>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-700 bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {data === null && <p role="status">Loading...</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-navy-700 text-navy-900">
                <th className="p-2">Time</th>
                <th className="p-2">Action</th>
                <th className="p-2">Outcome</th>
                <th className="p-2">Actor</th>
                <th className="p-2">Resource</th>
                <th className="p-2">IP</th>
                <th className="p-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => (
                <tr key={entry.id} className="border-b border-navy-100 align-top">
                  <td className="p-2 whitespace-nowrap">
                    {entry.createdAt.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="p-2">{entry.action}</td>
                  <td className="p-2">
                    <Badge tone={entry.outcome === 'success' ? 'teal' : 'gold'}>
                      {entry.outcome}
                    </Badge>
                  </td>
                  <td className="p-2 break-all">{entry.actorId ?? '-'}</td>
                  <td className="p-2 break-all">
                    {entry.resourceType ? `${entry.resourceType}:${entry.resourceId ?? ''}` : '-'}
                  </td>
                  <td className="p-2">{entry.ipAddress ?? '-'}</td>
                  <td className="p-2 break-all text-xs">
                    {Object.keys(entry.metadata).length > 0 ? JSON.stringify(entry.metadata) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && <p className="mt-3">No entries found.</p>}
        </div>
      )}

      {data && (
        <div className="flex items-center gap-3">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm">
            Page {page} of {pages} ({data.total} entries)
          </span>
          <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
