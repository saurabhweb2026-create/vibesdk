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
function painted(s){var c=parse(s.backgroundColor);return (s.backgroundImage&&s.backgroundImage!=='none')||(c&&c[3]>0);}
function layered(n,box){var p=['::before','::after'];for(var i=0;i<2;i++){var ps=getComputedStyle(n,p[i]);if(ps.content&&ps.content!=='none'&&painted(ps))return true;}
for(var k=n.firstElementChild;k;k=k.nextElementSibling){if(k.contains(box.el))continue;var ks=getComputedStyle(k);var media=/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg)$/.test(k.tagName);if(!media&&!(ks.position==='absolute'||ks.position==='fixed'||ks.position==='sticky'))continue;if(!media&&!painted(ks)&&!k.querySelector('img,video,canvas,picture'))continue;var r=k.getBoundingClientRect();if(r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom)return true;}return false;}
function behind(el){var b=el.getBoundingClientRect();var box={el:el,left:b.left,right:b.right,top:b.top,bottom:b.bottom};var layers=[];for(var n=el;n&&n.nodeType===1;n=n.parentElement){var s=getComputedStyle(n);if(n===el&&clipped(s))continue;if(s.backgroundImage&&s.backgroundImage!=='none')return null;if(n!==el&&layered(n,box))return null;var c=parse(s.backgroundColor);if(c&&c[3]>0){layers.push(c);if(c[3]>=1)break;}}
var base=[255,255,255,1];for(var i=layers.length-1;i>=0;i--)base=mix(layers[i],base);return base;}
function clipped(s){return (s.webkitBackgroundClip||s.backgroundClip)==='text';}
function stops(s){var m=s.backgroundImage.match(/rgba?\\([^)]+\\)/g)||[];return m.map(parse).filter(function(c){return c&&c[3]>.2;});}
function ownText(el){for(var c=el.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&c.nodeValue.trim())return true;return false;}
var obs=new MutationObserver(function(){soon();});
function watch(){obs.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme','data-mode','data-bs-theme','data-color-mode'],childList:true,subtree:true});}
function check(){obs.disconnect();try{run();}finally{watch();}}
function run(){var all=document.body?document.body.getElementsByTagName('*'):[];var n=0;
for(var i=0;i<all.length&&n<LIMIT;i++){var el=all[i];if(!ownText(el)||el.closest('#ab-wm-badge,svg,canvas,video,[data-ab-keep-colour]'))continue;n++;
if(el.dataset.abFixed){['color','background','-webkit-text-fill-color'].forEach(function(k){el.style.removeProperty(k);});delete el.dataset.abFixed;}
var s=getComputedStyle(el);if(s.visibility==='hidden'||s.display==='none')continue;
var bg=behind(el);if(!bg)continue;var worst;
if(clipped(s)){var st=stops(s);if(!st.length)continue;worst=Math.min.apply(null,st.map(function(c){return ratio(mix(c,bg),bg);}));}
else{var fg=parse(s.color);if(!fg||fg[3]<.2)continue;worst=ratio(mix(fg,bg),bg);}
if(worst>=MIN)continue;var pick=ratio(DARK,bg)>=ratio(LIGHT,bg)?DARK:LIGHT;var v='rgb('+pick.join(',')+')';
if(clipped(s)){el.style.setProperty('background','none','important');el.style.setProperty('-webkit-text-fill-color',v,'important');}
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
