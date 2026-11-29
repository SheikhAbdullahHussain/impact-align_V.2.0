import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlansContentDto } from '@impactalign/types';
import { PlansBlock } from './plans-block';

afterEach(cleanup);

const plan = {
  name: 'Individual',
  description: 'For people.',
  monthly: 'PKR 1,000',
  quarterly: 'PKR 2,700',
  yearly: 'PKR 10,000',
  features: ['Community access'],
  ctaLabel: 'Join now',
  ctaHref: '/register',
};
const content: PlansContentDto = { title: 'Membership', intro: 'Join us.', plans: [plan] };

describe('PlansBlock', () => {
  it('shows a coming-soon note when nothing is published', () => {
    render(<PlansBlock id="membership" fallbackTitle="Membership" content={null} />);
    expect(screen.getByText('Plan details are coming soon.')).toBeTruthy();
  });

  it('shows one card per billing period with its price', () => {
    render(<PlansBlock id="membership" fallbackTitle="Membership" content={content} />);
    for (const text of ['Monthly', 'Quarterly', 'Yearly', 'PKR 1,000', 'PKR 2,700', 'PKR 10,000']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    const links = screen.getAllByRole('link', { name: 'Join now' });
    expect(links).toHaveLength(3);
    expect(links[0]?.getAttribute('href')).toBe('/register');
  });

  it('hides the cards of periods without a price', () => {
    const partial = { ...content, plans: [{ ...plan, quarterly: '' }] };
    render(<PlansBlock id="membership" fallbackTitle="Membership" content={partial} />);
    expect(screen.queryByText('Quarterly')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Join now' })).toHaveLength(2);
  });
});
