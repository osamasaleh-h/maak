import { MapPinOff, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { HospitalInfo, HospitalPlace } from '../../../../shared/types.ts';
import { useAction } from '../../hooks/useAction.ts';
import { usePoll } from '../../hooks/usePoll.ts';
import { api } from '../../services/api.ts';
import { common, errorText } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { settingsText as s } from '../../translations/settings.ts';
import { Button, Loading } from '../common/ui.tsx';

type Kind = 'rooms' | 'waiting-areas';

export function HospitalSettings() {
  const { tr } = useI18n();
  const query = usePoll<HospitalInfo>(['admin', 'settings'], '/admin/settings');
  if (!query.data) return <section className="card p-6">{query.isError ? <p className="text-danger">{tr(errorText[query.error.code])}</p> : <Loading />}</section>;
  const { rooms, waitingAreas, contact } = query.data;
  return (
    <section aria-label={tr(s.title)} className="card space-y-8 p-6">
      <header>
        <h2 className="text-lg font-bold">{tr(s.title)}</h2>
        <p className="mt-1 text-muted">{tr(s.note)}</p>
      </header>
      <div className="grid gap-8 lg:grid-cols-2">
        <Places kind="rooms" title={tr(s.rooms)} addLabel={tr(s.addRoom)} places={rooms} />
        <Places kind="waiting-areas" title={tr(s.areas)} addLabel={tr(s.addArea)} places={waitingAreas} />
      </div>
      <Contact contact={contact} />
    </section>
  );
}

function Places({ kind, title, addLabel, places }: { kind: Kind; title: string; addLabel: string; places: HospitalPlace[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <h3 className="mb-2 font-bold">{title}</h3>
      <ul className="divide-y divide-line border-y border-line">
        {places.map((place) => <PlaceRow key={place.id} kind={kind} place={place} />)}
      </ul>
      <div className="mt-3">
        {adding ? <NameForm path={`/admin/settings/${kind}`} method="post" onDone={() => setAdding(false)} />
          : <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus aria-hidden size={17} /> {addLabel}</Button>}
      </div>
    </div>
  );
}

function PlaceRow({ kind, place }: { kind: Kind; place: HospitalPlace }) {
  const { tr, lang } = useI18n();
  const { act, busy } = useAction();
  const [editing, setEditing] = useState(false);
  const path = `/admin/settings/${kind}/${place.id}`;
  if (editing) return <li className="py-3"><NameForm path={path} method="patch" name={place.name} onDone={() => setEditing(false)} /></li>;
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <p className={`font-semibold break-words ${place.active ? '' : 'text-muted'}`}>
          {tr(place.name)} {!place.active && <span className="rounded bg-surface px-2 text-sm font-medium text-muted">{tr(s.closed)}</span>}
        </p>
        <p lang={other} dir={other === 'ar' ? 'rtl' : 'ltr'} className="text-start text-sm break-words text-muted">{place.name[other]}</p>
        {!place.mapKey && place.active && <p className="mt-1 flex items-start gap-1.5 text-sm text-amber-deep"><MapPinOff aria-hidden size={16} className="mt-0.5 shrink-0" /> {tr(s.notOnMap)}</p>}
      </div>
      <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil aria-hidden size={15} /> {tr(s.rename)}</Button>
      <Button size="sm" variant={place.active ? 'dangerOutline' : 'teal'} disabled={busy} onClick={() => act({ run: () => api.patch(path, { active: !place.active }), success: tr(s.saved) })}>
        {tr(place.active ? s.deactivate : s.activate)}
      </Button>
    </li>
  );
}

function NameForm({ path, method, name, onDone }: { path: string; method: 'post' | 'patch'; name?: HospitalPlace['name']; onDone: () => void }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    act({ run: () => api[method](path, { nameAr: form.get('nameAr'), nameEn: form.get('nameEn') }), success: tr(s.saved), onDone });
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl bg-surface p-4 sm:grid-cols-2">
      <label><span className="label">{tr(s.nameAr)}</span><input name="nameAr" lang="ar" dir="rtl" required minLength={2} maxLength={40} defaultValue={name?.ar} autoFocus className="field" /></label>
      <label><span className="label">{tr(s.nameEn)}</span><input name="nameEn" lang="en" dir="ltr" required minLength={2} maxLength={40} defaultValue={name?.en} className="field" /></label>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={busy}>{tr(name ? common.save : s.add)}</Button>
        <Button size="sm" variant="outline" onClick={onDone}>{tr(common.cancel)}</Button>
      </div>
    </form>
  );
}

function Contact({ contact }: { contact: HospitalInfo['contact'] }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    act({ run: () => api.patch('/admin/settings/contact', { contactAr: form.get('contactAr'), contactEn: form.get('contactEn') }), success: tr(s.saved) });
  };
  // Typing is kept while the page refreshes in the background; only a saved change resets the boxes.
  return (
    <form key={`${contact.ar}|${contact.en}`} onSubmit={submit} className="border-t border-line pt-6">
      <h3 className="font-bold">{tr(s.contact)}</h3>
      <p className="mt-1 mb-3 text-muted">{tr(s.contactNote)}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <label><span className="label">{tr(s.contactAr)}</span><textarea name="contactAr" lang="ar" dir="rtl" rows={3} required minLength={5} maxLength={300} defaultValue={contact.ar} className="field h-auto py-2" /></label>
        <label><span className="label">{tr(s.contactEn)}</span><textarea name="contactEn" lang="en" dir="ltr" rows={3} required minLength={5} maxLength={300} defaultValue={contact.en} className="field h-auto py-2" /></label>
      </div>
      <Button type="submit" size="sm" className="mt-3" disabled={busy}>{tr(common.save)}</Button>
    </form>
  );
}
