import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlansContentDto } from '@impactalign/types';
import { PlansBlock } from './plans-block';

afterEach(cleanup);

const content: PlansContentDto = {
  title: 'Membership',
  intro: 'Join us.',
  plans: [
    {
      name: 'Individual',
      description: 'For people.',
      monthly: 'PKR 1,000',
      quarterly: '',
      yearly: 'PKR 10,000',
      features: ['Community access'],
      ctaLabel: 'Join now',
      ctaHref: '/register',
    },
  ],
};

describe('PlansBlock', () => {
  it('shows a coming-soon note when nothing is published', () => {
    render(<PlansBlock id="membership" fallbackTitle="Membership" content={null} />);
    expect(screen.getByText('Plan details are coming soon.')).toBeTruthy();
  });

  it('offers only the periods that have a price and switches between them', () => {
    render(<PlansBlock id="membership" fallbackTitle="Membership" content={content} />);
    expect(screen.queryByRole('button', { name: 'Quarterly' })).toBeNull();
    expect(screen.getByText('PKR 1,000')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yearly' }));
    expect(screen.getByText('PKR 10,000')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Join now' }).getAttribute('href')).toBe('/register');
  });
});
