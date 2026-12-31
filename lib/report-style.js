// The look of the client report: an A4 page, two fonts and a few colours. Sizes are CSS pixels.
import fs from 'node:fs';
import path from 'node:path';

// The PDF is made offline, so the fonts travel inside it. next.config.mjs ships the files on Vercel.
const font = (file, part, weight) => fs.readFileSync(path.join(process.cwd(), 'assets', 'fonts', `${file}-${part}-${weight}-normal.woff2`)).toString('base64');
const RANGES = [['latin-ext', 'U+0100-02BA,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0'], ['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2212']];
let faces;
// The last two numbers set the letters a little lower on the line, as in the approved design.
export const fontFaces = () => (faces ??= [['Inter', 'inter', 110, 11], ['Space Grotesk', 'space-grotesk', 109.5, 18]].flatMap(([name, file, ascent, descent]) => [400, 700].flatMap((weight) =>
  RANGES.map(([part, range]) => `@font-face{font-family:"${name}";font-weight:${weight};ascent-override:${ascent}%;descent-override:${descent}%;src:url(data:font/woff2;base64,${font(file, part, weight)}) format("woff2");unicode-range:${range}}`))).join(''));

const quoted = (text) => `"${text.replace(/[\\"]/g, '').replace(/[\r\n<]/g, ' ')}"`;
const FOOT = 'border-top:1px solid #dcdde2;padding-top:7px;vertical-align:top;font:12px/1.45 Inter,Arial,sans-serif;color:#4a5266';

