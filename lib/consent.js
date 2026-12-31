// The exact words people agree to. The forms show them and the server stores them with each
// enquiry, so we can prove what was agreed and when (Section 6 of the DPDP Act).
// When the Privacy Policy changes, change the date here too, in both languages' pages.
export const POLICY_DATE = '2026-12-30';
export const CONSENT = {
  report: (company) => `I agree that ${company} may use my name, email and phone number to prepare my website audit and contact me about it.`,
  review: (company) => `I agree that ${company} may use my name, email and phone number to check my website by hand and contact me about it.`,
  campaign: (company) => `I agree that ${company} may use my name, email and phone number to prepare my cold email proposal and contact me about it.`,
  marketing: 'Send me occasional DPDP updates and offers. (optional)',
  campaignMarketing: (company) => `Send me occasional updates and offers from ${company}. (optional)`,
};
export const consentRecord = (kind, company, marketing) =>
  `Ticked: "${CONSENT[kind](company)}" ${marketing ? 'Ticked' : 'Not ticked'}: "${kind === 'campaign' ? CONSENT.campaignMarketing(company) : CONSENT.marketing}" Privacy Policy of ${POLICY_DATE}.`;
