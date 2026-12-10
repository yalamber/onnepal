/**
 * Where a Nepali working abroad, or the family at home, can turn: the
 * Government of Nepal bodies that take complaints, pay welfare support and
 * handle rescue. Each entry was read from that body's own website on
 * WORKER_HELP_CHECKED. Short numbers (1141, 1140, 1152) are Nepal numbers;
 * none of the sites says they can be dialled from abroad, so they are shown
 * as "from Nepal".
 */
import type { ContactLine } from './mission-contacts';

export const WORKER_HELP_CHECKED = '2026-12-10';

export interface WorkerHelp {
  id: string;
  name: string;
  nameNe: string;
  /** What to go to it for. */
  what: string;
  lines: ContactLine[];
  email?: string;
  links: Array<{ label: string; href: string }>;
}

export const WORKER_HELP: WorkerHelp[] = [
  {
    id: 'feb',
    name: 'Foreign Employment Board',
    nameNe: 'वैदेशिक रोजगार बोर्ड',
    what: 'Complaints and problems of workers abroad, and the welfare fund for workers who went with a labour approval: money for the family of a worker who dies, support for a worker who comes home disabled, help with a family member’s medical treatment, bringing a body home, and rescue.',
    lines: [
      { value: '1141', label: 'Labour call centre, from Nepal', note: 'free' },
      { value: '16600150005', label: 'Labour call centre, from Nepal' },
      { value: '+977-9851347222', label: 'On Viber or Imo', channel: 'viber-imo' },
    ],
    email: 'shramadhan@feb.gov.np',
    links: [
      { label: 'Contact page', href: 'https://feb.gov.np/contact' },
      { label: 'Welfare support', href: 'https://feb.gov.np/walefare' },
    ],
  },
  {
    id: 'dofe',
    name: 'Department of Foreign Employment',
    nameNe: 'वैदेशिक रोजगार विभाग',
    what: 'Complaints about fraud, or about a recruiting agency or an employer breaking the contract, are registered online. The department also runs the labour approval system (FEIMS): approvals are renewed online, and the last approval can be looked up by passport number.',
    lines: [
      { value: '1140', label: 'From Nepal', note: 'free' },
      { value: '01-4792671', label: 'Office, from Nepal' },
    ],
    email: 'info@dofe.gov.np',
    links: [
      { label: 'Register a complaint', href: 'https://ujuri.dofe.gov.np/' },
      { label: 'Labour approval (FEIMS)', href: 'https://feims.dofe.gov.np/Common-Login.aspx' },
      { label: 'Look up a labour approval', href: 'https://foreignjob.dofe.gov.np/' },
    ],
  },
  {
    id: 'consular',
    name: 'Department of Consular Services',
    nameNe: 'कन्सुलर सेवा विभाग',
    what: 'The foreign ministry’s office for Nepalis in trouble abroad. Families apply online for search and rescue, for bringing a body home, and for compensation after an injury or a death, and can follow the application there.',
    lines: [
      { value: '+977-1-5360121', label: 'Consular and legal advice' },
      { value: '1152', label: 'From Nepal', note: 'free' },
    ],
    email: 'legal@mofa.gov.np',
    links: [
      { label: 'Apply online', href: 'https://legal.nepalconsular.gov.np/' },
      { label: 'Contact page', href: 'https://www.nepalconsular.gov.np/pages/contact-address-7/' },
    ],
  },
];
