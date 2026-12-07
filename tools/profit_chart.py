"""Profit charts (cumulative line + profit per day bars) for the Facebook monthly profitability pages.
Same look as the Google scorecard profit chart: 7/10/30 day switch, four stat tiles, every day labelled.
Profit per day = sales / 1.1 * 0.75 - ad spend  (GST 1/11, product cost a quarter of ex-GST sales), same as the month table.
Usage: card(uid, spd, rvd, end_date, sales_label, note) -> HTML card;  ASSETS -> style + script, add once per page."""
import json, datetime as dt, html

DAYS = 30


def card(uid, spd, rvd, end, sales_label, note=""):
    d0 = end - dt.timedelta(DAYS - 1)
    days = []
    for i in range(DAYS):
        k = (d0 + dt.timedelta(i)).isoformat()
        days.append([k, round(spd.get(k, 0), 2), round(rvd.get(k, 0), 2)])
    data = json.dumps(dict(d=days, rev=sales_label, note=note))
    return (f'<section class="pc" id="pc-{uid}" data-pc="{html.escape(data, quote=True)}" aria-label="Profit by day">'
            '<div class="pch"><h2>Profit after ads, GST and product cost</h2>'
            '<div class="pcseg" role="group" aria-label="Days shown"><button type="button" data-n="7">7 days</button><button type="button" data-n="10">10 days</button><button type="button" data-n="30">30 days</button></div></div>'
            '<div class="pcs"></div>'
            '<div class="pcc">Cumulative profit vs cumulative ad spend (red line), every day labelled</div><div class="pcx pcx1"></div>'
            '<div class="pcc">Profit per day vs ad spend (red line)</div><div class="pcx pcx2"></div>'
            '<div class="pcl"><span><i style="background:var(--pcg)"></i>Profit day</span><span><i style="background:var(--pcy)"></i>Thin day</span>'
            '<span><i style="background:var(--pcr)"></i>Loss day</span><span><i style="background:var(--pcb)"></i>Cumulative</span><span><i style="background:var(--pcr);height:3px;vertical-align:3px"></i>Ad spend</span></div>'
            '<p class="pcn"></p></section>')


