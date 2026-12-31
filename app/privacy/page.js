import { BRAND } from '../../lib/brand.js';
import { withBase } from '../../lib/base.js';
import { POLICY_DATE } from '../../lib/consent.js';

export const metadata = { title: 'Privacy Policy' };

// What this page says must match what the app does. Check lib/db.js (what is stored, and
// purgeOld for how long) and lib/send.js before changing either. Keep hi/page.js the same.
export default function Privacy() {
  const request = <a href={withBase('/data-request')}>data request form</a>;
  const date = new Date(`${POLICY_DATE}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article className="policy">
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated: {date} · <a href={withBase('/privacy/hi')} hrefLang="hi" lang="hi">हिन्दी में पढ़ें</a></p>
      <p>This policy is for the {BRAND.product} and our Cold Email Opportunity Audit, two free tools by {BRAND.legalName} (“{BRAND.company}”, “we”). It explains what we do with your personal data under India’s Digital Personal Data Protection Act, 2023 (DPDP Act).</p>

      <h2>What we collect and why</h2>
      <p>We collect your name, email address, phone number (if you give it) and network (IP) address. We use your personal data to provide your audit, contact you about it, answer your requests and prevent misuse. This table shows each detail and its purpose.</p>
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">When</th><th scope="col">What we collect</th><th scope="col">Why</th></tr></thead>
        <tbody>
          <tr><td>You check a website</td><td>The website address and the results. We do not ask who you are.</td><td>To show you the score, compare later checks, and let our team see which websites were checked.</td></tr>
          <tr><td>You fill in our form</td><td>Your name, work email address and, if you give it, phone number. Also what you agreed to, and when.</td><td>To prepare your website audit or review and contact you about it.</td></tr>
          <tr><td>You use the Cold Email Opportunity Audit</td><td>The website address, what the company sells, the companies we showed for it and the choices you made. We do not ask who you are.</td><td>To show new companies first next time, and let our team see which websites were audited.</td></tr>
          <tr><td>You ask for a cold email proposal</td><td>Your name, work email address and, if you give it, phone number. Also the campaign you planned, what you agreed to, and when.</td><td>To prepare your proposal and contact you about it.</td></tr>
          <tr><td>You tick the box for updates</td><td>Your name and email address.</td><td>To invite you to check your website again and send DPDP updates and offers. On the cold email page: to send updates and offers from us.</td></tr>
          <tr><td>Our team talks to you</td><td>Short notes about our calls and messages.</td><td>To remember what you asked for.</td></tr>
          <tr><td>You send a data request</td><td>Your email address and message.</td><td>To answer your request and keep a record of the answer.</td></tr>
          <tr><td>You use this website</td><td>Your network (IP) address, for up to 2 days.</td><td>To stop misuse, such as too many checks.</td></tr>
        </tbody>
      </table></div>
      <p>We use your personal data only to do the things in this table. We ask for your permission before you send our forms. Your phone number and the updates are always optional.</p>
      <p>Our team may also add the business contact details of a website’s owner that the company has made public, to offer our help. If that is you, you can ask us to delete them at any time.</p>

      <h2>Cookies</h2>
      <p>We do not use analytics, advertising or tracking cookies. Only our own team’s sign-in uses a cookie.</p>

      <h2>Who we share it with</h2>
      <p>We do not sell your data. These service providers handle it for us:</p>
      <ul>
        <li><b>Vercel</b> runs this website.</li>
        <li><b>Supabase</b> stores our database, in Mumbai, India.</li>
        <li><b>Google</b> sends and stores our emails. After you fill in the form, it also tests the speed of the website. For that we give Google only the website address.</li>
        <li><b>WhatsApp</b>, if our team messages you there.</li>
      </ul>
      <p>Some of them may handle data outside India, as the DPDP Act allows. We may also share data if the law requires it.</p>

      <h2>How long we keep it</h2>
      <p>We delete these records from our database after {BRAND.leadRetentionMonths} months, or sooner if you ask, unless a law requires us to keep them. Emails you exchange with us can stay in our mailbox longer. Ask us and we will delete those too.</p>

      <h2>Your rights</h2>
      <p>You can use our {request} at any time to:</p>
      <ul>
        <li>see the personal data we have about you and who we shared it with (access)</li>
        <li>correct, complete or update it</li>
        <li>erase it</li>
        <li>withdraw your consent. We then stop using your data and delete it. This does not change what we did before.</li>
        <li>nominate another person to use these rights for you if you die or cannot act yourself</li>
      </ul>
      <p>To stop only the updates and offers, reply “stop” to any of those emails.</p>

      <h2>Questions and complaints</h2>
      <p>Contact our Grievance Officer:</p>
      <p>{BRAND.legalName}<br />Email: <a href={`mailto:${BRAND.contactEmail}?subject=${encodeURIComponent('Privacy question')}`}>{BRAND.contactEmail}</a><br />Phone: <a href={`tel:${BRAND.contactPhone.replace(/[^\d+]/g, '')}`}>{BRAND.contactPhone}</a></p>
      <p>We answer every request and complaint within 90 days. If you are not satisfied with our answer, you can complain to the Data Protection Board of India.</p>

      <h2>Safety</h2>
      <p>This website uses a secure connection. Only approved members of our team can open the records. If a data leak affects you, we will tell you and the Data Protection Board of India without delay.</p>

      <h2>Children</h2>
      <p>This tool is for businesses. It is not meant for anyone under 18, and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will show the new date at the top. If we want to use your data for something new, we will ask you first.</p>
    </article>
  );
}
