// Every date the team sees is Indian Standard Time, whatever the server's own clock says.
const IST = 'Asia/Kolkata';
const parse = (iso) => { const d = new Date(iso); return iso && !Number.isNaN(d.getTime()) ? d : null; };

// Tue, 15 Dec, 10:39 am. The year is added when it is not this year.
export function istText(iso) {
  const d = parse(iso);
  if (!d) return '';
  const year = istDay(d).slice(0, 4) === istDay(Date.now()).slice(0, 4) ? {} : { year: 'numeric' };
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...year, timeZone: IST })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST })}`;
}
// 2026-12-15 10:39, which spreadsheets read as a date and sort correctly.
export const istStamp = (iso) => parse(iso)?.toLocaleString('sv-SE',
  { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: IST }) ?? '';
// 2026-12-15: the calendar day in India.
export const istDay = (when) => new Date(when).toLocaleDateString('en-CA', { timeZone: IST });
// December 2026, for a month such as 2026-12.
export const monthText = (month) => new Date(`${month}-15T12:00:00+05:30`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: IST });
// Tue, 15 Dec, for a plain calendar day such as a planned call.
export const dayText = (day) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST });
