import Link from 'next/link';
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
  const plans = content?.plans ?? [];

  return (
    <Container className="pb-14" id={id}>
      <section aria-labelledby={`${id}-title`} className="scroll-mt-24">
        <h2 id={`${id}-title`} className="font-serif text-2xl font-bold text-navy-900">
          {content?.title ?? fallbackTitle}
        </h2>
        {content?.intro && <p className="mt-2 max-w-2xl text-navy-800">{content.intro}</p>}
        {plans.length === 0 && <p className="mt-4 text-navy-800">Plan details are coming soon.</p>}

        <div className="mt-6 space-y-10">
          {plans.map((plan, index) => {
            const cards = PERIODS.filter((p) => (plan[p.id] ?? '').length > 0);
            return (
              <article key={index} aria-label={plan.name}>
                <h3 className="font-serif text-xl font-bold text-navy-900">{plan.name}</h3>
                {plan.description && <p className="mt-1 text-navy-800">{plan.description}</p>}
                {cards.length === 0 ? (
                  <p className="mt-3 text-navy-800">Pricing is coming soon.</p>
                ) : (
                  <ul className="mt-4 grid gap-5 md:grid-cols-3">
                    {cards.map((period) => (
                      <li
                        key={period.id}
                        className="flex flex-col rounded-lg border border-navy-700 bg-white p-5"
                      >
                        <p className="text-sm font-semibold uppercase tracking-wide text-navy-700">
                          {period.label}
                        </p>
                        <p className="mt-2 text-2xl font-bold text-navy-900">{plan[period.id]}</p>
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
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </Container>
  );
}
