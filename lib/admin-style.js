// How the admin looks: styles, icons and the logo.
import fs from 'node:fs';
import path from 'node:path';

export const CSS = `
  *{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
  :root{--ink:#1c1735;--soft:#5b5675;--line:#e6e3f2;--brand:#17008a;--violet:#8100ba;--sun:#fecb1a;--wash:#f3f1fc}
  body{margin:0;background:#f8f7fc;color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;display:grid;grid-template-columns:232px minmax(0,1fr);min-height:100vh}
  a{color:var(--brand);text-underline-offset:3px;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
  :focus-visible{outline:2px solid var(--violet);outline-offset:2px;border-radius:6px}
  .ico{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
  .side{background:var(--brand);color:#fff;position:sticky;top:0;height:100vh;padding:24px 14px 18px;display:flex;flex-direction:column}
  .side :focus-visible{outline-color:var(--sun)}
  .brand{display:block;padding:0 10px 26px}.brand svg{width:92px;height:52px;display:block}.brand span{display:block;color:#cdc6ff;font-size:13px;margin-top:10px}.brand,.side .out{text-decoration:none}
  nav{display:grid;gap:4px}nav a{display:flex;align-items:center;gap:12px;color:#dcd7ff;text-decoration:none;padding:10px 12px;border-radius:10px}
  nav a:hover{background:rgba(255,255,255,.08);color:#fff}nav a[aria-current]{background:#fff;color:var(--brand);font-weight:650}
  nav .n{margin-left:auto;font-size:13px;font-variant-numeric:tabular-nums;background:var(--sun);color:#2a1d00;border-radius:99px;padding:0 8px;font-weight:700}
  .group+.group,.alone{border-top:1px solid rgba(255,255,255,.16);margin-top:10px;padding-top:10px}.kids{display:grid;gap:4px}.kids a{padding-left:24px}.item{position:relative}nav .plus{position:absolute;right:6px;top:50%;transform:translateY(-50%);padding:6px}nav .plus .ico{width:18px;height:18px}nav .plus:hover{background:rgba(255,255,255,.16)}[aria-current]+.plus{color:var(--brand)}nav [aria-current]+.plus:hover{color:var(--brand);background:var(--wash)}
  .side .parent{display:flex;align-items:center;gap:12px;width:100%;background:none;border:0;color:#fff;font:inherit;font-weight:650;text-align:left;padding:10px 12px;border-radius:10px;margin-bottom:4px}.side .parent:hover,.side .fold:hover{background:rgba(255,255,255,.12)}.parent .n{display:none}
  .arrow{flex:none;margin:-4px 4px 0 auto;width:7px;height:7px;border:solid #cdc6ff;border-width:0 2px 2px 0;transform:rotate(45deg)}.parent .label{margin-right:auto}.side .parent .arrow{margin-left:0}.side .parent .n{margin:0}
  .top{display:flex;align-items:flex-start;justify-content:space-between}.side .fold{display:grid;place-items:center;width:38px;height:38px;padding:0;background:none;border:0;border-radius:10px;color:#dcd7ff}.side .fold[hidden]{display:none}
  .side .foot{margin-top:auto;border-top:1px solid rgba(255,255,255,.16);padding-top:8px}.side .out,.side .foot button{display:flex;gap:10px;align-items:center;width:100%;color:#dcd7ff;font-size:14px;font-weight:400;padding:9px 12px;background:none;border:0;border-radius:10px}.side .out:hover,.side .foot button:hover{color:#fff;background:rgba(255,255,255,.08)}.side .who{font-size:13px;color:#cdc6ff;padding:4px 12px;margin:0;overflow-wrap:anywhere}
  main{padding:34px 40px 64px;width:100%;max-width:1140px}h1{font-size:27px;line-height:1.2;letter-spacing:-.01em;margin:0 0 4px;overflow-wrap:anywhere}
  h2{font-size:17px;margin:36px 0 12px}h3{font-size:15px;margin:0}p{margin:4px 0}.muted{color:var(--soft)}.small{font-size:13.5px}
  .panel{background:#fff;border:1px solid var(--line);border-radius:14px}.pad{padding:18px 20px}
  .alert{background:#fdeceb;color:#8f1d13;border-radius:12px;padding:11px 16px;margin:0 0 18px}.saved{background:#e4f5ea;color:#11602f;border-radius:12px;padding:10px 16px;margin:0 0 18px}
  .hero{background:linear-gradient(115deg,#17008a 0%,#3d0097 55%,#8100ba 100%);color:#fff;border-radius:18px;padding:24px 26px;margin:20px 0 16px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 22px;align-items:center}
  .hero a.name{color:#fff;font-size:21px;line-height:1.25}.hero .muted{color:#dcd4ff}.hero .why{color:#fff;font-size:16px}.hero .late{color:var(--sun)}.hero .kicker{color:var(--sun);font-weight:650;font-size:14px}
  .hero :focus-visible{outline-color:var(--sun)}.hero .btn{background:var(--sun);border-color:var(--sun);color:#241a00}.hero .btn:hover{background:#ffd84d}.hero .btn.light{background:transparent;color:#fff;border-color:rgba(255,255,255,.45)}.hero .btn.light:hover{background:rgba(255,255,255,.12)}
  .hero .ring text{fill:#fff}.hero .ring .rail{stroke:rgba(255,255,255,.22)}
  .stats{margin:16px 0 20px}.stats ul{display:grid;grid-template-columns:repeat(4,1fr);margin:0;padding:6px 0;list-style:none}.stats li{padding:12px 20px;border-left:1px solid var(--line)}.stats li:first-child{border:0}
  .stats b{display:block;font-size:27px;font-weight:600;line-height:1.15;font-variant-numeric:tabular-nums}.stats li span{display:block}.stats details{padding:9px 20px}.stats summary{font-size:14px;color:var(--brand)}.stats .months{margin:8px 0}
  .list{list-style:none;margin:0;padding:0;overflow:hidden}.list>li{display:grid;gap:6px 18px;align-items:center;padding:14px 20px;border-top:1px solid var(--line)}.list>li:first-child{border:0}.list>li:hover{background:#fcfbff}
  .call{grid-template-columns:50px minmax(0,1fr) auto}.site{grid-template-columns:50px minmax(0,1.3fr) minmax(0,1.4fr) minmax(0,.8fr) 168px}.site>*{overflow-wrap:anywhere}.site .actions{justify-content:flex-end}
  .lead{grid-template-columns:minmax(0,1.1fr) minmax(0,1.9fr) minmax(0,1.2fr) 136px}.lead>*{overflow-wrap:anywhere}.lead .actions{justify-content:flex-end;flex-wrap:nowrap}.words p{margin:0 0 2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.filters{margin-top:18px}.filters select{width:100%;max-width:190px}.filters .grow{flex-basis:100%}
  .talk{list-style:none;margin:0;padding:0}.talk li{padding:16px 20px;border-top:1px solid var(--line);overflow-wrap:anywhere}.talk li:first-child{border:0}.talk .theirs{background:var(--wash)}.talk .theirs:last-child{border-radius:0 0 14px 14px}.talk .theirs:first-child{border-radius:14px 14px 0 0}.talk .theirs:only-child{border-radius:14px}.earlier+.talk li{border-top:1px solid var(--line);border-radius:0}.said{white-space:pre-line;margin-top:6px;max-width:68ch}.talk details{border:0;padding:8px 0 0}.talk summary,.earlier>summary{color:var(--brand)}.earlier{border:0;padding:13px 20px}.earlier .talk{margin:8px -20px -13px}
  .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px 20px;margin:0;overflow-wrap:anywhere}.facts dt{font-size:13.5px;color:var(--soft)}.facts dd{margin:0}.fold-in{margin-top:12px;padding:14px 20px}.fold-in form{padding-top:12px}
  .form{display:inline-block;font-size:13px;font-weight:600;border-radius:99px;padding:1px 10px;background:#eeedf2;color:#5d5878}.form.yes{background:#e1f4e8;color:#11602f}
  .name{font-weight:650;overflow-wrap:anywhere;text-decoration:none}.name:hover{text-decoration:underline}.late{color:#b42318;font-weight:650}
  .ring{width:50px;height:50px;display:block;flex:none}.ring.big{width:104px;height:104px}.ring circle{fill:none;stroke-width:2.6}.ring .rail{stroke:#e9e6f4}.ring text{font:600 13.5px system-ui,"Segoe UI",Arial,sans-serif;fill:var(--ink);text-anchor:middle;font-variant-numeric:tabular-nums}.ring .none{font-size:9.5px;font-weight:500}
  .btn,button{display:inline-flex;align-items:center;gap:8px;font:inherit;font-weight:600;border:1px solid var(--brand);background:var(--brand);color:#fff;border-radius:10px;padding:8px 15px;text-decoration:none;cursor:pointer;white-space:nowrap}
  .btn .ico{width:17px;height:17px}.btn:hover,button:hover{background:#2a0fae}.btn.light,button.light{background:#fff;color:var(--brand);border-color:#cdc7e8}.btn.light:hover,button.light:hover{background:var(--wash)}
  button.link{background:none;border:0;padding:4px 0;color:#8f1d13;font-weight:400;text-decoration:underline;font-size:13.5px}button.link:hover{background:none}
  .actions{display:flex;gap:8px;flex-wrap:wrap}.tag{display:inline-block;font-size:13px;font-weight:600;border-radius:99px;padding:1px 10px;background:#ece9fa;color:#37208f}
  .tag.called{background:#e1effc;color:#0c4a80}.tag.won,.tag.pass{background:#e1f4e8;color:#11602f}.tag.interested,.tag.review{background:#fff0bd;color:#5f4500}.tag.lost,.tag.ignore{background:#eeedf2;color:#5d5878}.tag.fail{background:#fdeae8;color:#a3190e}
  input,select,textarea{font:inherit;color:inherit;border:1px solid #b7b1d4;border-radius:10px;padding:9px 12px;background:#fff;max-width:100%}
  label{display:block;font-size:13.5px;color:#4a4566;margin-bottom:4px}form.row{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.grow{flex:1 1 220px}.grow input{width:100%}
  .chips{display:flex;gap:7px;flex-wrap:wrap;margin:14px 0 16px}.chips a{border:1px solid #d3cee9;border-radius:99px;padding:5px 14px;text-decoration:none;background:#fff;font-size:14px}.chips a:hover{background:var(--wash)}.chips a[aria-current]{background:var(--brand);color:#fff;border-color:var(--brand)}
  .cols{display:grid;grid-template-columns:minmax(0,1fr) 312px;gap:26px;align-items:start}.cols h2:first-child{margin-top:0}
  .head{display:flex;gap:20px;align-items:center}.next{background:#fff9e2;border:1px solid #f0d982;border-radius:14px;padding:14px 18px;margin:20px 0 30px;display:flex;gap:12px 18px;align-items:center;flex-wrap:wrap}.next div{margin-right:auto}
  .gap{padding:15px 20px;border-top:1px solid var(--line);overflow-wrap:anywhere}.gap:first-child{border:0}.gap h3{display:flex;gap:10px;align-items:baseline}.gap .tag{flex:none}.ask{background:var(--wash);border-radius:10px;padding:8px 12px;margin-top:8px}
  .stack>*+*{margin-top:14px}.stack>[type=hidden]+:not([type=hidden]){margin-top:0}.stack input,.stack select,.stack textarea{width:100%}.stack>button{width:100%;justify-content:center}.quick{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.quick button{font-size:13.5px;font-weight:500;padding:4px 10px;border-radius:99px}
  .note{border-top:1px solid var(--line);padding:11px 0;overflow-wrap:anywhere;white-space:pre-line}
  details{border-top:1px solid var(--line);padding:11px 0}summary{cursor:pointer}iframe{width:100%;height:560px;border:1px solid var(--line);border-radius:10px;margin-top:10px;background:#f4f2fb}
  .empty{padding:30px 20px;color:var(--soft);text-align:center}.hist{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line)}.hist:first-of-type{border:0}
  svg.trend{width:100%;height:76px;display:block;margin:2px 0 8px}
  
  .skip{position:absolute;left:-999px;top:8px;z-index:9;background:#fff;padding:10px 16px;border-radius:10px}.skip:focus{left:8px}
  .link.quiet{color:var(--brand)}button.danger{background:#b3261e;border-color:#b3261e}button.danger:hover{background:#8f1d13}button[aria-busy]{opacity:.6}
  dialog{border:0;border-radius:16px;padding:24px;width:min(430px,calc(100vw - 32px));color:inherit}dialog::backdrop{background:rgba(20,10,60,.5)}dialog h2{margin:0 0 6px}dialog .actions,.confirm .actions{justify-content:flex-end;margin-top:20px}
  body.login{grid-template-columns:minmax(0,5fr) minmax(0,6fr);background:#fff}
  .intro{background:var(--brand);color:#fff;padding:48px 56px;display:flex;flex-direction:column}.intro .logo svg{display:block;width:124px;height:70px}
  .intro .pitch{margin-top:auto;max-width:400px;font-size:17px;color:#dcd7ff;text-wrap:balance}.intro .big{font-size:36px;line-height:1.15;font-weight:650;letter-spacing:-.02em;color:#fff;margin:0 0 12px;text-wrap:balance}
  .seal{flex:0 1 300px;min-height:0;width:min(300px,100%);margin:auto;fill:none;stroke:rgba(255,255,255,.2);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.seal .score{stroke:var(--sun);stroke-width:9}.seal path{stroke:#fff;stroke-width:11}
  .entry{display:flex;flex-direction:column;min-height:100vh;padding:48px 32px 32px}.entry main{margin:auto;padding:0;max-width:380px}.entry h1{font-size:32px;letter-spacing:-.02em;margin-bottom:8px}.entry .muted{font-size:16px}.entry .alert,.entry .saved{margin:18px 0 0;overflow-wrap:anywhere}
  .google{display:flex;align-items:center;justify-content:center;gap:12px;min-height:50px;margin:28px 0 0;padding:10px 16px;border:1px solid #747775;border-radius:10px;background:#fff;color:#1f1f1f;font-size:16px;font-weight:600;text-decoration:none}.google:hover{background:var(--wash);border-color:var(--brand)}.google[aria-busy]{opacity:.6}
  .entry .new{margin:24px 0 0;padding-top:20px;border-top:1px solid var(--line)}.entry .hint{font-size:14px;margin-top:14px}
  .entry footer{display:flex;flex-wrap:wrap;gap:4px 24px;justify-content:center;font-size:14px;padding-top:32px}.entry footer a{padding:6px 0}
  .confirm{max-width:520px;margin-top:24px}
  .outcomes{display:flex;flex-wrap:wrap;gap:8px}.hero .after{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;border-top:1px solid rgba(255,255,255,.2);padding-top:14px;margin-top:8px}.hero .after span{font-size:14px;color:#dcd4ff}.hero .after button{background:rgba(255,255,255,.12);border-color:transparent;color:#fff;font-size:14px;font-weight:500;padding:6px 13px}.hero .after button:hover{background:rgba(255,255,255,.24)}
  .stack .outcomes button{flex:1 1 auto;justify-content:center;font-size:14px;padding:8px 10px}
  .person{padding:15px 20px;border-top:1px solid var(--line);overflow-wrap:anywhere}.person:first-child{border:0}.person details{border:0;padding:6px 0 0}.person .actions{margin:8px 0 2px;align-items:center}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.two input{width:100%}.two>div{min-width:0}
  details.edit>summary{color:var(--brand);font-size:13.5px;display:inline-block;padding:3px 0}details.edit form{padding:10px 0 4px}.btn.mini{font-size:14px;padding:5px 12px}
  .time{list-style:none;margin:0;padding:6px 20px}.time li{padding:11px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}.time li:first-child{border:0}.time .body{white-space:pre-line}.time li.log{color:#4a4566}.time details{border:0;padding:0}
  .jump{display:none!important}.msg{border:0;padding:0}.msg summary{font-weight:650}.msg .text{white-space:pre-line;background:var(--wash);border-radius:10px;padding:10px 14px;margin:10px 0}button.mini{font-size:14px;padding:5px 12px}
  .scroll{overflow-x:auto}.months{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.months th,.months td{padding:10px 20px;text-align:right;border-top:1px solid var(--line);white-space:nowrap}.months th:first-child{text-align:left}.months thead th{border:0;font-size:13.5px;color:#4a4566;font-weight:600;white-space:normal}.months tbody th{font-weight:500}.months tfoot th,.months tfoot td{font-weight:650;background:var(--wash)}
  .hint{font-size:13px;color:var(--soft);margin:5px 0 0}.bad{border:2px solid #b3261e}fieldset{border:0;padding:0;margin:0}legend{font-size:13.5px;color:#4a4566;margin-bottom:6px;padding:0}
  @media(min-width:761px){
    nav{flex:1;display:flex;flex-direction:column;min-height:max-content}nav .alone{margin-top:auto}.side .foot{margin-top:4px;border:0;padding:0}[data-menu=full] .side{overflow-y:auto}
    [data-menu=small] body:not(.login){grid-template-columns:72px minmax(0,1fr)}[data-menu=small] .side{padding:20px 12px 14px;z-index:6}
    [data-menu=small] .top{flex-direction:column;align-items:center;gap:12px;padding-bottom:14px}[data-menu=small] .brand{padding:0}[data-menu=small] .brand svg{width:46px;height:26px}[data-menu=small] .brand span,[data-menu=small] .side .who,[data-menu=small] .arrow,[data-menu=small] .plus,[data-menu=small] .parent{display:none}
    [data-menu=small] .fold .ico{transform:scaleX(-1)}[data-menu=small] nav a,[data-menu=small] .side .out,[data-menu=small] .side .foot button{position:relative;justify-content:center;gap:0;padding:12px 0;margin:0}
    [data-menu=small] nav .n{position:absolute;top:2px;right:2px;margin:0;font-size:11px;line-height:16px;padding:0 5px}
    [data-menu=small] .side .label{position:absolute;left:calc(100% + 10px);top:50%;transform:translateY(-50%);background:var(--ink);color:#fff;font-size:13.5px;font-weight:500;white-space:nowrap;padding:6px 10px;border-radius:8px;opacity:0;pointer-events:none}[data-menu=small] .side :hover>.label,[data-menu=small] .side :focus-visible>.label{opacity:1}
  }
  @media(max-width:1060px){.jump{display:inline-flex!important}.cols{grid-template-columns:minmax(0,1fr)}.site{grid-template-columns:50px minmax(0,1fr)}.site>*:nth-child(n+3){grid-column:2}.site>:empty{display:none}.site .actions{justify-content:flex-start}main{padding:28px 24px 56px}.lead{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}}
  @media(max-width:760px),(max-height:680px){.seal{display:none}}
  @media(max-width:760px){body.login{display:flex;flex-direction:column;padding:0}.intro{padding:22px 24px 26px}.intro .logo svg{width:92px;height:52px}.intro .pitch{margin-top:22px;font-size:15px}.intro .big{font-size:23px;margin-bottom:4px}.entry{flex:1;min-height:0;padding:36px 24px 20px}.entry main{margin:0 auto;width:100%}.entry h1{font-size:28px}.entry footer{margin-top:auto}}
  @media(max-width:760px){body:not(.login){display:block;padding-bottom:calc(66px + env(safe-area-inset-bottom))}.side{position:static;height:auto;padding:12px 16px;flex-direction:row;align-items:center}.brand{display:flex;align-items:center;gap:12px;padding:0}.brand svg{width:62px;height:35px}.brand span{margin:0}.side .foot{margin:0 0 0 auto;border:0;padding:0}.side .foot .out,.side .who{display:none}.side .foot button:not(.link){padding:10px 4px 10px 12px}
    .group,.kids,.alone,.item{display:contents}.side .parent,.side .fold,nav .plus{display:none}
    nav{position:fixed;z-index:5;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--line);grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:0;padding:5px 6px calc(5px + env(safe-area-inset-bottom))}nav a,nav a[aria-current]{position:relative;flex-direction:column;gap:2px;font-size:11px;line-height:1.25;text-align:center;padding:6px 2px;color:var(--soft);background:none}nav a[aria-current]{color:var(--brand)}nav a:hover{color:var(--brand)}nav .n{display:block;position:absolute;top:1px;left:calc(50% + 7px);font-size:12px;line-height:17px;padding:0 5px}
    main{padding:22px 16px 34px}.hero .after span{flex-basis:100%}h1{font-size:23px}.hero{grid-template-columns:auto minmax(0,1fr);padding:20px 18px;gap:12px 16px}.hero .actions{grid-column:1/-1}.hero .btn:first-child{flex:1;justify-content:center}.call{grid-template-columns:50px minmax(0,1fr)}.call>*:nth-child(3){grid-column:2}.lead{grid-template-columns:minmax(0,1fr)}.lead .actions{justify-content:flex-start}.filters>div{flex:1 1 140px}.filters select{max-width:none}.list>li,.gap{padding-left:16px;padding-right:16px}
    .stats ul{grid-template-columns:1fr 1fr;padding:0}.stats li{padding:10px 16px}.stats li:nth-child(odd){border-left:0}.stats li:nth-child(n+3){border-top:1px solid var(--line)}.stats details{padding:9px 16px}.months th,.months td{padding:10px 4px;font-size:13.5px}.months thead th{font-size:12.5px}.months th:first-child{padding-left:16px}.months td:last-child,.months thead th:last-child{padding-right:16px}
    
    .btn,button:not(.link){padding:10px 15px}.quick button:not(.link){padding:7px 12px}input,select,textarea{font-size:16px}.ring.big{width:80px;height:80px}}`;

// Thin line icons.
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  dpdp: '<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2.500"/>',
  outreach: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  fold: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><path d="M9 4v16M16 9.500L13.500 12l2.500 2.500"/>',
  today: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2"/><path d="M15 4a5 5 0 0 1 5 5M15 7.5A1.5 1.5 0 0 1 16.500 9"/>',
  websites: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.800 5.700 3.800 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.700-3.800-9S9.500 5.600 12 3"/>',
  requests: '<path d="M12 3l7.500 3v5.500c0 4.500-3 7.800-7.500 9.500-4.500-1.700-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>',
  cold: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
  team: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c.5-3.600 3-5.500 6.500-5.500 1.200 0 2.300.2 3.200.7M15 18.500l2 2 4-4.500"/>',
  phone: '<path d="M5 4h3l2 5-2.500 1.500a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',
  chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/><path d="M9 10h6M9 13h4"/>',
  signout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
let logo;
export const logoWhite = () => (logo ??= fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo-white.svg'), 'utf8').replace(/<\?xml[^>]*>/, '').replace('<svg ', '<svg role="img" aria-label="IKF" '));
