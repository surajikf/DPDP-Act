// Search engine text and structured data. Kept in one place so the visible page and the
// structured data always say the same thing (search engines check that they match).
import { BRAND } from './brand.js';
import { PENALTY } from './checks.js';

export const SEO = {
  title: 'DPDP Compliance Checker: Free DPDP Act Website Check',
  description: "Free DPDP Act compliance check for your website. Get a score, top risks and a fix plan for consent, privacy notice, cookies and forms in two minutes.",
  shareTitle: 'Is your website ready for the DPDP Act?',
};

// The picture for shared links (app/share-image/route.js).
export const shareImage = (home) => (home ? [{ url: `${home}/share-image`, width: 1200, height: 630, alt: `${BRAND.company} DPDP Compliance Checker: is your website ready for the DPDP Act?` }] : undefined);

// The checker's public home address, or '' when not known (e.g. on localhost).
export const homeUrl = () => BRAND.publicUrl || '';

const crore = (key) => `₹${PENALTY[key].crore} crore`;

// Shown on the page and sent as FAQ structured data. Plain facts; not legal advice.
export const FAQ = [
  ['What is the DPDP Act?',
    "The Digital Personal Data Protection Act, 2023 is India's data protection law. It sets out how organisations must collect, use, store and delete people's personal data, and gives people rights over their data. The DPDP Rules, 2025 add the detail, such as what a notice must say and how to report a breach."],
  ['How is DPDP different from GDPR?',
    'Both are consent-led. DPDP covers digital personal data, has no broad "legitimate interest" basis for using it, and is enforced by the Data Protection Board of India.'],
  ['Does the DPDP Act apply to my business?',
    'Yes, if you handle the personal data of people in India in digital form, for example through a website contact form, online orders, newsletters, analytics or a CRM. It also applies to businesses outside India that offer goods or services to people in India. Size does not matter: small businesses are covered too.'],
  ["Does DPDP apply to my website's contact form?",
    'Yes. A form that collects a name, email or phone number must state the purpose and take consent at the point of collection.'],
  ['When does the DPDP Act come into force?',
    'The DPDP Rules were notified in November 2025 and apply in phases. Most duties, including notice, consent, security and breach reporting, apply from 13 May 2027, so it is worth starting early.'],
  ['What are the penalties under the DPDP Act?',
    `The Data Protection Board of India can impose penalties of up to ${crore('security')} for failing to take reasonable security safeguards, up to ${crore('children')} for failing to report a breach or for breaching duties on children's data, and up to ${crore('general')} for breaching other provisions. These are maximums for each instance.`],
  ["We have a privacy policy. Isn't that enough?",
    'Usually not, and most privacy policies need updating for DPDP too. DPDP needs a clear notice at the point of collection that lists the data collected, the purpose, and how to withdraw consent or complain, plus consent that is recorded and can be withdrawn.'],
  ['Can I still run Google Analytics, Meta Pixel and remarketing under DPDP?',
    'Yes, but only on a lawful basis, which is usually consent. Tags should not fire on personal data before consent is given.'],
  ['Will consent banners hurt our analytics and ads?',
    'Badly built ones do. We design consent to keep as much measurement as the law allows.'],
  ['How do I make my website DPDP compliant?',
    'Start with a clear privacy notice written for the DPDP Act, a consent banner that lets visitors refuse as easily as accept, no tracking before consent, forms that explain why each detail is needed, and an easy way for people to access, correct or erase their data and raise a complaint. Then put the internal processes in place: security safeguards, a breach response plan and contracts with every vendor that handles personal data.'],
  ['How long does DPDP compliance take?',
    'It depends on how many sites, forms, tools and vendors you have. A single website and the processes behind it can often be fixed in 6 to 10 weeks. An audit shows your real timeline.'],
  ['Is DPDP compliance a one-time job?',
    'No. Consent records, request handling and vendors need ongoing upkeep as your site and the Rules change.'],
  ['What does this DPDP compliance checker check?',
    'It visits your public website like a first-time visitor and checks your privacy notice, whether trackers fire before consent, your cookie banner, your forms, how people can use their rights, children\'s data and basic security such as HTTPS and safe cookies. It weighs each finding against the Act and the Rules and gives a score out of 100.'],
  ['Is the check free, and is it legal advice?',
    `The check and its summary are free. It is an automated review of publicly visible pages, not legal advice, and it cannot see internal processes such as vendor contracts or breach plans. ${BRAND.company}'s team can review those and help you fix what the check finds.`],
];

// Structured data (schema.org) for the checker's home page.
export function structuredData(home = homeUrl()) {
  const url = home || undefined;
  const org = { '@type': 'Organization', name: BRAND.legalName, alternateName: BRAND.company, url: BRAND.website, email: BRAND.contactEmail, telephone: BRAND.contactPhone };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: `${BRAND.company} ${BRAND.product}`,
      url,
      description: SEO.description,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any (runs in the browser)',
      isAccessibleForFree: true,
      inLanguage: 'en-IN',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      provider: org,
      areaServed: { '@type': 'Country', name: 'India' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
}

// JSON for a <script type="application/ld+json">, safe to place inside HTML.
export const jsonLd = (data) => JSON.stringify(data).replace(/</g, '\\u003c');
