import { Link } from 'react-router';
import { Brand, LanguageToggle } from '../components/common/ui.tsx';
import { common } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { staffText } from '../translations/staff.ts';

/** Minimal entry page. The full landing page is planned for Phase 3. */
export function Landing() {
  const { tr } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col bg-navy text-white">
      <header className="flex items-center justify-end p-4 sm:px-8">
        <LanguageToggle light />
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-12">
        <Brand light className="h-32 self-start sm:h-40" />
        <h1 className="text-4xl leading-tight font-bold sm:text-5xl sm:leading-tight">{tr(common.tagline)}</h1>
        <p className="max-w-xl text-lg text-white/85">{tr(staffText.intro)}</p>
        <p className="max-w-xl text-lg text-white/85">{tr(staffText.patientHint)}</p>
        <Link to="/login" className="mt-2 inline-flex h-14 w-fit items-center rounded-lg bg-teal-deep px-7 text-lg font-semibold hover:bg-[#115e59]">
          {tr(common.staffLogin)}
        </Link>
      </main>
      <footer className="p-6 text-center text-sm text-white/75">{tr(common.demoNotice)}</footer>
    </div>
  );
}
