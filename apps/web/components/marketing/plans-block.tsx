'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { PlansContentDto } from '@impactalign/types';
import { Container } from '@impactalign/ui';

type Period = 'monthly' | 'quarterly' | 'yearly';
const PERIODS: readonly { id: Period; label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'yearly', label: 'Yearly' },
];

export function PlansBlock({
  id,
  fallbackTitle,
  content,
}: {
  readonly id: string;
  readonly fallbackTitle: string;
  readonly content: PlansContentDto | null;
}) {
  const available = content
    ? PERIODS.filter((p) => content.plans.some((plan) => (plan[p.id] ?? '').length > 0))
    : [];
  const [period, setPeriod] = useState<Period | null>(null);
  const active = period ?? available[0]?.id ?? null;

  return (
    <Container className="pb-14" id={id}>
      <section aria-labelledby={`${id}-title`} className="scroll-mt-24">
        <h2 id={`${id}-title`} className="font-serif text-2xl font-bold text-navy-900">
          {content?.title ?? fallbackTitle}
        </h2>
        {content?.intro && <p className="mt-2 max-w-2xl text-navy-800">{content.intro}</p>}
        {(!content || content.plans.length === 0) && (
          <p className="mt-4 text-navy-800">Plan details are coming soon.</p>
        )}

        {content && content.plans.length > 0 && (
          <>
            {available.length > 1 && (
              <div role="group" aria-label="Billing period" className="mt-5 flex flex-wrap gap-2">
                {available.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active === p.id}
                    onClick={() => setPeriod(p.id)}
                    className={`rounded-md border border-navy-700 px-4 py-2 text-sm font-semibold ${
                      active === p.id ? 'bg-navy-900 text-white' : 'bg-white text-navy-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
            <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {content.plans.map((plan, index) => {
                const price = active ? (plan[active] ?? '') : '';
                return (
                  <li
                    key={index}
                    className="flex flex-col rounded-lg border border-navy-700 bg-white p-5"
                  >
                    <h3 className="font-serif text-xl font-bold text-navy-900">{plan.name}</h3>
                    {plan.description && <p className="mt-1 text-navy-800">{plan.description}</p>}
                    {price && <p className="mt-3 text-2xl font-bold text-navy-900">{price}</p>}
                    {plan.features.length > 0 && (
                      <ul className="mt-3 list-disc space-y-1 pl-5 text-navy-800">
                        {plan.features.map((feature, n) => (
                          <li key={n}>{feature}</li>
                        ))}
                      </ul>
                    )}
                    {plan.ctaLabel && plan.ctaHref && (
                      <Link
                        href={plan.ctaHref}
                        className="mt-5 inline-block self-start rounded-md bg-navy-900 px-4 py-2 font-semibold text-white"
                      >
                        {plan.ctaLabel}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </Container>
  );
}
