// A phone number someone can really call: 10 digits in India, with or without +91 or 0 in
// front, or a number from another country that starts with + and its country code.
export function validPhone(text) {
  if (!/^\+?[\d\s()-]{7,20}$/.test(text)) return false;
  const digits = text.replace(/\D/g, '').replace(/^00/, '');
  const abroad = /^\s*(\+|00)/.test(text) && !digits.startsWith('91');
  return abroad ? /^[1-9]\d{7,14}$/.test(digits) : /^(91|0)?[1-9]\d{9}$/.test(digits);
}
export const PHONE_HELP = 'Enter a 10-digit phone number, such as 98765 43210. For another country, start with + and the country code.';
