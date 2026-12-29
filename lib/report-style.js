// The look of the client report: an A4 page, two fonts and a few colours. Sizes are CSS pixels.
import fs from 'node:fs';
import path from 'node:path';

// The PDF is made offline, so the fonts travel inside it. next.config.mjs ships the files on Vercel.
const font = (file, part, weight) => fs.readFileSync(path.join(process.cwd(), 'assets', 'fonts', `${file}-${part}-${weight}-normal.woff2`)).toString('base64');
const RANGES = [['latin-ext', 'U+0100-02BA,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0'], ['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2212']];
let faces;
// The last two numbers set the letters a little lower on the line, as in the approved design.
const fontFaces = () => (faces ??= [['Inter', 'inter', 110, 11], ['Space Grotesk', 'space-grotesk', 109.5, 18]].flatMap(([name, file, ascent, descent]) => [400, 700].flatMap((weight) =>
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

  .policy{font-size:16px;margin-bottom:17.7px}.row{display:grid;grid-template-columns:300px 300px 1fr;column-gap:12px;line-height:1.4;padding:7px 0 10.8px;border-bottom:1px solid #d9dde6;break-inside:avoid}
  .row h4{line-height:1.4}.row small{font-size:12px;padding-top:1px;color:#4a5266}.row.heads{border:0;padding:0}.keep{break-inside:avoid}.group{margin-bottom:21.2px}.keep~.keep .group,.keep~.last .group{margin-top:18px}
  .test{font-size:15px;margin-top:19px;padding-top:11px}.last{break-inside:avoid}.tight .row{padding:5px 0 7px}.tight .row.heads{padding:0}.tight .group{margin-bottom:9px}.tight .keep~.keep .group,.tight .keep~.last .group{margin-top:14px}

  .confirm{color:#855400;margin:20.4px 0 21.3px}.asks p+p{margin-top:8px}.door{font-size:15px;margin-top:19px}.two b{margin-bottom:6px}.two p{font-size:13px}
  .green{margin-top:18px;padding-top:13px}.green h3{color:#1e6b3a;margin:0 0 9px}.right{font-size:13px;color:#4a5266;margin-top:16px}

  .step{padding-top:10.4px;margin-top:18.1px}.step div{display:flex;justify-content:space-between;font-size:15px}.step span{color:#4a5266}.card.step p{color:#14213d;margin:4px 0 6px}.step small{display:block;font-size:13px}
  .next{padding:15.6px 20px 20px;margin-top:18.4px}.next b{display:block;font-size:16px;margin-bottom:8px}.legal{font-size:13px;color:#4a5266;margin-top:8px;break-inside:avoid}.next+.legal{margin-top:16px}

  .note{font-size:13px;color:#4a5266;margin:8px 0 14px}.muted{color:#4a5266}.gone{margin-top:18px}.speed.gone{margin:0;background:#f4f5f9}.speeds+.note{margin:10px 0 18px}.point+.point{margin-top:7px}
  .tools{display:grid;grid-template-columns:1fr 1fr;gap:12px 28px;margin-top:12px}.tools>div{border-top:1px solid #d9dde6;padding-top:7px;break-inside:avoid}.tools p{font-size:15px}
  .checks{margin-top:12px}.check{display:grid;grid-template-columns:190px 1fr 116px;gap:14px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4}.check p{color:#4a5266}.snug .check{padding:5px 0;font-size:13px}.check em{font-style:normal;color:#1e6b3a}
  .mark{font-size:12px;font-weight:700;text-align:right}.good{color:#1e6b3a}.fair{color:#855400}.bad{color:#b3261e}.unknown{color:#4a5266}
  .two.speeds{margin-top:0}.speed b{font:700 44px/1 "Space Grotesk",Arial,sans-serif;margin:8px 0 6px}.card.speed p{font-size:14px;color:#14213d}.card.good{background:#e8f3eb}.card.fair{background:#fef3df}.card.bad{background:#fbeaea}.card.good h4,.card.fair h4,.card.bad h4{color:#4a5266}
  .times>div{display:grid;grid-template-columns:1fr 130px 130px;gap:12px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid}.times .heads{border:0;padding:0 0 6px}.times span{font-weight:700}
  .causes{display:grid;gap:0;margin-top:12px}.causes>div{display:grid;grid-template-columns:1fr 1fr 118px;gap:14px;padding:8px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4}.causes p{color:#1e6b3a}.causes small{font-size:12px;color:#4a5266;text-align:right}
  .real b{font:700 24px/1.1 "Space Grotesk",Arial,sans-serif;margin-top:8px}.card.real{padding-top:10px}

  .stats{margin:18px 0 4px}.card.stat.amberish{background:#fef3df}.amberish b{color:#855400}.card.stat.none{background:#f4f5f9}.none b{color:#4a5266}
  .found{border:1px solid #dcdde2;border-radius:10px;padding:11px 16px 13px;margin-top:12px;break-inside:avoid}.found h3{margin:0 0 4px;font-size:17px;color:#b3261e}.found p+p{color:#4a5266;margin-top:3px}
  .scores{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;margin-top:12px}.scores div{break-inside:avoid}.scores span{display:flex;justify-content:space-between}.scores .bar{height:8px;margin:5px 0 0}.scores .bar.mid i{background:#c98a00}
  .stats.three,.counts{margin-top:14px}.counts .card{padding:12px 14px 13px}.counts b{font-size:32px;margin:0}.counts p{font-size:13px;line-height:1.35}.part .dark.line{margin:18px 0 0;padding:16px 22px 18px}.part .dark.line p{font-size:18px}.part .own{margin-bottom:0}
  .seen{margin-top:10px}.seen p{border-top:1px solid #d9dde6;padding-top:7px}.seen b{font:700 20px/1.2 "Space Grotesk",Arial,sans-serif;margin-right:3px}
  .names{margin-top:10px}.names>div{display:grid;grid-template-columns:250px 1fr;gap:16px;padding:6px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4;font-size:13px}.names p,.names small{color:#4a5266}.names.brief{display:grid;grid-template-columns:1fr 1fr;column-gap:28px}.names.brief>div{display:block}.names.slow>div{grid-template-columns:1fr 190px}.names small{font-size:12px;text-align:right}
  .dates{margin-top:10px}.dates>div{display:grid;grid-template-columns:224px 1fr 144px;gap:14px;padding:7px 0;border-top:1px solid #d9dde6;break-inside:avoid;line-height:1.4;font-size:13px}.dates p,.dates span{color:#4a5266}.dates span{text-align:right}.part .confirm{margin:17px 0 10px}.part .asks{padding-bottom:12px}.part .asks p+p{margin-top:4px}
  .plan{margin-top:14px}.plan p{color:#4a5266;margin-top:4px}.plan b{font-size:16px}

  .fit .run{break-before:auto;padding-top:30px}.fit2 .tight,.fit2 .run{zoom:.93}.fit3 .tight,.fit3 .run{zoom:.86}.fit3 .tight .row{padding:3px 0 5px}`;
