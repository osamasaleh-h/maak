import { useId } from 'react';
import { adminText as a } from '../../translations/admin.ts';
import { useI18n } from '../../translations/i18n.tsx';

const clockHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** One measure in one colour. Every bar shows its number, so the chart is also its own table. */
export function BarList({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const { tr } = useI18n();
  const id = useId();
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="card p-5" aria-labelledby={id}>
      <h3 id={id} className="mb-4 font-bold">{title}</h3>
      {total === 0 ? (
        <p className="text-muted">{tr(a.noData)}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ label, count }) => (
            <li key={label} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
              <span>{label}</span>
              <span className="flex items-center gap-2">
                <span aria-hidden className="h-4 rounded-e bg-teal-deep transition-[width]" style={{ width: count ? `max(3px, ${(count / max) * 82}%)` : 0 }} />
                <span className="font-semibold tabular-nums">{count}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Time runs left to right in both languages, like the clock labels. */
export function HourChart({ counts }: { counts: number[] }) {
  const { tr } = useI18n();
  const id = useId();
  const max = Math.max(...counts);
  const step = Math.max(1, Math.ceil(max / 4));
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return (
    <section className="card p-5" aria-labelledby={id}>
      <h3 id={id} className="font-bold">{tr(a.byHour)}</h3>
      <p className="mb-5 text-sm text-muted">{tr(a.byHourNote)}</p>
      {max === 0 ? (
        <p className="text-muted">{tr(a.noData)}</p>
      ) : (
        <>
          <div aria-hidden dir="ltr" className="ps-7">
            <div className="relative h-52 border-b border-muted">
              {ticks.map((tick) => (
                <div key={tick} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(tick / top) * 100}%` }}>
                  <span className="absolute -start-7 -top-2.5 w-5 text-end text-xs text-muted tabular-nums">{tick}</span>
                </div>
              ))}
              <div className="absolute inset-0 flex">
                {counts.map((count, hour) => (
                  <div key={hour} className="group relative flex h-full flex-1 items-end px-px hover:bg-navy/5">
                    <div className="w-full rounded-t bg-teal-deep transition-[height] group-hover:bg-navy" style={{ height: `${(count / top) * 100}%` }} />
                    <p className={`pointer-events-none absolute top-0 z-10 hidden rounded-lg bg-navy px-3 py-1.5 text-sm whitespace-nowrap text-white group-hover:block ${hour < 12 ? 'start-full' : 'end-full'}`}>
                      <span dir="ltr">{clockHour(hour)}–{clockHour((hour + 1) % 24)}</span> · <strong>{count}</strong>
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex text-xs text-muted tabular-nums">
              {[0, 6, 12, 18].map((hour) => <span key={hour} className="flex-1 pt-1.5">{clockHour(hour)}</span>)}
            </div>
          </div>
          <details className="mt-4 text-sm">
            <summary className="min-h-8 font-semibold text-teal-deep">{tr(a.table)}</summary>
            <table className="mt-2 w-full max-w-xs">
              <thead><tr className="border-b border-line"><th className="py-1 text-start">{tr(a.hour)}</th><th className="text-start">{tr(a.visits)}</th></tr></thead>
              <tbody>
                {counts.map((count, hour) => <tr key={hour} className="border-b border-line tabular-nums"><td className="py-1"><bdi dir="ltr">{clockHour(hour)}</bdi></td><td>{count}</td></tr>)}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
