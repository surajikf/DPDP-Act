import { BRAND } from '../../lib/brand.js';

import { withBase } from '../../lib/base.js';
export const metadata = { title: 'Privacy Policy' };

export default function Privacy() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p><strong>Draft. Have a lawyer review this before you publish the tool.</strong></p>
      <h2>Personal data we collect</h2>
      <p>If you ask for a full report, or for a manual review when our automatic check cannot open your site: your name, email address and, if you give it, phone number. We also keep the website address you checked and its results. If you send a data request: your email address and message. Your network address is held briefly in memory to limit misuse.</p>
      <h2>Purpose</h2>
      <p>We use your details to provide your report or review, to email you a copy of your summary, and to follow up about it. If you tick the box for updates, we also invite you to check your website again after 30 days and send occasional DPDP updates and offers; reply "stop" to any of these to opt out. We use data request details only to answer the request.</p>
      <h2>Sharing</h2>
      <p>We do not sell your data. Our hosting and database providers store it, and Google Workspace holds a copy in a spreadsheet our sales team uses to follow up, and sends our emails to you. They process it only on our behalf.</p>
      <h2>How long we keep it</h2>
      <p>We delete these records after {BRAND.leadRetentionMonths} months, or sooner if you ask.</p>
      <h2>Your rights</h2>
      <p>You may access, correct, update or erase your data, nominate someone to act for you, and withdraw consent at any time using our <a href={withBase('/data-request')}>data request form</a>.</p>
      <h2>Complaints and contact</h2>
      <p>Send grievances to our privacy contact at {BRAND.contactEmail} or {BRAND.contactPhone}. If we do not resolve your grievance, you may complain to the Data Protection Board of India.</p>
      <h2>Cookies and security</h2>
      <p>This site sets no analytics or advertising cookies. We limit access to the records to authorised staff.</p>
    </>
  );
}
