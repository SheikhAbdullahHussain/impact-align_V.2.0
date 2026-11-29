import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersTable } from './users-table';

const { me, list, setRoles } = vi.hoisted(() => ({
  me: vi.fn(),
  list: vi.fn(),
  setRoles: vi.fn(),
}));
vi.mock('@impactalign/api-client', () => ({
  authApi: { me },
  adminUsersApi: { list, setRoles },
  describeError: () => 'Request failed',
}));

afterEach(cleanup);
beforeEach(() => {
  me.mockReset().mockResolvedValue({ user: {}, csrfToken: 'csrf' });
  list.mockReset().mockResolvedValue({
    items: [
      {
        id: 'u1',
        email: 'maria@example.org',
        displayName: 'Maria',
        roles: ['PUBLIC_USER'],
        status: 'active',
        emailVerified: true,
        createdAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 25,
  });
  setRoles.mockReset().mockResolvedValue({ user: {} });
});

describe('UsersTable', () => {
  it('lists users and searches', async () => {
    render(<UsersTable />);
    expect(await screen.findByText('maria@example.org')).toBeTruthy();
    expect(list).toHaveBeenCalledWith({ search: '', page: 1 });

    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'maria' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(list).toHaveBeenCalledWith({ search: 'maria', page: 1 }));
  });

  it('saves the chosen roles', async () => {
    render(<UsersTable />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit roles of maria@example.org' }));
    fireEvent.click(screen.getByLabelText('RESEARCHER'));
    fireEvent.click(screen.getByLabelText('PUBLIC_USER'));
    fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    await waitFor(() => expect(setRoles).toHaveBeenCalledWith('u1', ['RESEARCHER']));
  });

  it('shows the error when the server refuses the change', async () => {
    setRoles.mockRejectedValue(new Error('forbidden'));
    render(<UsersTable />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit roles of maria@example.org' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
