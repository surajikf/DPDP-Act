// How the admin looks: styles, icons and the logo.
import fs from 'node:fs';
import path from 'node:path';
import { withBase } from './base.js';

// Sora, as on ikf.co.in and the checker page. Its letters are wide, so they are drawn a little smaller.
export const FONT_FILE = withBase('/fonts/sora-latin.woff2');
const FACES = [
  [FONT_FILE, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
  [withBase('/fonts/sora-latin-ext.woff2'), 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF'],
].map(([file, range]) => `@font-face{font-family:Sora;font-weight:100 800;font-display:swap;size-adjust:94%;src:url(${file}) format("woff2");unicode-range:${range}}`).join('');
const FONT = 'Sora,system-ui,-apple-system,"Segoe UI",Arial,sans-serif';

export const CSS = `${FACES}
  /* Colours and what they mean. Yellow: do this next, or a number that waits for you. Dark blue: the
     main button. Red: late, delete, or something went wrong. Green: saved, or a client. */
  *{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}
  :root{--ink:#1b1733;--soft:#5b5675;--line:#e4e1ef;--edge:#cfcbe3;--brand:#17008a;--sun:#fecb1a;--wash:#f2f1f9;--todo:#fff6d6;--late:#b3261e}
  body{margin:0;background:#f7f7fb;color:var(--ink);font:16px/1.5 ${FONT};display:grid;grid-template-columns:232px minmax(0,1fr);min-height:100vh}
  main{padding:30px 44px 64px;width:100%;max-width:1240px}
  h1{font-size:28px;line-height:1.2;letter-spacing:-.01em;margin:0;overflow-wrap:anywhere}h2{font-size:18px;line-height:1.35;margin:0 0 12px}h3{font-size:16px;margin:0}p{margin:4px 0}
  a{color:var(--brand);text-underline-offset:3px;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
  :focus-visible{outline:2px solid var(--brand);outline-offset:2px;border-radius:6px}
  .muted{color:var(--soft)}.small{font-size:14px}.late{color:var(--late);font-weight:650}.good{color:#11602f;font-weight:650}
  .ico{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
  .skip{position:absolute;left:-999px;top:8px;z-index:9;background:#fff;padding:10px 16px;border-radius:10px}.skip:focus{left:8px}

  /* The side menu */
  .side{background:var(--brand);color:#fff;position:sticky;top:0;height:100vh;padding:24px 14px 16px;display:flex;flex-direction:column}.side :focus-visible{outline-color:var(--sun)}
  .top{display:flex;align-items:flex-start;justify-content:space-between;padding-bottom:26px}.brand{display:block;padding:0 10px;text-decoration:none}.brand svg{width:92px;height:52px;display:block}
  .side .fold{display:grid;place-items:center;width:38px;height:38px;padding:0;background:none;border:0;border-radius:10px;color:#dcd7ff}.side .fold:hover{background:rgba(255,255,255,.12)}
  /* Two sections: a heading with an icon, its pages in line under the name, and a line between them. */
  nav[aria-label=Admin]>div{display:grid;gap:2px}nav[aria-label=Admin]>div+div{margin-top:18px;padding-top:18px;border-top:1px solid rgba(255,255,255,.2)}
  .side .part{display:flex;align-items:center;gap:12px;margin:0 0 4px;padding:4px 12px;color:#fff;font-size:15px;line-height:1.4;font-weight:700;white-space:nowrap}
  .side nav a,.end a,.end button{display:flex;align-items:center;justify-content:flex-start;gap:12px;width:100%;color:#e2deff;text-decoration:none;text-align:left;font-weight:400;white-space:normal;padding:10px 12px;border:0;border-radius:10px;background:none}
  .side nav a:hover,.end a:hover,.end button:hover{background:rgba(255,255,255,.09);color:#fff}.side a[aria-current]{background:#fff;color:var(--brand);font-weight:650}
  .end{display:grid;gap:4px;border-top:1px solid rgba(255,255,255,.17);margin-top:16px;padding-top:12px}.end .label{min-width:0}.end small{display:block;color:#c9c2fa;font-size:13.5px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .n{margin-left:auto;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;background:var(--sun);color:#2a1d00;border-radius:99px;padding:0 9px;white-space:nowrap}
  :root:not([data-menu=small]) .side nav .ico+.label{margin-left:31px}:root:not([data-menu=small]) .side nav a>.ico{display:none}
  .unit{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.bar,.drawer-top{display:none}

  /* Buttons */
  .btn,button{display:inline-flex;align-items:center;justify-content:center;gap:8px;font:inherit;font-weight:600;line-height:1.4;border:1px solid var(--brand);background:var(--brand);color:#fff;border-radius:10px;padding:8px 16px;min-height:42px;text-decoration:none;cursor:pointer;white-space:nowrap}
  .btn .ico{width:18px;height:18px}.btn:hover,button:hover{background:#2a0fae}.btn.light,button.light{background:#fff;color:var(--brand);border-color:var(--edge)}.btn.light:hover,button.light:hover{background:var(--wash)}.mini{font-size:15px}
  button.link,.link{background:none;border:0;min-height:0;padding:4px 0;color:var(--late);font-weight:400;font-size:14px;text-decoration:underline;text-underline-offset:3px}button.link:hover{background:none;text-decoration-thickness:2px}.link.quiet{color:var(--brand)}
  button.danger{background:var(--late);border-color:var(--late)}button.danger:hover{background:#8f1d13}button[aria-busy]{opacity:.6}.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}

  /* Parts that every page shares */
  .head{display:flex;flex-wrap:wrap;gap:12px 10px;align-items:center;margin-bottom:18px}.head h1{margin-right:auto}.lede{margin:-10px 0 18px;max-width:75ch}
  .panel{background:#fff;border:1px solid var(--line);border-radius:14px}.pad{padding:20px 22px}.gapped{display:grid;gap:18px}.must{color:#b42318}.gapped>*{min-width:0}
  .alert,.notice,.saved{border-radius:12px;padding:11px 16px;margin:0 0 14px;overflow-wrap:anywhere}.alert{background:#fdeceb;color:#8f1d13}.notice{background:var(--todo)}
  /* Calm colours: the website turned us away, nothing of ours is broken. */
  .stopped{padding:16px 18px;border-radius:12px;margin:0 0 14px;overflow-wrap:anywhere;background:var(--wash);color:var(--ink);border:1px solid var(--line)}.stopped h2{font-size:18px;color:inherit;margin:0 0 6px}.stopped h3{font-size:15px;color:inherit;margin:14px 0 4px}.stopped p{margin:0}.stopped ul{margin:0;padding-left:20px}.stopped li{margin:6px 0}.stopped .small{margin-top:12px}
  .saved{background:#e4f5ea;color:#11602f;display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center}.saved a,.saved button.link{color:#0b4a22;font-weight:650;font-size:16px}
  .next{background:var(--todo);border:1px solid #f3d77a;border-radius:14px;padding:15px 20px;margin:0 0 18px;display:flex;gap:12px 18px;align-items:center;flex-wrap:wrap}.next>div:first-child{flex:1 1 300px;min-width:0;overflow-wrap:anywhere}.next b.big{font-size:18px}.next .late{font-weight:650}.next.calm{background:#fff;border-color:var(--line)}
  .tabs{display:flex;gap:26px;border-bottom:1px solid #dcd9ea;margin:0 0 16px;overflow-x:auto;scrollbar-width:none}.tabs a{flex:none;padding:10px 2px;color:var(--soft);white-space:nowrap;text-decoration:none;border-bottom:3px solid transparent}.tabs a:hover{color:var(--brand)}.tabs a[aria-current]{color:var(--brand);font-weight:650;border-color:var(--brand)}.tabs b{font-weight:inherit}.tabs a:focus-visible{outline-offset:-3px}
  .about{margin:0 0 12px}.empty{padding:34px 20px;color:var(--soft);text-align:center}
  .tag{display:inline-block;font-size:13.5px;font-weight:600;border-radius:99px;padding:1px 10px;background:#eceaf5;color:#3d3760}.tag.won{background:#e1f4e8;color:#11602f}
  .cols{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px;align-items:start}.cols>*{min-width:0}

  /* Search, and the small menus called Filter and More */
  .tools{display:flex;gap:10px;align-items:center}.find{position:relative;display:flex}.find input{width:300px;padding-right:46px}.find button{position:absolute;right:0;top:0;height:100%;min-height:0;width:44px;padding:0;background:none;border:0;color:var(--brand)}.find button:hover{background:none}.find .ico{width:20px;height:20px}
  .menu{position:relative;border:0;padding:0}.menu>summary{list-style:none}.menu>summary::-webkit-details-marker{display:none}.menu>summary::after{content:"";width:7px;height:7px;margin:-4px 0 0 2px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}.menu[open]>summary{background:var(--wash)}.menu>summary.on{background:#e7e4f8;border-color:var(--brand)}
  .menu>div{position:absolute;z-index:4;right:0;top:calc(100% + 6px);width:290px;max-width:calc(100vw - 32px);background:#fff;border:1px solid var(--edge);border-radius:14px;box-shadow:0 12px 34px rgba(20,10,80,.18);padding:16px}.menu .stack select{width:100%}
  .choices>div{padding:6px}.choices a,.choices button{display:flex;justify-content:flex-start;width:100%;min-height:44px;padding:10px 12px;border:0;border-radius:9px;background:none;color:var(--brand);font-weight:400;font-size:16px;text-decoration:none;white-space:normal;text-align:left}.choices a:hover,.choices button:hover{background:var(--wash)}.choices button.red{color:var(--late)}

  /* Rows: the same in every list */
  .list{list-style:none;margin:0;padding:0}.list+h2,.empty+h2{margin-top:28px}.row{position:relative;display:grid;gap:6px 18px;align-items:center;padding:14px 20px;border-top:1px solid #ebe9f4}.row:first-child{border:0}.row:hover{background:#fcfcff}.row>*{min-width:0;overflow-wrap:anywhere}
  .site{grid-template-columns:46px minmax(0,1.25fr) minmax(0,1.15fr) minmax(0,1.2fr) 188px}.lead{grid-template-columns:46px minmax(0,1fr) minmax(0,2.7fr) 150px}.plain{grid-template-columns:minmax(0,1fr) auto}.audited{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.5fr) 110px}
  .name{font-weight:650;text-decoration:none}.name::after{content:"";position:absolute;inset:0;border-radius:inherit}.name:hover{text-decoration:underline}.name:focus-visible{outline:0}.name:focus-visible::after{outline:2px solid var(--brand);outline-offset:-3px;border-radius:8px}
  .go{position:relative;z-index:1;display:grid;gap:4px;justify-items:stretch;text-align:center}.go form{display:grid}.plain .go{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center}.row p a{position:relative;z-index:1}
  .after{position:relative;z-index:1;grid-column:1/-1;margin-top:6px}.site .after{grid-column:2/-1}.after p{margin:0 0 8px;font-weight:650}.row:has(.after:not([hidden])){background:#fffaf0}.outcomes{display:flex;flex-wrap:wrap;gap:8px}.after button{padding:8px 14px}
  .head-line{display:flex;flex-wrap:wrap;gap:0 10px;align-items:baseline}mark{background:#e4e0fa;color:inherit;border-radius:4px;padding:0 3px;font-weight:600}.ring .small-word{font-size:9px;font-weight:500;fill:var(--soft)}
  .words p{margin:2px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ring{width:46px;height:46px;display:block;flex:none}.ring.big{width:64px;height:64px}.ring circle{fill:#fff;stroke-width:4}.ring .rail{stroke:#eceaf5}.ring text{font:700 15px ${FONT};fill:var(--ink);text-anchor:middle;font-variant-numeric:tabular-nums}.ring .none{font-size:10px;font-weight:500}

  /* One website, one person */
  .back{margin:0 0 14px;font-size:15px}.back a{text-decoration:none}.back a:hover{text-decoration:underline}.person-head{display:flex;gap:16px;align-items:center;margin-right:auto;min-width:0;flex:1 1 340px}.person-head h1{font-size:26px}.person-head p{margin:2px 0 0;overflow-wrap:anywhere}
  .links{display:flex;flex-wrap:wrap;align-items:center;gap:2px 18px;font-weight:600;font-size:15px}.links>a{padding:8px 0;text-decoration:none}.links>a:hover{text-decoration:underline}.links .menu>summary{display:flex;align-items:center;gap:6px;padding:8px 0;color:var(--brand);cursor:pointer}.links .menu[open]>summary{background:none}
  .told{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px 10px}.told>span{display:grid;gap:3px;text-align:center}.told small{font-size:13.5px;color:var(--soft)}
  .pluses{display:flex;flex-wrap:wrap;gap:4px 24px;margin-top:12px}.plus{border:0;padding:0}.plus[open]{flex-basis:100%}.plus>summary{list-style:none;display:inline-block;padding:6px 0;color:var(--brand);font-size:15px}.plus>summary::-webkit-details-marker{display:none}.plus>summary::before{content:"+ "}.plus[open]>summary::before{content:"– "}.plus textarea{width:100%}.plus .actions{margin-top:8px}
  .ask{background:var(--wash);border-radius:10px;padding:13px 16px;margin:0}.points{list-style:none;counter-reset:p;margin:16px 0 0;padding:0}.points li{counter-increment:p;border-top:1px solid #ebe9f4;padding:12px 0;overflow-wrap:anywhere}.points h3::before{content:counter(p) ". "}
  .msg{border-top:1px solid #ebe9f4;padding:14px 0}.msg:first-of-type{border:0}.text{white-space:pre-line;background:var(--wash);border-radius:10px;padding:10px 14px;margin:8px 0 10px;overflow-wrap:anywhere}
  .time{list-style:none;margin:0;padding:0}.time li{padding:10px 0;border-top:1px solid #ebe9f4;overflow-wrap:anywhere}.time li:first-child{border:0;padding-top:0}.body,.said{white-space:pre-line}.time .actions{gap:0 16px;align-items:flex-start}.time details,.person details,.talk details,.say details{border:0;padding:4px 0 0}
  .person{padding:18px 22px;border-top:1px solid var(--line);overflow-wrap:anywhere}.person:first-child{border:0}details.edit>summary{color:var(--brand);font-size:15px;display:inline-block;padding:4px 0}details.edit[open]{flex-basis:100%}details.edit form{padding:10px 0 4px}
  .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px 20px;margin:0;overflow-wrap:anywhere}.facts dt{font-size:14px;color:var(--soft)}.facts dd{margin:0}
  .talk{list-style:none;margin:0;padding:0}.talk li{padding:14px 0;border-top:1px solid #ebe9f4;overflow-wrap:anywhere}.talk li:first-child{border:0;padding-top:0}.said{margin-top:6px;max-width:70ch}.talk .theirs .said{background:var(--wash);border-radius:10px;padding:12px 16px}.earlier{border:0;padding:0 0 12px}.earlier>summary,.talk summary,.say summary{color:var(--brand)}.earlier+.talk{border-top:1px solid #ebe9f4;padding-top:14px}
  svg.trend{width:100%;height:70px;display:block;margin:2px 0 4px}.hist{display:flex;justify-content:space-between;gap:10px}

  /* Forms and popups */
  input,select,textarea{font:inherit;color:inherit;border:1px solid #a9a3c6;border-radius:10px;padding:8px 12px;min-height:42px;background:#fff;max-width:100%}label,legend{display:block;font-size:14.5px;color:#45405f;margin-bottom:4px;padding:0}fieldset{border:0;padding:0;margin:0}
  [data-letter] textarea,[data-chat] textarea{field-sizing:content;min-height:240px}.stack>*+*{margin-top:14px}.stack>[type=hidden]+:not([type=hidden]){margin-top:0}.stack input,.stack select,.stack textarea{width:100%}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.two>div{min-width:0}.hint{font-size:14px;color:var(--soft);margin:5px 0 0}.hint+input{margin-top:8px}.ones{display:grid;gap:8px;margin:8px 0 10px}.one{display:flex;gap:4px;align-items:center}.one input{flex:1;min-width:0}.one .bin{display:inline-flex;flex:none}
  .quick{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.quick button{font-size:14.5px;font-weight:500;min-height:36px;padding:5px 13px}form.side-by{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.grow{flex:1 1 220px}.grow input{width:100%}
  details{border-top:1px solid var(--line);padding:11px 0}summary{cursor:pointer}iframe{width:100%;height:560px;border:1px solid var(--line);border-radius:10px;margin-top:10px;background:#f4f2fb}
  dialog .day,dialog .note{margin-top:16px}dialog .day{padding-top:14px;border-top:1px solid var(--line)}dialog .day label,dialog .note label{margin:0;font-weight:600}dialog .note textarea{width:100%;margin-top:6px}dialog .quick{display:grid;grid-template-columns:repeat(2,1fr)}dialog .quick button{display:grid;gap:0;min-height:44px;line-height:1.3}dialog .quick small{font-size:13px;font-weight:400;color:var(--soft)}dialog .quick [aria-pressed=true]{border-color:var(--brand);background:#eeebff}dialog .day input{width:100%;margin-top:8px}dialog .day .hint:empty{display:none}
  dialog{border:0;border-radius:16px;padding:24px;width:min(440px,calc(100vw - 32px));color:inherit}dialog::backdrop{background:rgba(20,10,60,.5)}dialog h2{margin:0 0 8px}dialog p{margin:0}dialog ul{margin:6px 0 0;padding-left:20px}dialog li{margin:5px 0;overflow-wrap:anywhere}dialog .actions,.confirm .actions{justify-content:flex-end;margin-top:22px}.narrow{max-width:640px}
  .fresh:not(.link){position:fixed;z-index:4;top:14px;left:50%;transform:translateX(-50%);background:var(--sun);border-color:var(--sun);color:#241a00;box-shadow:0 6px 22px rgba(20,12,60,.28)}.tail{display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center;margin-top:18px}

  /* Settings */
  .panel+h2{margin-top:28px}.between{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center}.between>div:first-child{flex:1 1 280px;min-width:0;overflow-wrap:anywhere}.between p{margin:4px 0 0}.cols.even{grid-template-columns:repeat(2,minmax(0,1fr))}
  .switch,.way{display:flex;gap:12px;align-items:flex-start;margin:0;color:inherit;font-size:16px;cursor:pointer}.stack .switch input,.stack .way input{width:20px;height:20px;min-height:0;flex:none;margin:3px 0 0;accent-color:var(--brand)}.ways{display:grid;gap:8px;margin-top:6px}.way{border:1px solid var(--edge);border-radius:12px;padding:12px 14px}.way:has(:checked){border-color:var(--brand);background:#f3f1fd}
  button.toggle{background:none;border:0;color:var(--soft);padding:8px 4px;min-width:84px;justify-content:flex-start;gap:10px}button.toggle:hover{background:none}.toggle::before{content:"";width:40px;height:22px;flex:none;border-radius:99px;background:radial-gradient(circle at 11px 50%,#fff 8px,transparent 8.6px) #77728f}.toggle[aria-checked=true]{color:#11602f}.toggle[aria-checked=true]::before{background:radial-gradient(circle at 29px 50%,#fff 8px,transparent 8.6px) #1b7f41}
  button.bin{background:none;border:0;color:var(--soft);padding:10px;min-width:44px;min-height:44px;justify-content:center}button.bin:hover,button.bin:focus-visible{color:#b3261e;background:#fdeeed}.site .go{display:flex;gap:4px;align-items:center;justify-content:flex-end}.site .go>:first-child{flex:1}.saved form{display:inline}
  .chips{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.chips li{display:flex;gap:10px;align-items:center}.chips button{min-height:36px;padding:4px 12px;font-size:14.5px;font-weight:500}
  .sender:has([value=same]:checked,[value=script]:checked) .box,.sender:has([value=gmail]:checked) .smtp,.sender:has([value=smtp]:checked) .gmail{display:none}

  /* The summary report on a person's page */
  .summary-top{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;justify-content:space-between;margin-bottom:10px}.summary-top h2{margin:0}#summary .tabs{gap:20px;font-size:15px}
  .facts.three{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 24px;margin:16px 0 0;padding:14px 16px;background:var(--wash);border-radius:10px}.facts.three form{margin-top:8px}@media(max-width:760px){.facts.three{grid-template-columns:minmax(0,1fr)}}
  /* Their page: Summary or Detailed on the left, the call and its result on the right */
  .two-sides{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);grid-template-rows:auto 1fr;gap:18px;align-items:start}.two-sides>*{min-width:0}.main-side{grid-column:1;grid-row:1/3}.todo,.more-side{grid-column:2}.todo{display:grid;grid-template-columns:minmax(0,1fr);gap:18px}.todo .next{margin:0}.todo .main-job{display:block}.todo .main-job .actions{display:grid;grid-template-columns:1fr 1fr;margin-top:12px}.todo .main-job .actions>:first-child{grid-column:1/-1}
  .switch-view{display:flex;justify-self:start;gap:4px;padding:4px;background:#e7e4f3;border-radius:12px}.switch-view a{min-width:120px;padding:8px 20px;border-radius:9px;color:#45405f;text-align:center;text-decoration:none}.switch-view a:hover{color:var(--brand)}.switch-view a[aria-current]{background:#fff;color:var(--brand);font-weight:650;box-shadow:0 1px 4px rgba(23,0,138,.16)}
  /* The toggle has its own line, so both sides start at the same height under it */
  @media(min-width:1181px){.switched{grid-template-rows:auto auto 1fr}.switched .switch-view{grid-column:1/-1;grid-row:1}.switched .main-side{grid-row:2/4}.switched .todo{grid-row:2}.switched .more-side{grid-row:3}}
  @media(max-width:1180px){.two-sides{grid-template-columns:minmax(0,1fr);grid-template-rows:none}.main-side,.todo,.more-side{grid-column:1;grid-row:auto}}@media(max-width:760px){.switch-view{justify-self:stretch}.switch-view a{flex:1;min-width:0}}
  .sent{display:flex;align-items:center;gap:8px;margin:0 0 16px;color:#11602f;font-weight:600}

  /* Results */
  .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.stats div{padding:16px 20px}.stats b{display:block;font-size:34px;line-height:1.15;font-weight:650;font-variant-numeric:tabular-nums}.period{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.period a{padding:6px 14px;border:1px solid var(--edge);border-radius:10px;background:#fff;text-decoration:none;font-size:15px}.period a:hover{background:var(--wash)}.period a[aria-current]{border-color:var(--brand);background:#e7e4f8;font-weight:650}
  .results h2{margin:30px 0 12px}.results .pad h2,.results .pad h3{margin-top:0}.scroll{overflow-x:auto}.months{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.months th,.months td{padding:10px 20px;text-align:right;border-top:1px solid #ebe9f4;white-space:nowrap}.months th:first-child{text-align:left}.months thead th{border:0;font-size:14px;color:#45405f;font-weight:600;white-space:normal}.months tbody th{font-weight:500}.months tfoot th,.months tfoot td{font-weight:650;background:var(--wash)}
  .journey{display:grid;grid-template-columns:minmax(0,200px) minmax(0,1fr);gap:20px 40px;padding:24px 28px}.journey strong{display:block;font-size:44px;line-height:1.1;letter-spacing:-.02em;font-weight:650;font-variant-numeric:tabular-nums}.journey ol{list-style:none;margin:0;padding:0;display:grid;gap:12px}.journey li{display:grid;grid-template-columns:128px minmax(0,1fr) 56px;gap:2px 14px;align-items:center}.journey li b{font-size:20px;text-align:right;font-variant-numeric:tabular-nums}.journey li .small{grid-column:2/-1;min-height:1.5em;margin-top:-1px}
  .track{display:block;height:16px;background:var(--wash);border-radius:0 4px 4px 0}.track i{display:block;height:100%;min-width:3px;border-radius:0 4px 4px 0;background:var(--brand);transform-origin:left}.track i[style="width:0.0%"]{min-width:0}.journey .won .track i{background:#1d8a45}
  .graphs{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin-bottom:8px}.graph{margin:0;padding:16px 18px 12px;min-width:0}.graph figcaption{font-weight:650}.graph figcaption span{display:block;font-weight:400}.plot{display:flex;align-items:stretch;height:120px;margin-top:14px;border-bottom:1px solid #cfc9e4}.plot span{flex:1;display:flex;align-items:flex-end;justify-content:center;padding:0 1px;min-width:0}.plot i{display:block;width:100%;max-width:24px;border-radius:4px 4px 0 0;background:var(--brand);transform-origin:bottom}.plot span:hover{background:var(--wash)}.plot span:hover i{background:#4a35c4}.ends{display:flex;justify-content:space-between;gap:10px;margin-top:6px}.ends span:last-child{text-align:right}
  .tip{position:fixed;z-index:9;left:0;top:0;background:var(--ink);color:#fff;border-radius:9px;padding:6px 11px;font-size:13px;pointer-events:none;white-space:nowrap}.tip b{display:block;font-size:16px}
  .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:0 18px}.pair section{display:flex;flex-direction:column;min-width:0}.pair .panel{flex:1}.bars{list-style:none;margin:0;padding:0;display:grid;gap:14px}.bars li{display:grid;grid-template-columns:130px minmax(0,1fr) 34px;gap:12px;align-items:center}.bars b{font-variant-numeric:tabular-nums}.speed{display:flex;align-items:center;gap:20px}
  .dial{width:110px;height:110px;flex:none}.dial circle{fill:none;stroke-width:9}.dial .rail{stroke:#e9e6f4}.dial .arc{stroke:var(--brand);stroke-linecap:round}.dial text{font:650 22px ${FONT};fill:var(--ink);text-anchor:middle}

  /* Sign in */
  body.login{grid-template-columns:minmax(0,5fr) minmax(0,6fr);background:#fff}.intro{background:var(--brand);color:#fff;padding:48px 56px;display:flex;flex-direction:column}.intro .logo svg{display:block;width:124px;height:70px}
  .intro .pitch{margin-top:auto;max-width:400px;font-size:17px;color:#dcd7ff;text-wrap:balance}.intro .big{font-size:36px;line-height:1.15;font-weight:650;letter-spacing:-.02em;color:#fff;margin:0 0 12px;text-wrap:balance}
  .seal{flex:0 1 300px;min-height:0;width:min(300px,100%);margin:auto;fill:none;stroke:rgba(255,255,255,.2);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.seal .score{stroke:var(--sun);stroke-width:9}.seal path{stroke:#fff;stroke-width:11}
  .entry{display:flex;flex-direction:column;min-height:100vh;padding:48px 32px 32px}.entry main{margin:auto;padding:0;max-width:380px}.entry h1{font-size:32px;margin-bottom:8px}.entry .alert,.entry .saved{margin:18px 0 0}
  .google{display:flex;align-items:center;justify-content:center;gap:12px;min-height:50px;margin:28px 0 0;padding:10px 16px;border:1px solid #747775;border-radius:10px;background:#fff;color:#1f1f1f;font-weight:600;text-decoration:none}.google:hover{background:var(--wash);border-color:var(--brand)}.google[aria-busy]{opacity:.6}
  .entry .new{margin:24px 0 0;padding-top:20px;border-top:1px solid var(--line)}.entry .hint{margin-top:14px}.entry footer{display:flex;flex-wrap:wrap;gap:4px 24px;justify-content:center;font-size:14px;padding-top:32px}.entry footer a{padding:6px 0}

  @media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}
    @keyframes wide{from{transform:scaleX(0)}}@keyframes tall{from{transform:scaleY(0)}}@keyframes fill{from{stroke-dasharray:0 var(--full)}}@keyframes slide{from{transform:translateX(100%)}}
    .track i{animation:wide .9s cubic-bezier(.2,.8,.2,1) calc(.15s + var(--i)*.1s) both}.plot i{animation:tall .7s cubic-bezier(.2,.8,.2,1) calc(var(--i)*.5s) both}.dial .arc{animation:fill 1.1s cubic-bezier(.3,.7,.2,1) .2s both}.btn,button{transition:background-color .15s,border-color .15s}
    @media(max-width:1060px){.drawer:popover-open{animation:slide .22s ease-out}}}

  /* Computer: the menu stands at the side and can be folded to icons */
  @media(min-width:1061px){.open:not(.link){display:none}.drawer{display:contents;color:inherit}.side .end{margin-top:auto}[data-menu=full] .side{overflow-y:auto}
    [data-menu=small] body:not(.login){grid-template-columns:72px minmax(0,1fr)}[data-menu=small] .side{padding:20px 12px 14px;z-index:6}[data-menu=small] .top{flex-direction:column;align-items:center;gap:12px;padding-bottom:14px}[data-menu=small] .brand{padding:0}[data-menu=small] .brand svg{width:46px;height:26px}[data-menu=small] .fold .ico{transform:scaleX(-1)}
    [data-menu=small] .side .part{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}[data-menu=small] nav[aria-label=Admin]>div+div{margin-top:12px;padding-top:12px}
    [data-menu=small] nav a,[data-menu=small] .end a,[data-menu=small] .end button{position:relative;justify-content:center;gap:0;padding:12px 0}[data-menu=small] .side .n{position:absolute;top:2px;right:2px;margin:0;font-size:11px;line-height:16px;padding:0 5px}
    [data-menu=small] .side .label{position:absolute;left:calc(100% + 10px);top:50%;transform:translateY(-50%);background:var(--ink);color:#fff;font-size:13.5px;font-weight:500;white-space:nowrap;padding:6px 10px;border-radius:8px;opacity:0;pointer-events:none}[data-menu=small] .end .label{min-width:max-content}[data-menu=small] .side :hover>.label,[data-menu=small] .side :focus-visible>.label{opacity:1}}

  /* Tablet and phone: a bar on top, and the menu opens from the right */
  @media(max-width:1060px){body:not(.login){display:block}main{padding:24px 24px 56px;max-width:none}.side{z-index:5;height:60px;padding:0 24px;flex-direction:row;align-items:center}.top{flex:1;align-items:center;padding:0}.brand{padding:0}.brand svg{width:70px;height:40px}.side .fold{display:none}
    .open:not(.link){gap:8px;min-height:40px;padding:6px 14px;border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.1);font-size:15px}.open:hover:not(.link){background:rgba(255,255,255,.2)}.open.here:not(.link){background:#fff;color:var(--brand)}.bar .n,.open .n{margin:0;font-size:12px;line-height:18px;padding:0 6px}
    .bar{position:fixed;z-index:6;display:flex}.bar a{position:relative;display:flex;align-items:center;text-decoration:none;border-radius:10px}.bar .ico{width:22px;height:22px}
    .drawer{display:none}.drawer:popover-open{display:flex;flex-direction:column;position:fixed;inset:0 0 0 auto;width:min(320px,88vw);height:auto;max-height:none;margin:0;border:0;border-radius:18px 0 0 18px;padding:14px 14px calc(14px + env(safe-area-inset-bottom));background:var(--brand);color:#fff;overflow-y:auto;overscroll-behavior:contain}.drawer::backdrop{background:rgba(20,12,60,.5)}body:has(.drawer:popover-open){overflow:hidden}
    .side nav .ico+.label{margin-left:31px}.side nav a>.ico{display:none}.drawer-top{display:flex;align-items:center;justify-content:space-between;padding:0 0 12px 12px;font-size:19px}.drawer-top button:not(.link){background:rgba(255,255,255,.12);border:0;padding:10px}.drawer nav a,.drawer .end a,.drawer .end button{min-height:46px}.drawer .end{margin-top:auto}[id]{scroll-margin-top:76px}
    .cols,.cols.even{grid-template-columns:minmax(0,1fr)}.site{grid-template-columns:46px minmax(0,1.1fr) minmax(0,1fr) 188px}.site .host{grid-column:2;grid-row:1;align-self:end}.site .who{grid-column:2;grid-row:2;align-self:start}.site .why{grid-column:3;grid-row:1/3}.site .ring{grid-row:1/3}.site .go{grid-column:4;grid-row:1/3}.lead{grid-template-columns:46px minmax(0,1fr) 150px}.lead .words{grid-column:2;grid-row:2}.lead .ring,.lead .go{grid-row:1/3}.lead .go{grid-column:3}}
  @media(min-width:761px) and (max-width:1060px){.bar{top:10px;left:120px;gap:4px}.bar a{gap:8px;height:40px;padding:0 13px;color:#dcd7ff;font-size:15px}.bar a:hover{background:rgba(255,255,255,.1)}.bar [aria-current]{background:#fff;color:var(--brand);font-weight:650}}
  @media(max-width:760px),(max-height:680px){.seal{display:none}}
  @media(max-width:760px){main{padding:16px 16px 32px}h1{font-size:23px}.wide{display:none}.side{height:56px;padding:0 16px}body:not(.login){padding-bottom:calc(64px + env(safe-area-inset-bottom))}input,select,textarea{font-size:16px;min-height:44px}
    .bar{left:0;right:0;bottom:0;background:#fff;border-top:1px solid #dcd9ea;padding:5px 8px calc(5px + env(safe-area-inset-bottom))}.bar a{flex:1;flex-direction:column;gap:1px;font-size:13px;line-height:1.3;padding:5px 2px;color:var(--soft)}.bar [aria-current]{color:var(--brand);font-weight:650}.bar .n{position:absolute;top:0;left:calc(50% + 8px)}
    .head{gap:10px 8px;margin-bottom:12px;position:relative}.head .btn{padding:8px 12px}.tools{display:contents}.find{order:5;flex-basis:100%}.find input{width:100%}.tools .menu{position:static}.lede{margin:-4px 0 14px}.pad{padding:16px}
    .next{padding:12px 14px;gap:10px;margin-bottom:8px;flex-wrap:nowrap}.next:has(.actions>:nth-child(2)),.next:has(.actions>[href^=mailto]){flex-wrap:wrap}.next:has(.actions>:nth-child(2))>div:first-child,.next:has(.actions>[href^=mailto])>div:first-child{flex-basis:100%}.next>div:first-child{flex:1 1 0}.next b.big{font-size:16.5px}.next .small{font-size:14px;line-height:1.4}.next.main-job{display:block}.next.main-job .actions{display:grid;grid-template-columns:1fr 1fr;margin-top:10px}.next.main-job .actions>:first-child{grid-column:1/-1}.next.main-job .actions>form button{width:100%}
    .tabs{gap:18px;font-size:15px;margin:0 -16px 12px;padding:0 16px}.row{padding:12px 14px;gap:0 12px}.site{grid-template-columns:40px minmax(0,1fr) auto}.site .go button.bin{display:none}.ring:not(.big){width:40px;height:40px}.ring.big{width:54px;height:54px}.site .who,.site .host{line-height:1.4}.site .who{grid-row:1}.site .host{grid-row:2}.site .host .name{font-weight:400;color:var(--soft);font-size:14px}.site.none .host{grid-row:1}.site.none .who{grid-row:2}.site.none .host .name{font-weight:650;color:var(--ink);font-size:16px}.site .who .small,.site .host .small{display:none}.site.none .who .small{display:block}.site .why{grid-column:2;grid-row:3}.site .why>*{display:none}.site .why .late{display:inline;font-size:14px}.site .go{grid-column:3;grid-row:1/4}.site .after{grid-column:1/-1;margin-top:12px}.after button{font-size:15px;padding:8px 12px}
    .audited{grid-template-columns:minmax(0,1fr) auto}.audited>div:not(.go){grid-column:1}.audited .go{grid-column:2;grid-row:1/span 3}
    .lead{grid-template-columns:46px minmax(0,1fr) auto}.lead .words{grid-column:1/-1;grid-row:2;margin-top:8px}.lead .ring,.lead .go{grid-row:1}.words p{-webkit-line-clamp:3}.lead .after{margin-top:12px}.plain{grid-template-columns:minmax(0,1fr)}.plain .go{margin-top:8px}
    .person-head{gap:12px;flex-basis:100%}.person-head h1{font-size:21px}.person-head p{font-size:14px}.links{font-size:14.5px}.links .menu{position:static}.links .menu>div{left:0;right:auto}.told{grid-template-columns:repeat(2,minmax(0,1fr))}.told button{padding-inline:6px}.person{padding:16px}
    .stats{grid-template-columns:1fr 1fr}.stats div{padding:12px 16px}.stats b{font-size:28px}.months th,.months td{padding:10px 4px;font-size:14px}.months thead th{font-size:13px}.months th:first-child{padding-left:14px}.months td:last-child,.months thead th:last-child{padding-right:14px}.journey{grid-template-columns:minmax(0,1fr);padding:18px 16px}.journey li{grid-template-columns:118px minmax(0,1fr) 44px}.speed{align-items:flex-start}
    body.login{display:flex;flex-direction:column;padding:0}.intro{padding:22px 24px 26px}.intro .logo svg{width:92px;height:52px}.intro .pitch{margin-top:22px;font-size:15px}.intro .big{font-size:23px;margin-bottom:4px}.entry{flex:1;min-height:0;padding:36px 24px 20px}.entry main{margin:0 auto;width:100%}.entry h1{font-size:28px}.entry footer{margin-top:auto}}
  /* Phone, during a call: the result buttons stay in reach at the bottom of the screen */
  @media(max-width:760px) and (min-height:560px){.pin{position:fixed;z-index:6;left:0;right:0;bottom:0;max-height:78vh;overflow-y:auto;border-width:1px 0 0;border-radius:16px 16px 0 0;box-shadow:0 -6px 22px rgba(23,0,138,.14);padding:11px 14px calc(8px + env(safe-area-inset-bottom))}.pin h2{font-size:16px;margin-bottom:8px}.pin .told{display:flex;flex-wrap:wrap;gap:8px}.pin .told small{display:none}.pin .told button{font-size:15px;padding:7px 11px}.pin .pluses{margin-top:4px}body:has(.pin){padding-bottom:calc(212px + env(safe-area-inset-bottom))!important}body:has(.pin) .bar{display:none}}`;

// Thin line icons.
const ICONS = {
  menu: '<path d="M4 6.500h16M4 12h16M4 17.500h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  fold: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><path d="M9 4v16M16 9.500L13.500 12l2.500 2.500"/>',
  websites: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.800 5.700 3.800 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.700-3.800-9S9.500 5.600 12 3"/>',
  audited: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.800 5.700 3.800 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.700-3.800-9S9.500 5.600 12 3"/>',
  requests: '<path d="M12 3l7.500 3v5.500c0 4.500-3 7.800-7.500 9.500-4.500-1.700-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>',
  cold: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
  megaphone: '<path d="M4 10v4h3l9 5V5L7 10zM19.500 9.500a4 4 0 0 1 0 5M7 14l1.500 6h2.500L9.700 15.500"/>',
  plans: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  outcomes: '<path d="M4 20h16M6.500 16v-4M12 16V5M17.500 16V9"/>',
  results: '<path d="M4 20h16M6.500 16v-4M12 16V5M17.500 16V9"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  team: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c.5-3.600 3-5.500 6.500-5.500 1.200 0 2.300.2 3.200.7M15 18.500l2 2 4-4.500"/>',
  phone: '<path d="M5 4h3l2 5-2.500 1.500a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',
  chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/><path d="M9 10h6M9 13h4"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  bin: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10 11v5M14 11v5"/>',
  signout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
let logo;
export const logoWhite = () => (logo ??= fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo-white.svg'), 'utf8').replace(/<\?xml[^>]*>/, '').replace('<svg ', '<svg role="img" aria-label="IKF" '));
