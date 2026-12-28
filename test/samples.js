// Made-up check and speed results of shop.example, for the tests of the reports and the summary email.
import { evaluate } from '../lib/checks.js';
import { techOf } from '../lib/tech.js';
import { readResult } from '../lib/speed.js';

const page=(url,extra={})=>({url,text:'Welcome',title:'Sample Shop: gifts and more',links:[],forms:[],frames:[],headers:{server:'Apache/2.4.41 (Ubuntu)','x-powered-by':'PHP/7.4.3'},languages:[],...extra});
export const home=page('https://shop.example/',{forms:[{personalFields:2,sensitive:[],checkboxes:1,preChecked:1,privacyMention:false}]});
export const requests=['https://shop.example/wp-content/plugins/woocommerce/a.js','https://shop.example/wp-content/plugins/elementor/a.js','https://www.google-analytics.com/g/collect?v=2','https://www.googletagmanager.com/gtm.js?id=x','https://connect.facebook.net/x.js','https://fonts.googleapis.com/css','https://embed.tawk.to/x','https://www.google.com/recaptcha/api.js'];
export const cookies=[{name:'_ga',value:'x',domain:'.shop.example',secure:false,httpOnly:false,sameSite:'Lax',expires:-1},{name:'PHPSESSID',value:'x',domain:'shop.example',secure:false}];
export const sample=evaluate({requestedUrl:'shop.example',home,pages:{},requests,cookies});
sample.tech=techOf({page:{assets:[],generator:'WordPress 6.2.1 | Elementor 3.18.0',description:'',viewport:'width=device-width',robots:'',marks:['cf7','yoast','woo'],globals:['jQuery'],versions:{jquery:'3.6.0'}},home,requests,cookies,facts:sample.facts,side:{robots:{found:true,text:'User-agent: *\nAllow: /'},sitemap:{found:false},mx:[{exchange:'aspmx.l.google.com',priority:1}]}});
const A=(score,numericValue,extra={})=>({score,numericValue,...extra});
// Google's answer, as far as we read it. s is the score from 0 to 1, k makes every time longer.
export const answer=(s,k,real)=>({lighthouseResult:{categories:{performance:{score:s}},audits:{'first-contentful-paint':A(.4,3200*k),'largest-contentful-paint':A(.1,7400*k),'speed-index':A(.5,6100*k),'total-blocking-time':A(.3,890*k),'cumulative-layout-shift':A(.95,.04),
'render-blocking-insight':A(0,0,{metricSavings:{FCP:1200,LCP:1500}}),'image-delivery-insight':A(.4,0,{metricSavings:{LCP:900},details:{overallSavingsBytes:2400000}}),'unused-javascript':A(0,0,{details:{overallSavingsBytes:412000,overallSavingsMs:600}}),'cache-insight':A(.5,0,{metricSavings:{LCP:0}}),'server-response-time':A(0,1400,{details:{overallSavingsMs:800}}),'third-parties-insight':A(0,0),'font-display-insight':A(.5,0)}},
...(real&&{loadingExperience:{metrics:{LARGEST_CONTENTFUL_PAINT_MS:{percentile:4100,category:'SLOW'},INTERACTION_TO_NEXT_PAINT:{percentile:240,category:'AVERAGE'},CUMULATIVE_LAYOUT_SHIFT_SCORE:{percentile:5,category:'FAST'}}}})});
export const speed={url:'https://shop.example/',tested:new Date().toISOString(),mobile:readResult(answer(.38,1,true)),desktop:readResult(answer(.71,.4))};
