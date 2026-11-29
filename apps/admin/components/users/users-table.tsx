'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { PLATFORM_ROLES, type AdminUserDto, type AdminUsersPageDto } from '@impactalign/types';
import { Badge, Button, Card } from '@impactalign/ui';
import { adminUsersApi, authApi } from '@impactalign/api-client';
import { reason } from '../../lib/errors';

type Role = AdminUserDto['roles'][number];
const box = 'rounded-md border border-navy-700 p-2';

export function UsersTable() {
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUsersPageDto | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await authApi.me();
      setData(await adminUsersApi.list({ search: applied, page }));
      setError(null);
    } catch (cause) {
      setError(reason(cause));
      setData({ items: [], total: 0, page, pageSize: 25 });
    }
  }, [applied, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the awaited request, not synchronously
    void load();
  }, [load]);

  async function saveRoles(id: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await adminUsersApi.setRoles(id, roles);
      setMessage('Roles saved.');
      setEditing(null);
      await load();
    } catch (cause) {
      setError(reason(cause));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (role: Role) =>
    setRoles((current) =>
      current.includes(role) ? current.filter((r) => r !== role) : [...current, role],
    );

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl font-bold text-navy-900">Users</h1>
        <p className="mt-2 text-navy-800">
          <Link href="/console" className="underline underline-offset-4">
            Back to console
          </Link>
        </p>
        <p className="mt-2 max-w-2xl text-sm text-navy-700">
          You cannot change your own roles. Only a super admin can change staff accounts or grant
          staff roles.
        </p>
      </header>

      <Card className="flex flex-wrap items-end gap-3">
        <label className="font-semibold text-navy-900">
          Search email or name
          <input
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`mt-1 block ${box}`}
          />
        </label>
        <Button
          onClick={() => {
            setPage(1);
            setApplied(search.trim());
          }}
        >
          Search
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
      {message && <p role="status">{message}</p>}
      {data === null && <p role="status">Loading...</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-navy-700 text-navy-900">
                <th className="p-2">Email</th>
                <th className="p-2">Name</th>
                <th className="p-2">Roles</th>
                <th className="p-2">Email verified</th>
                <th className="p-2">Joined</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => (
                <FragmentRows
                  key={user.id}
                  user={user}
                  editing={editing === user.id}
                  roles={roles}
                  busy={busy}
                  onEdit={() => {
                    setEditing(user.id);
                    setRoles([...user.roles]);
                    setMessage(null);
                    setError(null);
                  }}
                  onCancel={() => setEditing(null)}
                  onToggle={toggle}
                  onSave={() => saveRoles(user.id)}
                />
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && <p className="mt-3">No users found.</p>}
        </div>
      )}

      {data && (
        <div className="flex items-center gap-3">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm">
            Page {page} of {pages} ({data.total} users)
          </span>
          <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

function FragmentRows({
  user,
  editing,
  roles,
  busy,
  onEdit,
  onCancel,
  onToggle,
  onSave,
}: {
  readonly user: AdminUserDto;
  readonly editing: boolean;
  readonly roles: Role[];
  readonly busy: boolean;
  readonly onEdit: () => void;
  readonly onCancel: () => void;
  readonly onToggle: (role: Role) => void;
  readonly onSave: () => void;
}) {
  return (
    <>
      <tr className="border-b border-navy-100 align-top">
        <td className="p-2">{user.email}</td>
        <td className="p-2">{user.displayName}</td>
        <td className="p-2">
          <div className="flex flex-wrap gap-1">
            {user.roles.map((role) => (
              <Badge key={role} tone="neutral">
                {role}
              </Badge>
            ))}
          </div>
        </td>
        <td className="p-2">{user.emailVerified ? 'Yes' : 'No'}</td>
        <td className="p-2">{user.createdAt.slice(0, 10)}</td>
        <td className="p-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={`Edit roles of ${user.email}`}
            onClick={onEdit}
          >
            Edit roles
          </Button>
        </td>
      </tr>
      {editing && (
        <tr className="border-b border-navy-100">
          <td colSpan={6} className="p-3">
            <fieldset className="space-y-2">
              <legend className="font-semibold text-navy-900">Roles of {user.email}</legend>
              <div className="flex flex-wrap gap-4">
                {PLATFORM_ROLES.map((role) => (
                  <label key={role} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={roles.includes(role)}
                      onChange={() => onToggle(role)}
                    />
                    {role}
                  </label>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={onSave} disabled={busy || roles.length === 0}>
                  Save roles
                </Button>
                <Button variant="outline" onClick={onCancel} disabled={busy}>
                  Cancel
                </Button>
              </div>
            </fieldset>
          </td>
        </tr>
      )}
    </>
  );
}
