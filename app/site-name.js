'use client';
import { usePathname } from 'next/navigation';
import { withBase } from '../lib/base.js';

// The cold email audit shares this website with the DPDP checker, under its own name.
const onColdEmail = (path) => /\/cold-email\/?$/.test(path || '');

export function SiteLogo({ company, product }) {
  const cold = onColdEmail(usePathname());
  const name = cold ? 'Cold Email Opportunity Audit' : product;
  return (
    <a href={withBase(cold ? '/cold-email' : '/')} className="logo" aria-label={`${company} ${name} home`}>
      <img src={withBase('/ikf-logo-white.svg')} alt={company} width="72" height="41" />
      <span>{name}</span>
    </a>
  );
}

export function SiteNote({ text }) {
  return <p className="footer-note">{onColdEmail(usePathname()) ? 'No campaign email is sent from this page. The number of replies cannot be promised. We remember which companies we showed for your website, so that new ones come first next time.' : text}</p>;
}
