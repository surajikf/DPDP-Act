// IKF branding. Contact details can be overridden in .env.local.
export const BRAND = {
  company: process.env.BRAND_COMPANY || 'IKF',
  legalName: 'I Knowledge Factory Pvt. Ltd.',
  website: 'https://www.ikf.co.in',
  product: 'DPDP Compliance Checker',
  contactEmail: process.env.BRAND_EMAIL || 'enquiry@ikf.co.in',
  contactPhone: process.env.BRAND_PHONE || '+91 95039 39911',
  leadRetentionMonths: 12,
  // Where this checker is hosted, for links in emails. PUBLIC_URL wins if set; otherwise, on
  // Vercel, the project's production domain, which Vercel keeps up to date when a domain is
  // added. Read on each use, so a new domain needs no code change.
  get publicUrl() {
    const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    return (process.env.PUBLIC_URL || (vercel ? `https://${vercel}` : '')).replace(/\/+$/, '');
  },
};

export const DISCLAIMER =
  'This is an automated check of publicly visible pages. It is not legal advice and does not certify compliance with the DPDP Act, 2023 or the DPDP Rules, 2025.';
