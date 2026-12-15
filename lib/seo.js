// Search engine text and structured data. Kept in one place so the visible page and the
// structured data always say the same thing (search engines check that they match).
import { BRAND } from './brand.js';
import { PENALTY } from './checks.js';

export const SEO = {
  title: 'DPDP Compliance Checker: Free DPDP Act Website Check',
  description: "Free DPDP Act check for your website. See your score, your biggest problems and how to fix them, in about two minutes.",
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
    "It is India's data protection law, passed in 2023. It sets rules for how businesses collect, use, keep and delete people's personal details, like names, emails and phone numbers. It also gives people rights over their own details. Extra rules added in 2025 fill in the detail."],
  ['How is DPDP different from GDPR?',
    "GDPR is Europe's law. Both mostly rely on asking people for permission. India's law covers details collected digitally, gives businesses fewer other reasons to use data without permission, and is enforced by India's Data Protection Board."],
  ['Does the DPDP Act apply to my business?',
    'Yes, if you collect details of people in India online, for example through a contact form, online orders, a newsletter, website analytics or a customer database. Small businesses are covered too, and so are businesses abroad that sell to people in India.'],
  ["Does DPDP apply to my website's contact form?",
    'Yes. If your form asks for a name, email or phone number, it must say why you need them and ask for permission right there on the form.'],
  ['When does the DPDP Act come into force?',
    'Most of the rules apply from 13 May 2027. Some parts start earlier, so it is worth starting now.'],
  ['What are the penalties under the DPDP Act?',
    `Fines can go up to ${crore('security')} for not keeping data safe, up to ${crore('children')} for hiding a data leak or misusing children's data, and up to ${crore('general')} for other mistakes. These are the highest possible fines, for each case.`],
  ["We have a privacy policy. Isn't that enough?",
    'Usually not. Most privacy policies need updating for this law. People must also be told, right where you collect their details, what you collect, why, and how they can change their mind or complain. And you must ask for permission and keep a record of it.'],
  ['Can I still run Google Analytics, Meta Pixel and remarketing under DPDP?',
    'Yes, but usually only after the visitor says yes. These tools should not start tracking before that.'],
  ['Will consent banners hurt our analytics and ads?',
    'Poorly made ones can. We set them up so you keep as much of your tracking as the law allows.'],
  ['How do I make my website DPDP compliant?',
    'Have a clear privacy policy written for this law. Show a cookie banner where saying no is as easy as saying yes, and do not track anyone before they agree. Make your forms say why you need each detail. Give people an easy way to see, correct or delete their details and to complain. Behind the scenes, keep data safe, have a plan for data leaks, and have proper contracts with any company that handles your customers’ data.'],
  ['How long does DPDP compliance take?',
    'It depends on how many websites, forms and tools you use. One website and the work behind it can often be fixed in 6 to 10 weeks. An audit tells you your real timeline.'],
  ['Is DPDP compliance a one-time job?',
    'No. As your website and the rules change, you need to keep your permission records, request handling and partner contracts up to date.'],
  ['What does this DPDP compliance checker check?',
    "It visits your website like a new visitor would. It looks at your privacy policy, whether you track visitors before asking, your cookie banner, your forms, how people can use their rights, children's data and basic security. Then it gives you a score out of 100."],
  ['Is the check free, and is it legal advice?',
    `Yes, the check is free. You get your score, how you do in each area and the most important issues to look at first, so you know where you stand. For the full picture, every issue with step-by-step fixes and a chat with our team, you can ask our team for the complete DPDP audit. The check looks at the pages anyone can see, so it is a helpful guide rather than legal advice. Things inside your business, like contracts or a plan for data leaks, need a person to review, and ${BRAND.company}'s team is happy to help with that.`],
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
