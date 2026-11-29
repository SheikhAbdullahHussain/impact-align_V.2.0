'use client';

import { useEffect, useState } from 'react';
import type { ContentStatus, PlansContentDto } from '@impactalign/types';
import { Button, Card } from '@impactalign/ui';
import { adminSiteContentApi, authApi } from '@impactalign/api-client';
import { reason } from '../../lib/errors';
import { EditorShell } from './editor-shell';

interface PlanState {
  name: string;
  description: string;
  monthly: string;
  quarterly: string;
  yearly: string;
  features: string;
  ctaLabel: string;
  ctaHref: string;
}
interface State {
  title: string;
  intro: string;
  plans: PlanState[];
}

const emptyPlan = (): PlanState => ({
  name: '',
  description: '',
  monthly: '',
  quarterly: '',
  yearly: '',
  features: '',
  ctaLabel: 'Join now',
  ctaHref: '/register',
});

const fromDto = (d: PlansContentDto): State => ({
  title: d.title,
  intro: d.intro,
  plans: d.plans.map((p) => ({
    name: p.name,
    description: p.description,
    monthly: p.monthly ?? '',
    quarterly: p.quarterly ?? '',
    yearly: p.yearly ?? '',
    features: p.features.join('\n'),
    ctaLabel: p.ctaLabel ?? '',
    ctaHref: p.ctaHref ?? '',
  })),
});

const toDto = (s: State): PlansContentDto => ({
  title: s.title.trim(),
  intro: s.intro.trim(),
  plans: s.plans.map((p) => ({
    name: p.name.trim(),
    description: p.description.trim(),
    monthly: p.monthly.trim(),
    quarterly: p.quarterly.trim(),
    yearly: p.yearly.trim(),
    features: p.features
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean),
    ctaLabel: p.ctaLabel.trim() || null,
    ctaHref: p.ctaHref.trim() || null,
  })),
});

const box = 'w-full rounded-md border border-navy-700 p-2';

export function PlansEditor({
  contentKey,
  label,
}: {
  readonly contentKey: string;
  readonly label: string;
}) {
  const [state, setState] = useState<State>({ title: label, intro: '', plans: [] });
  const [status, setStatus] = useState<ContentStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await authApi.me();
        const { entry } = await adminSiteContentApi.get('plans', contentKey);
        if (!active) return;
        if (entry) {
          setState(fromDto(entry.data as PlansContentDto));
          setStatus(entry.status);
        }
      } catch (cause) {
        if (active) setError(reason(cause));
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [contentKey]);

  const setPlan = (index: number, patch: Partial<PlanState>) =>
    setState((s) => ({
      ...s,
      plans: s.plans.map((p, n) => (n === index ? { ...p, ...patch } : p)),
    }));

  const move = (index: number, by: -1 | 1) =>
    setState((s) => {
      const target = index + by;
      if (target < 0 || target >= s.plans.length) return s;
      const plans = [...s.plans];
      const a = plans[index];
      const b = plans[target];
      if (!a || !b) return s;
      plans[index] = b;
      plans[target] = a;
      return { ...s, plans };
    });

  async function save(next: ContentStatus) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { entry } = await adminSiteContentApi.save('plans', contentKey, {
        status: next,
        data: toDto(state),
      });
      setStatus(entry.status);
      setMessage(
        next === 'PUBLISHED' ? 'Published. The website now shows these plans.' : 'Draft saved.',
      );
    } catch (cause) {
      setError(reason(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorShell
      label={label}
      status={status}
      loaded={loaded}
      busy={busy}
      error={error}
      message={message}
      onSave={save}
    >
      <Card className="space-y-4">
        <label className="block font-semibold text-navy-900">
          Title
          <input
            aria-label="Title"
            value={state.title}
            onChange={(e) => setState({ ...state, title: e.target.value })}
            className={`mt-1 ${box}`}
          />
        </label>
        <label className="block font-semibold text-navy-900">
          Intro
          <textarea
            aria-label="Intro"
            value={state.intro}
            onChange={(e) => setState({ ...state, intro: e.target.value })}
            rows={3}
            className={`mt-1 ${box}`}
          />
        </label>
      </Card>

      <p className="text-sm text-navy-700">
        Prices are plain text (for example "PKR 2,000"). Leave a period empty to hide it. One
        feature per line. The button link must start with / or https://.
      </p>

      {state.plans.map((plan, index) => (
        <Card key={index} className="space-y-3">
          <input
            aria-label={`Plan ${index + 1} name`}
            value={plan.name}
            onChange={(e) => setPlan(index, { name: e.target.value })}
            placeholder="Plan name"
            className={box}
          />
          <input
            aria-label={`Plan ${index + 1} description`}
            value={plan.description}
            onChange={(e) => setPlan(index, { description: e.target.value })}
            placeholder="Short description"
            className={box}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              aria-label={`Plan ${index + 1} monthly price`}
              value={plan.monthly}
              onChange={(e) => setPlan(index, { monthly: e.target.value })}
              placeholder="Monthly price"
              className={box}
            />
            <input
              aria-label={`Plan ${index + 1} quarterly price`}
              value={plan.quarterly}
              onChange={(e) => setPlan(index, { quarterly: e.target.value })}
              placeholder="Quarterly price"
              className={box}
            />
            <input
              aria-label={`Plan ${index + 1} yearly price`}
              value={plan.yearly}
              onChange={(e) => setPlan(index, { yearly: e.target.value })}
              placeholder="Yearly price"
              className={box}
            />
          </div>
          <textarea
            aria-label={`Plan ${index + 1} features`}
            value={plan.features}
            onChange={(e) => setPlan(index, { features: e.target.value })}
            rows={5}
            placeholder="Features, one per line"
            className={box}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              aria-label={`Plan ${index + 1} button label`}
              value={plan.ctaLabel}
              onChange={(e) => setPlan(index, { ctaLabel: e.target.value })}
              placeholder="Button label"
              className={box}
            />
            <input
              aria-label={`Plan ${index + 1} button link`}
              value={plan.ctaHref}
              onChange={(e) => setPlan(index, { ctaHref: e.target.value })}
              placeholder="Button link"
              className={box}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => move(index, -1)}>
              Move up
            </Button>
            <Button variant="outline" size="sm" onClick={() => move(index, 1)}>
              Move down
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) => ({ ...s, plans: s.plans.filter((_, n) => n !== index) }))
              }
            >
              Remove plan
            </Button>
          </div>
        </Card>
      ))}
      <Button
        variant="outline"
        onClick={() => setState((s) => ({ ...s, plans: [...s.plans, emptyPlan()] }))}
      >
        Add plan
      </Button>
    </EditorShell>
  );
}
