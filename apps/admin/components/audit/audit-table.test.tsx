import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditTable } from './audit-table';

const { me, list } = vi.hoisted(() => ({ me: vi.fn(), list: vi.fn() }));
vi.mock('@impactalign/api-client', () => ({
  authApi: { me },
  adminAuditApi: { list },
  describeError: () => 'Request failed',
}));

afterEach(cleanup);
beforeEach(() => {
  me.mockReset().mockResolvedValue({ user: {}, csrfToken: 'csrf' });
  list.mockReset().mockResolvedValue({
    items: [
      {
        id: 'a1',
        action: 'ROLE_CHANGED',
        outcome: 'success',
        actorId: 'actor1',
        resourceType: 'user',
        resourceId: 'u1',
        ipAddress: '10.0.0.1',
        requestId: null,
        metadata: { before: ['PUBLIC_USER'], after: ['RESEARCHER'] },
        createdAt: '2026-11-29T09:30:00.000Z',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 50,
  });
});

describe('AuditTable', () => {
  it('shows entries with their details', async () => {
    render(<AuditTable />);
    expect(await screen.findByRole('cell', { name: 'ROLE_CHANGED' })).toBeTruthy();
    expect(screen.getByText('user:u1')).toBeTruthy();
    expect(screen.getByText(/"after":\["RESEARCHER"\]/)).toBeTruthy();
  });

  it('applies the filters', async () => {
    render(<AuditTable />);
    await screen.findByRole('cell', { name: 'ROLE_CHANGED' });
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'ROLE_CHANGED' } });
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() =>
      expect(list).toHaveBeenCalledWith({
        action: 'ROLE_CHANGED',
        outcome: '',
        from: '2026-11-01T00:00:00.000Z',
        to: '',
        page: 1,
      }),
    );
  });
});
