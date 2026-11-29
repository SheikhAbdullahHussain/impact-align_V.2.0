import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlansEditor } from './plans-editor';

const { me, get, save } = vi.hoisted(() => ({ me: vi.fn(), get: vi.fn(), save: vi.fn() }));
vi.mock('@impactalign/api-client', () => ({
  authApi: { me },
  adminSiteContentApi: { get, save },
  describeError: () => 'Request failed',
}));

afterEach(cleanup);
beforeEach(() => {
  me.mockReset().mockResolvedValue({ user: {}, csrfToken: 'csrf' });
  get.mockReset().mockResolvedValue({ entry: null });
  save.mockReset().mockResolvedValue({ entry: { status: 'PUBLISHED' } });
});

const saved = {
  status: 'DRAFT',
  data: {
    title: 'Membership',
    intro: 'Join us.',
    plans: [
      {
        name: 'Individual',
        description: 'For people.',
        monthly: 'PKR 1,000',
        quarterly: '',
        yearly: 'PKR 10,000',
        features: ['Community access', 'Newsletter'],
        ctaLabel: 'Join now',
        ctaHref: '/register',
      },
    ],
  },
};

describe('PlansEditor', () => {
  it('shows saved prices and publishes edits', async () => {
    get.mockResolvedValue({ entry: saved });
    render(<PlansEditor contentKey="membership" label="Membership" />);
    const monthly = (await screen.findByLabelText('Plan 1 monthly price')) as HTMLInputElement;
    expect(monthly.value).toBe('PKR 1,000');
    expect((screen.getByLabelText('Plan 1 features') as HTMLTextAreaElement).value).toBe(
      'Community access\nNewsletter',
    );

    fireEvent.change(monthly, { target: { value: 'PKR 1,200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('plans', 'membership', {
        status: 'PUBLISHED',
        data: {
          title: 'Membership',
          intro: 'Join us.',
          plans: [
            {
              name: 'Individual',
              description: 'For people.',
              monthly: 'PKR 1,200',
              quarterly: '',
              yearly: 'PKR 10,000',
              features: ['Community access', 'Newsletter'],
              ctaLabel: 'Join now',
              ctaHref: '/register',
            },
          ],
        },
      }),
    );
  });

  it('adds a plan with the default button and removes it', async () => {
    render(<PlansEditor contentKey="subscription" label="Subscription" />);
    await screen.findByRole('button', { name: 'Add plan' });
    fireEvent.click(screen.getByRole('button', { name: 'Add plan' }));
    expect((screen.getByLabelText('Plan 1 button link') as HTMLInputElement).value).toBe(
      '/register',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove plan' }));
    expect(screen.queryByLabelText('Plan 1 name')).toBeNull();
  });
});