export const reportCss = (footer) => `${fontFaces()}
  @page{size:A4;margin:41px 48px 54px;@bottom-left{content:${quoted(footer)};width:86%;text-align:left;${FOOT}}@bottom-right{content:"Page " counter(page) " of " counter(pages);width:14%;text-align:right;${FOOT}}}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font:14px/1.45 Inter,Arial,sans-serif;color:#14213d;overflow-wrap:break-word}b{font-weight:700}
  section{break-before:page}section:first-child{break-before:auto}
  h1,h2,h3,.stat b,.four b{font-family:"Space Grotesk",Arial,sans-serif;font-weight:700}h1,h2,h3{line-height:1.15;break-after:avoid}
  h1{font-size:46px;margin:15px 0 20px}h2{font-size:32px;margin-bottom:19px}h3{font-size:19px;margin-top:17px}
  h4{font-size:12px;font-weight:700;line-height:1.45;text-transform:uppercase;color:#4a5266}
  .card,.amber,.green{border-radius:10px;padding:12px 16px 16px;background:#f4f5f9;break-inside:avoid}.card p,.card small{color:#4a5266}.card>b{display:block}
  .amber{background:#fef3df}.green{background:#e8f3eb}.dark{background:#14213d;color:#fff;border-radius:10px;break-inside:avoid}
  .three,.four,.two{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.four{grid-template-columns:repeat(4,1fr);gap:10px}.two{grid-template-columns:1fr 1fr;gap:10px;margin-top:20px}

  .kicker{font-size:13px;font-weight:700;letter-spacing:.082em;text-transform:uppercase;color:#4a5266;padding-top:1px}.lead{font-size:19px;color:#4a5266}
  .dark.line{padding:21.3px 24px 24px;margin:20.5px 0 18px}.dark h4{font-size:13px;color:#fff}.dark.line p{font-size:20px;margin-top:7px}
  .card.stat{background:#fbeaea;padding-top:11px}.stat b{font-size:40px;line-height:1;color:#b3261e}.stat p{color:#14213d;margin-top:7px}
  .card.calm{background:#e8f3eb}.calm b{color:#1e6b3a!important}
  .bar{height:16px;border-radius:8px;background:#d9dde6;overflow:hidden;margin:13.3px 0 8.7px}.bar i{display:block;height:100%;border-radius:8px;background:#b3261e}.bar.good i{background:#1e6b3a}
  .areas{color:#4a5266}.own{font-size:13px;color:#4a5266;margin:10px 0 19px}.item{font-size:16px;margin-top:10px}

  .intro{font-size:17px;margin-bottom:20px}.terms b{font-size:15px;margin-bottom:6px}.fine{break-inside:avoid;margin-top:16px}.terms+h3+.fine{margin-top:17.6px}
  .fine div{display:flex;justify-content:space-between}.fine b{font-size:15px}.fine span{font:400 19px/1.45 "Space Grotesk",Arial,sans-serif;color:#b3261e}
  .fine i{display:block;height:10px;border-radius:5px;background:#b3261e;margin:5px 0 3.5px}.fine p{font-size:13px;color:#4a5266}
  .limits{margin-top:20px}.point{font-size:15px;margin-top:7px}h3+.point{margin-top:8px}

  .saw,.weeks{font-size:16px;color:#4a5266;margin-bottom:20.5px}.four b{font-size:30px;line-height:1;color:#b3261e;margin:6px 0 8px}.four p{font-size:13px;color:#14213d}
  .problem{border:1px solid #dcdde2;border-radius:10px;padding:12px 16px 15px;margin-top:18.3px;break-inside:avoid}h3+.problem{margin-top:21px}
  .problem h3{color:#b3261e;margin:0 0 6px}.like{color:#4a5266;margin:5px 0}.change{color:#1e6b3a;margin-top:5px}

  .policy{font-size:16px;margin-bottom:17.7px;break-after:avoid}.row{display:grid;grid-template-columns:200px 1fr 232px;column-gap:16px;line-height:1.4;padding:7px 0 10.8px;border-bottom:1px solid #d9dde6;break-inside:avoid}
  .row h4{line-height:1.4}.row small{display:block;font-size:11.5px;color:#4a5266}.row span{color:#4a5266}.row .do{color:#1e6b3a}.row.heads{border:0;padding:0}.keep{break-inside:avoid}.group{margin-bottom:21.2px}.keep~.keep .group,.keep~.last .group{margin-top:18px}
  .test{font-size:15px;margin-top:19px;padding-top:11px}.last{break-inside:avoid}.tight .row{padding:5px 0 7px}.tight .row.heads{padding:0}.tight .group{margin-bottom:9px}.tight .keep~.keep .group,.tight .keep~.last .group{margin-top:14px}

  .confirm{color:#855400;margin:20.4px 0 21.3px}.asks p+p{margin-top:8px}.door{font-size:15px;margin-top:19px}.two b{margin-bottom:6px}.two p{font-size:13px}
  .green{margin-top:18px;padding-top:13px}.green h3{color:#1e6b3a;margin:0 0 9px}.right{font-size:13px;color:#4a5266;margin-top:16px}

  .step{padding-top:10.4px;margin-top:18.1px}.step div{display:flex;justify-content:space-between;font-size:15px}.step span{color:#4a5266}.card.step p{color:#14213d;margin:4px 0 6px}.step small{display:block;font-size:13px}
  .next{padding:15.6px 20px 20px;margin-top:18.4px}.next b{display:block;font-size:16px;margin-bottom:8px}.legal{font-size:13px;color:#4a5266;margin-top:8px;break-inside:avoid}.next+.legal{margin-top:16px}

  .note{font-size:13px;color:#4a5266;margin:8px 0 14px}.muted{color:#4a5266}.gone{margin-top:18px}.speed.gone{margin:0;background:#f4f5f9}.speeds+.note{margin:10px 0 18px}.point+.point{margin-top:7px}
  .tools{display:grid;grid-template-columns:1fr 1fr;gap:12px 28px;margin-top:12px}.tools>div{border-top:1px solid #d9dde6;padding-top:7px;break-inside:avoid}.tools p{font-size:15px}
  .stack>div{display:grid;grid-template-columns:236px 1fr 112px;gap:14px;align-items:center;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4}.stack b{font-size:15px}.stack small{display:block;font-size:12px;color:#4a5266}.stack p{font-size:15px;font-weight:700}
  .duties{margin-top:8px;border-top:1px solid #d9dde6}.duties>div{display:grid;grid-template-columns:190px 1fr;column-gap:16px;padding:8px 0 9px;border-bottom:1px solid #d9dde6;break-inside:avoid}.duties b{font-size:14px;line-height:1.35;display:block}.duties small{font-size:11.5px;color:#4a5266}.duties p{font-size:13.5px;line-height:1.45;color:#4a5266}
  .all{background:#f3f5fa;border-radius:10px;padding:13px 18px 14px;margin-top:18px}.all h3{margin:0 0 7px;font-size:18px}.all>div{display:grid;grid-template-columns:repeat(4,auto);gap:4px 18px;justify-content:space-between}.all p{font-size:14.5px}.all p b{display:block;font-size:20px;color:#a3170f}.all small{display:block;margin-top:7px;font-size:12.5px;color:#4a5266}
  .sees{display:inline-block;font-size:11px;line-height:1.3;font-weight:700;color:#855400;background:#fef3df;border-radius:6px;padding:3px 8px}.brief{grid-template-columns:repeat(3,1fr);gap:9px 18px}.brief h4{font-size:11.5px}.brief p{font-size:15px;font-weight:700}.own+.when{margin-top:12px}
  .card.count{display:flex;align-items:center;gap:16px;padding:10px 16px}.card.count b{font:700 30px/1.1 "Space Grotesk",Arial,sans-serif;white-space:nowrap}
  .checks{margin-top:12px}.check{display:grid;grid-template-columns:190px 1fr 116px;gap:14px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4}.check p{color:#4a5266}.snug .check{padding:5px 0;font-size:13px}.check em{font-style:normal;color:#1e6b3a}
  .mark{font-size:12px;font-weight:700;text-align:right}.good{color:#1e6b3a}.fair{color:#855400}.bad{color:#b3261e}.unknown{color:#4a5266}
  .two.speeds{margin-top:0}.speed b{font:700 44px/1 "Space Grotesk",Arial,sans-serif;margin:8px 0 6px}.card.speed p{font-size:14px;color:#14213d}.card.good{background:#e8f3eb}.card.fair{background:#fef3df}.card.bad{background:#fbeaea}.card.good h4,.card.fair h4,.card.bad h4{color:#4a5266}
  .times>div{display:grid;grid-template-columns:1fr 130px 130px;gap:12px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid}.times .heads{border:0;padding:0 0 6px}.times span{font-weight:700}
  .causes{display:grid;gap:0;margin-top:12px}.causes>div{display:grid;grid-template-columns:1fr 1fr 118px;gap:14px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4}.causes p{color:#1e6b3a}.causes small{font-size:12px;color:#4a5266;text-align:right}
  .real b{font:700 24px/1.1 "Space Grotesk",Arial,sans-serif;margin-top:8px}.card.real{padding-top:10px}

  h1.loud{font-size:42px;margin:12px 0 14px}h2.loud{font-size:36px;margin-bottom:12px}.loud{color:#a3170f}.part h3{margin-top:0}.part+.part{margin-top:15px}
  .alarm{display:grid;grid-template-columns:auto 1fr;gap:26px;align-items:center;background:#8e130c;color:#fff;border-radius:12px;padding:22px 28px;break-inside:avoid}.alarm>b{font:700 108px/.9 "Space Grotesk",Arial,sans-serif}.alarm h3{font-size:26px;margin-bottom:7px}.alarm p{font-size:17px}.alarm small{display:block;font-size:12.5px;margin-top:6px;opacity:.85}.alarm.call{display:block;padding:17px 24px 18px}.alarm.call h3{font-size:23px;margin-bottom:4px}.alarm.call p+p{margin-top:5px}
  .stats .card{padding-bottom:14px}.stats .stat b{font-size:44px}.part h3+.stats,.part h3+.when{margin-top:12px}.card.stat.amberish{background:#fef3df}.amberish b{color:#855400}.part .own{margin:9px 0 0}.part .intro{margin-bottom:0}
  .cross{position:relative;padding-left:26px;font-size:16px;margin-top:9px;break-inside:avoid}.cross::before{content:"×";position:absolute;left:0;top:0;font:700 24px/22px "Space Grotesk",Arial,sans-serif;color:#b3261e}.cross.open::before{content:"?";font-size:18px;color:#855400}
  .crosses{display:grid;grid-template-columns:1fr 1fr;gap:9px 24px;margin-top:11px}.crosses .cross{margin:0;font-size:15px}
  .worst{display:grid;gap:11px}.worst>div{background:#fbeaea;border-left:6px solid #a3170f;border-radius:0 10px 10px 0;padding:13px 18px 14px;break-inside:avoid}.worst h3{font-size:21px;color:#a3170f}.worst p{font-size:15.5px;margin-top:5px}
  .part .fine{margin-top:9px}.part .fine i{margin:3px 0 2px}.part .two{margin-top:12px}.part .amber b{display:inline}.when .card{border-top:5px solid #a3170f;border-radius:0 0 10px 10px}.when p{margin-top:5px}.when h4{color:#a3170f}


  .logos{display:flex;justify-content:space-between;align-items:center;gap:30px;height:64px;padding-bottom:14px;margin-bottom:18px;border-bottom:1px solid #dcdde2}.logos img{display:block;max-height:48px;max-width:240px;object-fit:contain}.logos b{font:700 20px/1.2 "Space Grotesk",Arial,sans-serif}.logos .ondark{background:#14213d;border-radius:8px;padding:6px 12px}.logos .ondark img{max-height:36px}.logos .ikf{height:46px}
  .agenda{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:12px}.agenda>div{border-top:4px solid #14213d;padding-top:8px}.agenda b{font:700 20px/1.2 "Space Grotesk",Arial,sans-serif}.agenda p{font-size:14px;margin-top:3px}
  .two.effects{margin:0 0 4px}.effects b{font-size:16px}.effects p{font-size:14px}.means{border-left:5px solid #14213d;background:#f4f5f9;padding:10px 16px 11px;margin-bottom:18px;font-size:15px;break-inside:avoid}
  figure{break-inside:avoid;margin-top:12px}.screen{position:relative;border:1px solid #c5c9d3;border-radius:8px;overflow:hidden}.screen img{display:block;width:100%}figcaption{font-size:13px;color:#4a5266;margin-top:6px}
  .screen i{position:absolute;border:5px solid #d1221a;border-radius:8px;box-shadow:0 0 0 3px #fff,0 0 0 2000px rgba(20,33,61,.3)}
  .screen b{position:absolute;width:max-content;max-width:min(560px,96%);background:#fff;color:#b3170f;font:700 21px/26px Inter,Arial,sans-serif;padding:8px 14px 9px;border-radius:8px;border:2px solid #d1221a;box-shadow:0 3px 14px rgba(20,33,61,.35)}
  .screen .ghost{left:3%;right:3%;bottom:14px;width:auto;max-width:none;text-align:center;border:3px dashed #d1221a;background:rgba(255,255,255,.94);padding:15px 18px}.screen.top img{object-fit:cover;object-position:top}
  .shot .screen{border-radius:10px 10px 0 0}.shot figcaption{display:block;margin:0;background:#fbeaea;border-left:6px solid #d1221a;border-radius:0 0 10px 10px;padding:10px 16px 11px;color:#14213d}.shot figcaption b{display:block;font:700 19px/1.25 "Space Grotesk",Arial,sans-serif;color:#a3170f}.shot figcaption span{display:block;font-size:14.5px;margin-top:3px}.shot figcaption small{display:block;font-size:11.5px;color:#4a5266;margin-top:4px}
  .trio{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:12px}.trio h4{margin-bottom:4px}.trio .change{margin:0}.trio .change h4{color:#1e6b3a}.trio .like{font-size:13px}
  .worst>div{padding:10px 18px 11px}.worst h3{font-size:19px}.worst p{font-size:14.5px;margin-top:3px}
  .locked{border:1px solid #dcdde2;border-radius:12px;overflow:hidden;break-inside:avoid}.blurred{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;padding:14px 18px 12px;filter:blur(5px);font-weight:700;color:#a3170f}.blurred p{white-space:nowrap;overflow:hidden}
  .dark.unlock{border-radius:0;padding:14px 20px 16px}.unlock h3{margin:0;font-size:22px}.unlock p{font-size:15px;margin-top:5px}
  .pictured h1{font-size:38px;margin:8px 0 10px}.pictured h1.loud{font-size:36px}.pictured .lead{font-size:17px}.pictured .logos{margin-bottom:12px}.pictured .alarm{padding:12px 24px}.pictured .alarm>b{font-size:72px}.pictured .stats .stat b{font-size:36px}.pictured .alarm h3{font-size:22px;margin-bottom:4px}.pictured .alarm p{font-size:15.5px}.pictured .three{margin-top:14px}.pictured .part .three{margin-top:0}
  .trio{break-inside:avoid}.part .shot{margin:0}
  .path{margin-top:22px}.path b{font-size:16px;margin:4px 0}.path p{font-size:14px}.close h3{margin-top:24px}.decide p{position:relative;padding-left:32px;font-size:16px;margin-top:12px}.decide i{position:absolute;left:0;top:2px;width:18px;height:18px;border:2px solid #14213d;border-radius:4px}.dark.call{padding:18px 24px 20px;margin:26px 0 18px}.dark.call h3{margin:0;font-size:24px}.dark.call p{font-size:16px;margin-top:7px}

  .flow.run{break-before:auto;padding-top:30px}.fit2 .tight,.fit2 .run{zoom:.93}.fit3 .tight,.fit3 .run{zoom:.86}.fit3 .tight .row{padding:3px 0 5px}`;
