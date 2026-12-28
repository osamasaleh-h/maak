import type { ReactNode } from 'react';
import { EASY, NORMAL, TEXT_SIZES, useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { a11yText as a } from '../../translations/accessibility.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { Dialog } from '../common/ui.tsx';

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const { tr } = useI18n();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-16 w-full items-center justify-between gap-4 rounded-xl border border-line px-4 py-3 text-start font-semibold"
    >
      <span>{label}</span>
      <span className="flex shrink-0 items-center gap-2 text-sm">
        {tr(checked ? a.on : a.off)}
        <span aria-hidden className={`flex h-7 w-12 rounded-full p-1 ${checked ? 'justify-end bg-teal-deep' : 'bg-muted'}`}>
          <span className="size-5 rounded-full bg-white" />
        </span>
      </span>
    </button>
  );
}

const sizeLabels = { normal: a.sizeNormal, large: a.sizeLarge, huge: a.sizeHuge };

export function SettingsDialog({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  const { tr } = useI18n();
  const { settings, update } = useDisplaySettings();
  return (
    <Dialog title={tr(a.settings)} onClose={onClose}>
      <div className="space-y-3">
        <Switch label={tr(a.simpleMode)} checked={settings.simple} onChange={(on) => update(on ? EASY : NORMAL)} />
        <Switch label={tr(a.voice)} checked={settings.voice} onChange={(voice) => update({ voice })} />
        <Switch label={tr(a.contrast)} checked={settings.contrast} onChange={(contrast) => update({ contrast })} />
        <fieldset className="rounded-xl border border-line p-4">
          <legend className="px-1 font-semibold">{tr(a.textSize)}</legend>
          <div className="grid grid-cols-3 gap-2">
            {TEXT_SIZES.map((size, i) => (
              <button
                key={size}
                type="button"
                aria-pressed={settings.textSize === size}
                onClick={() => update({ textSize: size })}
                className="flex min-h-20 flex-col items-center justify-end rounded-lg border-2 border-line p-2 text-sm font-semibold aria-pressed:border-teal-deep aria-pressed:bg-teal-wash"
              >
                <span aria-hidden className="leading-none font-bold" style={{ fontSize: 20 + i * 9 }}>{tr({ ar: 'أ', en: 'A' })}</span>
                {tr(sizeLabels[size])}
              </button>
            ))}
          </div>
        </fieldset>
        {children}
      </div>
    </Dialog>
  );
}
