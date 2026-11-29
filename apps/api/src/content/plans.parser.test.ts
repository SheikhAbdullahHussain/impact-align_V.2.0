import { describe, expect, it } from 'vitest';
import { parsePlansContent } from './content.service';

const plan = {
  name: 'Individual',
  monthly: 'PKR 1,000',
  features: ['Community access'],
  ctaLabel: 'Join',
  ctaHref: '/register',
};

describe('parsePlansContent', () => {
  it('accepts missing prices and returns empty strings', () => {
    const result = parsePlansContent({ title: 'Membership', plans: [plan] });
    expect(result.plans[0]).toMatchObject({
      monthly: 'PKR 1,000',
      quarterly: '',
      yearly: '',
      description: '',
    });
  });

  it('rejects unsafe button links', () => {
    for (const href of ['javascript:alert(1)', '//evil.example', 'http://insecure.example']) {
      expect(() =>
        parsePlansContent({ title: 'M', plans: [{ ...plan, ctaHref: href }] }),
      ).toThrow();
    }
  });

  it('needs both a button label and a link', () => {
    expect(() =>
      parsePlansContent({ title: 'M', plans: [{ ...plan, ctaLabel: '', ctaHref: '/x' }] }),
    ).toThrow();
  });

  it('allows https and internal links and no button at all', () => {
    expect(() =>
      parsePlansContent({
        title: 'M',
        plans: [
          { ...plan, ctaHref: 'https://example.org/join' },
          { name: 'Free', features: [] },
        ],
      }),
    ).not.toThrow();
  });
});
