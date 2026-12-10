import { MOFA_URL, type NepalMission } from '@/lib/embassies';
import { checkedOn, contactFor, lineText, telHref, type ContactLine } from '@/lib/mission-contacts';
import './missions.css';

/** One number: a link when it can be dialled from anywhere, plain text when it is written the local way. */
export function ContactLineView({ line, country }: { line: ContactLine; country: string }) {
  const tel = telHref(line.value);
  const rest = lineText(line, country).slice(line.value.length);
  return (
    <span className="mission-line">
      {line.label && <span className="mission-line-label">{line.label.charAt(0).toUpperCase() + line.label.slice(1)}: </span>}
      {tel ? <a href={tel}>{line.value}</a> : line.value}
      {rest}
      {line.note && <span className="mission-line-label"> ({line.note})</span>}
    </span>
  );
}

/**
 * A mission with the contact details read from its own website, and the
 * date they were read. Missions we have no details for link to their site.
 */
export function MissionCard({ mission }: { mission: NepalMission }) {
  const contact = contactFor(mission.id);
  const site = mission.website ?? MOFA_URL;
  const kind = mission.type === 'embassy' ? 'embassy' : 'consulate';
  return (
    <li className="mission">
      <div className="t-meta">{mission.flag} {mission.country}{mission.type === 'consulate-general' ? ' · Consulate General' : ''}</div>
      <h3 className="mission-name t-display">
        <a href={site} target="_blank" rel="noopener noreferrer">{mission.name}</a>
      </h3>
      {mission.note && <p className="t-meta mission-note">{mission.note}</p>}

      {contact ? (
        <>
          <dl className="mission-dl">
            {contact.urgent && contact.urgent.length > 0 && (
              <div className="mission-urgent">
                <dt>Urgent and labour</dt>
                <dd>{contact.urgent.map((l) => <ContactLineView key={`${l.label}${l.value}`} line={l} country={mission.country} />)}</dd>
              </div>
            )}
            {contact.phones && contact.phones.length > 0 && (
              <div>
                <dt>Phone</dt>
                <dd>{contact.phones.map((l) => <ContactLineView key={`${l.label}${l.value}`} line={l} country={mission.country} />)}</dd>
              </div>
            )}
            {contact.emails && contact.emails.length > 0 && (
              <div>
                <dt>Email</dt>
                <dd>
                  {contact.emails.map((e) => (
                    <span key={e.address} className="mission-line">
                      <a href={`mailto:${e.address}`}>{e.address}</a>
                      {e.label && <span className="mission-line-label"> ({e.label})</span>}
                    </span>
                  ))}
                </dd>
              </div>
            )}
            {contact.address && (
              <div>
                <dt>Address</dt>
                <dd>{contact.address}</dd>
              </div>
            )}
            {contact.hours && (
              <div>
                <dt>Hours</dt>
                <dd>{contact.hours}</dd>
              </div>
            )}
          </dl>
          <p className="mission-src">
            Read on the {kind}&rsquo;s own site on {checkedOn()}. Numbers and hours change:{' '}
            <a href={contact.sources[0]} target="_blank" rel="noopener noreferrer">check its contact page</a> before you go.
          </p>
        </>
      ) : (
        <p className="mission-src">
          {mission.website
            ? <>Address, phone and hours are on <a href={site} target="_blank" rel="noopener noreferrer">the {kind}&rsquo;s own site</a>.</>
            : <>No working official site. Ask through <a href={MOFA_URL} target="_blank" rel="noopener noreferrer">mofa.gov.np</a>.</>}
        </p>
      )}
    </li>
  );
}