ASSETS = r"""<style>
.pc{--pcg:#2FCB9A;--pcy:#F2A33A;--pcr:#E5566B;--pcb:#2F7BEF;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 12px}
:root[data-theme="dark"] .pc{--pcb:#5AA9FF}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .pc{--pcb:#5AA9FF}}
.pch{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.pch h2{font:700 16px "Bricolage Grotesque",Figtree,sans-serif;margin:0}
.pcseg{display:inline-flex;border:1px solid var(--line);border-radius:99px;overflow:hidden}
.pcseg button{font:600 13px Figtree,sans-serif;color:var(--ink);background:var(--card);border:0;padding:6px 13px;cursor:pointer}
.pcseg button[aria-pressed="true"]{background:var(--mari);color:#101828}
.pcseg button:focus-visible{outline:2px solid var(--mari);outline-offset:-2px}
.pcs{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px}
.pcs>div{background:var(--sub);border:1px solid var(--line);border-radius:10px;padding:8px 11px}
.pcs .pcl2{font-size:12px;color:var(--muted);font-weight:600}
.pcs .pcv{font:700 20px/1.25 "Bricolage Grotesque",Figtree,sans-serif;font-variant-numeric:tabular-nums}
.pcs .pcp{font-size:11.5px;color:var(--muted);font-weight:500}
.pcc{font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 2px}
.pcx{overflow-x:auto;overflow-y:hidden}
.pcx svg{display:block}
.pcx text{font-family:Figtree,sans-serif}
.pcl{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--muted);margin-top:6px}
.pcl i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.pcn{font-size:12px;color:var(--muted);font-weight:500;margin:8px 0 0}
</style>
<script>
(function(){
var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function f(v){return(v<0?'−':'')+'$'+Math.abs(Math.round(v)).toLocaleString('en-AU')}
function lab(s){var p=s.split('-');return(+p[2])+' '+M[+p[1]-1]}
function init(el){
 var D=JSON.parse(el.getAttribute('data-pc')),per=30,btn=el.querySelectorAll('.pcseg button'),x1=el.querySelector('.pcx1'),x2=el.querySelector('.pcx2');
 function end(){[x1,x2].forEach(function(x){x.scrollLeft=x.scrollWidth})}
 function draw(){
  var d=D.d.slice(-per).map(function(r){return{d:r[0],s:r[1],r:r[2],p:r[2]/1.1*.75-r[1]}}),cum=0,c=d.map(function(x){return cum+=x.p});
  var bw=44,W=Math.max(300,d.length*bw+60),pl=46,iw=W-pl-12,w=iw/d.length,H=224,pt=26,pb=40,ih=H-pt-pb;
  var csp=0,cs=d.map(function(x){return csp+=x.s});var mx=Math.max.apply(0,c.concat(cs,0)),mn=Math.min.apply(0,c.concat(0)),y1=function(v){return pt+ih-((v-mn)/((mx-mn)||1))*ih};
  var s1='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Cumulative profit by day">',i,v,yy;
  for(i=0;i<=3;i++){v=mn+(mx-mn)*i/3;yy=y1(v);s1+='<line x1="'+pl+'" x2="'+(W-8)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--line)" stroke-width=".6"/><text x="'+(pl-6)+'" y="'+(yy+4)+'" text-anchor="end" font-size="10" fill="var(--muted)">'+f(v)+'</text>'}
  s1+='<line x1="'+pl+'" x2="'+(W-8)+'" y1="'+y1(0)+'" y2="'+y1(0)+'" stroke="var(--muted)" stroke-dasharray="3 3"/>';
  s1+='<polyline fill="none" stroke="var(--pcb)" stroke-width="2.4" points="'+c.map(function(v,i){return(pl+i*w+w/2)+','+y1(v)}).join(' ')+'"/>';
  c.forEach(function(v,i){var x=pl+i*w+w/2;s1+='<circle cx="'+x+'" cy="'+y1(v)+'" r="3" fill="var(--pcb)"/><text x="'+x+'" y="'+(y1(v)-8)+'" text-anchor="middle" font-size="9.5" font-weight="700" fill="'+(v<0?'var(--pcr)':'var(--ink)')+'">'+f(v)+'</text><text x="'+x+'" y="'+(H-8)+'" text-anchor="middle" font-size="9" fill="var(--muted)">'+lab(d[i].d)+'</text>'});
  s1+='<polyline fill="none" stroke="var(--pcr)" stroke-width="2.2" points="'+cs.map(function(v,i){return(pl+i*w+w/2)+','+y1(v)}).join(' ')+'"/>';
  cs.forEach(function(v,i){var x=pl+i*w+w/2;s1+='<circle cx="'+x+'" cy="'+y1(v)+'" r="2.8" fill="var(--pcr)"/><text x="'+x+'" y="'+(y1(v)+13)+'" text-anchor="middle" font-size="9" font-weight="700" fill="var(--pcr)">'+f(v)+'</text>'});
  s1+='</svg>';
  var dm=Math.max.apply(0,d.map(function(x){return Math.max(x.p,x.s)}).concat(1)),dn=Math.min.apply(0,d.map(function(x){return x.p}).concat(0)),y2=function(v){return pt+ih-((v-dn)/((dm-dn)||1))*ih};
  var s2='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Profit per day">';
  for(i=0;i<=3;i++){v=dn+(dm-dn)*i/3;yy=y2(v);s2+='<line x1="'+pl+'" x2="'+(W-8)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--line)" stroke-width=".6"/><text x="'+(pl-6)+'" y="'+(yy+4)+'" text-anchor="end" font-size="10" fill="var(--muted)">'+f(v)+'</text>'}
  d.forEach(function(x,i){var bx=pl+i*w+w*.18,h=Math.abs(y2(x.p)-y2(0)),top=Math.min(y2(x.p),y2(0)),cl=x.p<0?'var(--pcr)':x.p<10?'var(--pcy)':'var(--pcg)';
   s2+='<rect x="'+bx+'" y="'+top+'" width="'+(w*.64)+'" height="'+Math.max(h,1)+'" rx="3" fill="'+cl+'"/><text x="'+(bx+w*.32)+'" y="'+(x.p<0?top+h+11:top-4)+'" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--ink)">'+f(x.p)+'</text><text x="'+(bx+w*.32)+'" y="'+(H-8)+'" text-anchor="middle" font-size="9" fill="var(--muted)">'+lab(x.d)+'</text>'});
  s2+='<line x1="'+pl+'" x2="'+(W-8)+'" y1="'+y2(0)+'" y2="'+y2(0)+'" stroke="var(--muted)"/>';
  s2+='<polyline fill="none" stroke="var(--pcr)" stroke-width="2.2" points="'+d.map(function(x,i){return(pl+i*w+w/2)+','+y2(x.s)}).join(' ')+'"/>';
  d.forEach(function(x,i){var cx=pl+i*w+w/2;s2+='<circle cx="'+cx+'" cy="'+y2(x.s)+'" r="2.8" fill="var(--pcr)"/><text x="'+cx+'" y="'+(y2(x.s)-7)+'" text-anchor="middle" font-size="9" font-weight="700" fill="var(--pcr)">'+f(x.s)+'</text>'});
  s2+='</svg>';
  var tot=c[c.length-1],sp=d.reduce(function(a,x){return a+x.s},0),rv=d.reduce(function(a,x){return a+x.r},0),neg=d.filter(function(x){return x.p<0}).length;
  el.querySelector('.pcs').innerHTML='<div><div class="pcl2">Cumulative profit</div><div class="pcv" style="color:'+(tot<0?'var(--pcr)':'inherit')+'">'+f(tot)+'</div><div class="pcp">last '+d.length+' days</div></div>'
   +'<div><div class="pcl2">Ad spend</div><div class="pcv">'+f(sp)+'</div><div class="pcp">'+f(sp/d.length)+'/day</div></div>'
   +'<div><div class="pcl2">Sales</div><div class="pcv">'+f(rv)+'</div><div class="pcp">'+D.rev+'</div></div>'
   +'<div><div class="pcl2">Loss days</div><div class="pcv">'+neg+'</div><div class="pcp">of '+d.length+'</div></div>';
  x1.innerHTML=s1;x2.innerHTML=s2;
  el.querySelector('.pcn').textContent=(D.note||'')+' Last full day shown: '+lab(d[d.length-1].d)+'.';
  btn.forEach(function(b){b.setAttribute('aria-pressed',+b.dataset.n===per)});end()}
 btn.forEach(function(b){b.onclick=function(){per=+b.dataset.n;draw()}});
 if(window.ResizeObserver)new ResizeObserver(end).observe(x1);
 draw()}
document.querySelectorAll('.pc').forEach(init)})();
</script>"""
