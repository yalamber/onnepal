import { checkedOn } from '@/lib/mission-contacts';
import { WORKER_HELP, WORKER_HELP_CHECKED } from '@/lib/worker-help';
import { ContactLineView } from './mission-card';
import './missions.css';

/**
 * Where a Nepali working abroad, or the family at home, can turn. `near`
 * says where the mission's own numbers are on the page this sits on.
 */
export function WorkerHelp({ near }: { near: string }) {
  return (
    <section id="workers" className="wh">
      <h2 className="wh-title t-display">Help for Nepali workers abroad</h2>
      <p className="wh-lead">
        Unpaid, stranded, hurt at work or detained? Go to the embassy or consulate first: its numbers
        are {near}. These Government of Nepal offices work on it from Nepal, and families at home
        can go to them too.
      </p>
      <ul className="wh-list">
        {WORKER_HELP.map((h) => (
          <li key={h.id} className="wh-item">
            <h3 className="wh-name t-display">
              {h.name}
              <span className="wh-name-ne t-deva" lang="ne">{h.nameNe}</span>
            </h3>
            <p className="wh-what">{h.what}</p>
            <p className="wh-lines">
              {h.lines.map((l) => <ContactLineView key={`${l.label}${l.value}`} line={l} country="Nepal" />)}
              {h.email && <span className="mission-line"><a href={`mailto:${h.email}`}>{h.email}</a></span>}
            </p>
            <p className="wh-links">
              {h.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
            </p>
          </li>
        ))}
      </ul>
      <p className="wh-foot">
        Read on each office&rsquo;s own website on {checkedOn(WORKER_HELP_CHECKED)}. The short numbers (1141, 1140, 1152)
        are Nepal numbers and may not connect from abroad. OnNepal is not part of the government and cannot take up a case.
      </p>
    </section>
  );
}
