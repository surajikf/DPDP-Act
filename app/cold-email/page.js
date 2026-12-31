import './cold-email.css';
import Audit from './audit.js';
import { BRAND } from '../../lib/brand.js';
import { ROLES, SECTORS } from '../../lib/outreach/sectors.js';

const title = 'Cold Email Opportunity Audit: See Who Could Buy From You';
const description = 'Free audit for your company website. See which companies could buy from you, who to contact there and what your first emails would say.';
export const metadata = {
  title: { absolute: `${title} | ${BRAND.company}` }, description,
  robots: { index: false, follow: false }, // until the page is announced
  openGraph: { title, description }, twitter: { title, description },
};

const SHOWS = [
  ['Your market', 'What you sell, and which companies are similar to yours.'],
  ['Your buyers', 'Which kinds of companies usually buy what you sell.'],
  ['Companies to write to', 'A list picked for you, without the clients already named on your website.'],
  ['The right people', 'The name and job title of the person to contact at each company.'],
  ['Your first emails', 'A short email for each person, and the follow-ups if they do not reply.'],
  ['Your campaign plan', 'Which country to write to, and how many emails to send each month.'],
];
const STEPS = [
  ['1. Enter your website', 'We read it to understand what you sell and who your clients are.'],
  ['2. Choose the companies', 'Pick the companies you like and the job titles you want to reach.'],
  ['3. See people and emails', 'We find the right people and write the first email to each one.'],
  ['4. Get your proposal', 'Fill in a short form and download your campaign plan as a PDF.'],
];
const FAQ = [
  ['What is a cold email?', 'It is a short business email to someone who does not know your company yet. It introduces what you do and asks one simple question, to start a conversation.'],
  ['What does this audit do?', 'It reads your website, works out who usually buys from a company like yours, and suggests companies to write to. Then it finds the right people there and writes the first emails.'],
  ['How do you choose the companies?', 'We look at your field and pick companies in India from the fields that usually buy from it. We leave out clients already named on your website. If you come back, new companies come first.'],
  ['Where do the names come from?', 'From each company’s own public website. If a company does not name its people there, we do not guess.'],
  ['Why are the email addresses hidden?', 'To protect the people on the list. We confirm each person and email address before a campaign starts.'],
  ['Will you email anyone from this page?', 'No. Nothing is sent from this page. A campaign starts only after you approve the list, the emails and the start date.'],
  ['Is the audit free?', 'Yes. The audit and the proposal are free.'],
  ['How many replies will I get?', 'Nobody can promise that. It depends on what you sell, who we write to and the time of year.'],
  ['What if you cannot read my website?', 'Some websites block automatic visits. We will tell you why, and you can choose your field yourself and continue.'],
  ['What happens after I fill in the form?', 'You can download your proposal straight away. Our team will then contact you to talk about it.'],
];

export default function ColdEmail() {
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Free cold email opportunity audit</p>
          <h1>Which companies could be <span className="highlight">your next clients?</span></h1>
          <p className="lead">We read your website and show you companies that could buy from you, the right person to contact at each one, and the first emails to send them.</p>
        </div>
        <div className="countdown">
          <span className="countdown-number">2</span>
          <span>minutes, from your website to your first emails</span>
        </div>
      </section>

      <Audit company={BRAND.company} email={BRAND.contactEmail} phone={BRAND.contactPhone}
        roles={ROLES.map(({ id, name }) => ({ id, name }))} sectors={Object.entries(SECTORS).map(([id, { name }]) => ({ id, name }))} />

      <section className="explain">
        <h2>What the audit shows you</h2>
        <div className="grid">{SHOWS.map(([name, text]) => <div className="tile" key={name}><strong>{name}</strong><p>{text}</p></div>)}</div>
        <p className="muted">We only look at pages anyone can see. We never fill in forms or log in.</p>
      </section>

      <section className="explain law">
        <h2>How it works</h2>
        <div className="grid">{STEPS.map(([name, text]) => <div className="tile" key={name}><strong>{name}</strong><p>{text}</p></div>)}</div>
      </section>

      <section className="explain faq">
        <h2>Common questions</h2>
        {FAQ.map(([question, answer]) => <details key={question} name="faq"><summary>{question}</summary><p>{answer}</p></details>)}
        <p className="muted small">The number of replies cannot be promised.</p>
      </section>
    </>
  );
}
