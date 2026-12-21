/**
 * Safety net for sites Jack builds: text whose colour is too close to the colour behind it
 * (dark on dark, light on light) is switched to near-black or white, whichever reads better.
 * Runs after load, after theme switches and when content changes. Text on photos and gradients is left alone.
 */
const GUARD = `(function(){
if(window.__abReadable)return;window.__abReadable=1;
var MIN=3,LIMIT=4000,DARK=[17,17,17],LIGHT=[255,255,255];
function parse(c){var m=c&&c.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;var p=m[1].split(/[ ,\\/]+/).filter(Boolean).map(parseFloat);return [p[0],p[1],p[2],p.length>3?p[3]:1];}
function lum(c){var a=[c[0],c[1],c[2]].map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*a[0]+.7152*a[1]+.0722*a[2];}
function ratio(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function mix(top,under){var a=top[3];return [top[0]*a+under[0]*(1-a),top[1]*a+under[1]*(1-a),top[2]*a+under[2]*(1-a),1];}
function behind(el){var layers=[];for(var n=el;n&&n.nodeType===1;n=n.parentElement){var s=getComputedStyle(n);if(s.backgroundImage&&s.backgroundImage!=='none')return null;var c=parse(s.backgroundColor);if(c&&c[3]>0){layers.push(c);if(c[3]>=1)break;}}
var base=[255,255,255,1];for(var i=layers.length-1;i>=0;i--)base=mix(layers[i],base);return base;}
function ownText(el){for(var c=el.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&c.nodeValue.trim())return true;return false;}
var obs=new MutationObserver(function(){soon();});
function watch(){obs.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme'],childList:true,subtree:true});}
function check(){obs.disconnect();try{run();}finally{watch();}}
function run(){var all=document.body?document.body.getElementsByTagName('*'):[];var n=0;
for(var i=0;i<all.length&&n<LIMIT;i++){var el=all[i];if(!ownText(el)||el.closest('#ab-wm-badge,svg,canvas,video,[data-ab-keep-colour]'))continue;n++;
var s=getComputedStyle(el);if(s.visibility==='hidden'||s.display==='none'||(s.webkitBackgroundClip||s.backgroundClip)==='text')continue;
if(el.dataset.abFixed){el.style.removeProperty('color');delete el.dataset.abFixed;s=getComputedStyle(el);}
var fg=parse(s.color);if(!fg||fg[3]<.2)continue;var bg=behind(el);if(!bg)continue;var c=mix(fg,bg);
if(ratio(c,bg)>=MIN)continue;var pick=ratio(DARK,bg)>=ratio(LIGHT,bg)?DARK:LIGHT;var v='rgb('+pick.join(',')+')';
el.style.setProperty('color',v,'important');el.dataset.abFixed='1';}}
var t=0;function soon(){clearTimeout(t);t=setTimeout(check,250);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',soon);else soon();
window.addEventListener('load',soon);
watch();
if(window.matchMedia)matchMedia('(prefers-color-scheme: dark)').addEventListener('change',soon);
})();`;

export function withReadableText(response: Response): Response {
	const type = response.headers.get('Content-Type') ?? '';
	if (!type.includes('text/html') || !response.body) return response;
	return new HTMLRewriter()
		.on('body', {
			element(el) {
				el.onEndTag((end) => end.before(`<script>${GUARD}</script>`, { html: true }));
			},
		})
		.transform(response);
}
