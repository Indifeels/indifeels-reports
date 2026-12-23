import {metrics,triggers,periods,labelDay,timeContext,rowKey,blank,changes,active,guidance,exercises,cautions,dayPlus} from './model.js';
import {bodyMap,spots,drawing,tone} from './illustrations.js';
import {storeFor} from './storage.js';

const esc = t => String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=k=>spots.find(x=>x[0]===k)?.[1]||'';
const slotLabel=s=>s==='am'?'☀️ 11 am':'🌙 10 pm';
const selected=(v)=>'aria-pressed="'+Boolean(v)+'"';
const asset=p=>new URL(p,import.meta.url).href;
const urgentLink='<a href="tel:000">000</a>';
const nurse='<a href="tel:1300606024">1300 60 60 24</a>';
const clinicalLinks=`<details class="sources"><summary>Care &amp; guidance</summary>
 <p>New symptoms or no improvement in 7 days? Arrange a GP or physio review. Persistent eye strain? Ask an optometrist about dryness and focusing at your screen distance.</p>
 <p>Victoria · Nurse-on-Call ${nurse}</p>
 <div class="links">${[
  ['Neck care','https://www.healthdirect.gov.au/symptoms/aches-and-pains/neck-pain'],
  ['Ear signs','https://www.nhs.uk/conditions/mastoiditis/'],
  ['Jaw','https://www.nhs.uk/conditions/temporomandibular-disorder-tmd/'],
  ['Eyes','https://www.hopkinsmedicine.org/health/conditions-and-diseases/eyestrain'],
  ['Movement','https://www.fhft.nhs.uk/patients-and-visitors/patient-information-library/head-neck-and-shoulder-stretches'],
  ['Breathing','https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/'],
  ['Desk','https://www.worksafe.vic.gov.au/office-health-and-safety-working-computers-printers-and-telephones']
 ].map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`).join('')}</div></details>`;
const statusChoices=['Fine','Sore','Pain','Both','Strain','Resolved'];
const safetyOptions=[['steady','Feeling steady'],['urgent','Ear or balance warning'],['emergency','Emergency sign'],['unsure','Not sure']];
function warning(value){
  if(!cautions[value]) return '';
  const [title,text]=cautions[value];
  return `<div class="alert" role="alert"><strong>${title.replace('000',urgentLink)}</strong><p>${text.replace('1300 60 60 24',nurse)}</p></div>`;
}
function advice(){
  return `<details class="danger"><summary>When to get help</summary>${warning('emergency')}${warning('urgent')}<p>Unsure? Call ${nurse} in Victoria.</p></details>`;
}
function scores(row,prev){
  return `<div class="stats">${metrics.map(([k,name,c],i)=>{
    const diff=prev?changes(row,prev)[i].change:null;
    return `<div style="--ink:${c};--value:${row[k]}%"><span>${name}</span><b>${row[k]}%</b><div class="line"></div><small>${diff===null?'First entry':diff===0?'No change':(diff>0?'↑ ':'↓ ')+Math.abs(diff)+' pts'}</small></div>`;
  }).join('')}</div>`;
}
function sliders(e){
  return metrics.map(([k,n,c])=>`<div class="metric" style="--ink:${c}">
    <label for="${k}">${n}</label>
    <span class="number"><input inputmode="numeric" type="number" aria-label="${n} percentage" min="0" max="100" data-number="${k}" value="${e[k]??''}" placeholder="–">%</span>
    <input id="${k}" data-slide="${k}" type="range" min="0" max="100" value="${e[k]??0}" style="--value:${e[k]??0}%">
    <div class="ends"><span>${k==='comfort'?'Uncomfortable':'None'}</span><span>${k==='comfort'?'Fully comfortable':'Worst'}</span></div>
  </div>`).join('');
}
function mapCard(e){
  return `<section class="card map"><h2>Where do you feel it?</h2>
    <p class="sub">Tap a number or area. Mark your main spots ★</p>
    <div class="views">${bodyMap(0,e.areas)}${bodyMap(1,e.areas)}</div>
    <div class="spotlist">${spots.map(([k,n],i)=>`<button data-spot="${k}" class="spot ${tone(e.areas[k])}"><b>${i+1}</b><span>${n}<small>${esc(e.areas[k]||'Tap to check')}${e.focus.includes(k)?' ★':''}</small></span></button>`).join('')}</div>
  </section>`;
}
function checkForm(e,prev,saved,storage){
  const m=guidance(e,prev?[prev]:[]);
  return `<div class="columns">
    <div class="stack"><section class="card">
    <div class="split"><h2>How do you feel?</h2>${prev&&!saved?'<button class="text" data-act="copy">Use previous</button>':''}</div>
    <div class="pills feel">${['Better','Same','Worse','Much worse'].map((x,i)=>`<button data-feel="${x}" ${selected(e.feeling===x)}>${['🙂','😐','🙁','😣'][i]} ${x}</button>`).join('')}</div>
    <button class="text" data-act="paste">↳ Paste a check-in</button>
    ${sliders(e)}
    <p class="small">Three separate ratings. They can add up to any total.</p>
    </section>
    <section class="card"><h2>What affects it?</h2><div class="pills">${triggers.map((x,i)=>`<button data-trigger="${x}" ${selected(e.triggers.includes(x))}>${['↘','🖥️','🦷','☀️','⚡','?'][i]} ${x}</button>`).join('')}</div>
    <label class="note">Anything else?<textarea maxlength="240" rows="2" placeholder="What helped or made it worse?">${esc(e.note)}</textarea></label>
    </section></div>
    ${mapCard(e)}
   </div>
   <section class="card safety">
    <h2>Before exercises</h2><p class="sub">Breathing comfortably, steady now, no warning signs?</p>
    <div class="flags"><div><b>🚑 Call 000</b><span>Short of breath with neck or jaw discomfort, dizzy with neck pain, sudden severe headache, weakness, speech, vision or balance changes.</span></div>
    <div><b>🩺 Urgent today</b><span>Red or swollen behind an ear, fever, discharge, hearing changes, worsening headaches or recurring imbalance.</span></div></div>
    <div class="pills">${safetyOptions.map(([id,s])=>`<button data-safety="${id}" ${selected(e.safety===id)}>${s}</button>`).join('')}</div>
    <div id="warning">${warning(e.safety)}</div>
    <label class="check"><input type="checkbox" id="cleared" ${e.cleared?'checked':''}>My clinician cleared gentle neck exercises.</label>
    ${m.avoid.size?'<label class="check"><input type="checkbox" id="reviewed">My clinician has reviewed the exercise that made me worse and cleared me to resume.</label>':''}
   </section>
   <div class="save"><div><strong>${saved?'Editing':'Saving to'} ${labelDay(e.day)} · ${slotLabel(e.slot)}</strong><small>${storage.hint}</small></div>
    <button class="primary" data-act="save">${saved?'Update':'Save'} &amp; see plan →</button></div>`;
}
function exerciseCard(id,e){
  const ex=exercises[id], done=e.feedback[id];
  return `<article class="exercise" style="--wash:${ex.bg}">
    <button data-move="${id}" class="move"><span class="picture">${drawing(id)}</span>
    <span class="move-info"><b>${ex.name}</b><em>${ex.dose}</em><span>${ex.steps[0]}</span></span><i>›</i></button>
    <div class="response"><small>Afterwards</small>${['Easier','Same','Worse'].map((x,i)=>`<button data-reaction="${id}" data-answer="${x}" ${selected(done===x)}>${['🙂','😐','🙁'][i]} ${x}</button>`).join('')}</div>
  </article>`;
}
function tipPanel(m){
  return `<details class="card tips"><summary>🖥️ Desk setup &amp; quick relief</summary>
    <div class="desk">${drawing('desk')}<div><b>Eyes down slightly, chin level</b>
      <p>Screen straight ahead, top near eye level, about an arm away. Support your feet and forearms.</p>
      <p>Try 125–150% text. Match room brightness and turn away from glare.</p></div></div>
    <div class="yesno"><div><b>✓ Do</b><p>Raise papers. Scroll your work higher. Take a 1–2 min break before discomfort.</p></div><div><b>× Avoid</b><p>Long downward holds, forceful stretches and deep pressure on the sides of your neck or behind your ears.</p></div></div>
    <p>For a familiar ache, try wrapped warmth on the back of the neck for 10–15 min or a wrapped cool pack for 5 min. Rest your head on a low pillow for 2–3 min. Skip any sore ear area.</p>
  </details>`;
}
function plan(e,rows){
  const m=guidance(e,rows);
  const focus=e.focus.filter(k=>active(e,k));
  const extras=spots.map(s=>s[0]).filter(k=>active(e,k)&&!focus.includes(k));
  const subs=spots.filter(([k])=>e.areas[k]==='Resolved').map(([k,n])=>n);
  const list=[...focus,...extras].map(k=>`<span class="mark ${tone(e.areas[k])}">${focus.includes(k)?'★ ':''}${label(k)} · ${esc(e.areas[k])}</span>`).join('');
  return `<section class="card overview">
    <div class="overviewBody"><div class="split"><h2>${labelDay(e.day)} · ${slotLabel(e.slot)}</h2><button class="text" data-act="edit">Edit</button></div>
    ${scores(e,m.prev)}${m.prev?`<small>Compared with ${labelDay(m.prev.day)} · ${slotLabel(m.prev.slot)}</small>`:''}
    <div class="marks">${list}${subs.length?`<span class="mark resolved">✓ ${subs.join(', ')} · resolved</span>`:''}</div>
    ${e.note?`<p class="noteview">${esc(e.note)}</p>`:''}</div>
    <img src="${asset('break.webp')}" alt="Resting the eyes by looking into the distance"></section>
    ${warning(e.safety)}
    ${m.hold?`<div class="alert"><b>Practice paused</b><p>${m.message}</p>${m.avoid.size?`<p>Review ${[...m.avoid].map(id=>exercises[id].name).join(', ')} with your physio.</p>`:''}<button class="text" data-act="edit">Review check-in</button></div>`:`
    <div class="insight"><div><b>What may be happening</b><p>${m.explain}</p><small>${m.confidence}</small></div>
    <div><b>Quick check</b><p>${m.question}</p><button class="text" data-act="refine">${e.followup?.question===m.question?esc(e.followup.answer)+' · Edit':'Answer →'}</button></div></div>
    ${m.ear?'<p class="ear">👂 Persistent soreness behind an ear deserves a GP check today. Avoid pressing it. Swelling, fever or hearing changes need urgent care.</p>':''}
    <h2 class="section">Your exercise plan <small>1 gentle set today</small></h2>
    <p class="sub">${m.message} Tap a picture for steps.</p>
    <div class="exgrid">${m.plan.map(id=>exerciseCard(id,e)).join('')}</div>
    <div class="yesno"><div><b>✓ Do</b><p>Keep it easy. Relax fully between reps. Use only movements your clinician has approved.</p></div><div><b>× Stop</b><p>If dizzy or unsteady, or if head, eye or arm symptoms increase. If worse the next morning, scale back and contact your clinician.</p></div></div>`}
    ${tipPanel(m)}${advice()}`;
}

function historyCard(rows,day){
  const days=Array.from({length:7},(_,i)=>dayPlus(day,i-6));
  const week=rows.filter(e=>days.includes(e.day));
  return `<section class="card"><h2>Last 7 days</h2><p class="sub">Morning and evening · ${week.length} of 14 check-ins</p>
    <div class="chart">${days.map(d=>`<div><div class="bars">${periods.map(s=>{
      const entry=week.find(e=>e.slot===s&&e.day===d);
      return `<div class="group">${entry?metrics.map(([k,n,c])=>`<i title="${n} ${entry[k]}%" style="height:${entry[k]}%;background:${c}"></i>`).join(''):'–'}</div>`;
    }).join('')}</div><strong>${labelDay(d,{weekday:'short'})}</strong><small>${d.slice(-2)}</small></div>`).join('')}</div>
    <div class="legend">${metrics.map(([,n,c])=>`<span style="color:${c}">● ${n}</span>`).join('')}</div>
    <details><summary>7-day progression</summary>
    ${['Adjust the desk. Start below your symptom threshold, e.g. 10 minutes.','Repeat. Take 1–2 minutes away between blocks.','If steady and comfortable, add 5 minutes to one block.','Check your reading height as you tire.','If cleared and comfortable for two days, try 7 blade holds instead of 5.','If comfortable, add 5 minutes to one block.','Compare the same task. Seek a review if no better.'].map((t,i)=>`<p><b>Day ${i+1}</b> · ${t}</p>`).join('')}
    <p>Only progress if symptoms settle quickly and are no worse the next morning. Follow the safety advice in your current plan.</p></details></section>
    <section class="card"><h2>My check-ins</h2>${rows.length?'':'<p>Save your first check-in to start.</p>'}
    ${rows.map(e=>`<details><summary>${labelDay(e.day)} · ${slotLabel(e.slot)} <span class="mini">${metrics.map(([k,,c])=>`<b style="color:${c}">${e[k]}%</b>`).join('')}</span></summary>
      <p>${esc(e.feeling)} · ${esc(e.triggers.join(', '))}</p>
      <div class="marks">${spots.filter(([k])=>e.areas[k]).map(([k,n])=>`<span class="mark ${tone(e.areas[k])}">${n} · ${esc(e.areas[k])}</span>`).join('')}</div>
      <p>${esc(e.note)}</p>${Object.entries(e.feedback).filter(([id])=>exercises[id]).map(([id,r])=>`<small>${esc(exercises[id].name)} · ${esc(r)} </small>`).join('')}
      <div class="split"><button data-view="${esc(rowKey(e))}">View</button><button data-delete="${esc(rowKey(e))}">Delete entry</button></div>
    </details>`).join('')}</section>`;
}

export async function open(mount,sb,owner,current){
  if(!current())return;
  const db=storeFor(sb,owner);
  const root=mount.attachShadow({mode:'open'});
  root.innerHTML=`<link rel="stylesheet" href="${asset('panel.css')}"><div class="container"><div id="content">Opening your check-ins…</div><p role="alert" id="error" hidden></p><dialog aria-label="Details"></dialog></div>`;
  const $=s=>root.querySelector(s), content=$('#content'), dialog=$('dialog');
  let rows=[],e,tab='check',busy=false,dirty=false;
  const sort=()=>rows.sort((a,b)=>rowKey(b).localeCompare(rowKey(a)));
  const existing=()=>rows.find(r=>rowKey(r)===rowKey(e));
  const previous=()=>rows.find(r=>rowKey(r)<rowKey(e));
  function notify(msg){
    $('#error').textContent=msg;$('#error').hidden=!msg;
  }
  function choose(day,slot,preferPlan){
    const saved=rows.find(r=>r.day===day&&r.slot===slot);
    e=saved?structuredClone(saved):blank(day,slot,rows.find(r=>rowKey(r)<day+'-'+slot));
    tab=saved&&preferPlan?'plan':'check';dirty=false;
    render();
  }
  function render(top=true){
    notify('');
    const today=timeContext();
    content.innerHTML=`
      <div class="hero"><div><span class="eyebrow">MY DAILY ROUTINE</span><h1>${labelDay(e.day,{weekday:'long',day:'numeric',month:'short'})}</h1></div>
      <div class="slots">${periods.map(s=>`<button data-slot="${s}" ${selected(e.slot===s&&today.day===e.day)}>${slotLabel(s)}${rows.some(r=>r.day===today.day&&r.slot===s)?' ✓':''}</button>`).join('')}</div></div>
      <nav>${[['check','Check-in'],['plan','My plan'],['history','7 days']].map(([k,n])=>`<button data-tab="${k}" ${selected(tab===k)}>${n}</button>`).join('')}</nav>
      ${tab==='check'?checkForm(e,previous(),existing(),db):tab==='history'?historyCard(rows,today.day):plan(e,rows)}
      ${clinicalLinks}<footer>${db.hint} · Melbourne time</footer>`;
    if(top)window.scrollTo(0,0);
  }
  function modal(html){
    dialog.innerHTML=`<button class="dismiss" data-act="close" aria-label="Close">×</button>${html}`;
    if(!dialog.open)dialog.showModal();
  }
  function spot(k){
    const n=label(k);
    modal(`<h2>${n}</h2><p>${k==='temple'?'Pain in your temples?':k==='eyes'?'Eye strain or pain?':'What do you feel here?'}</p>
    <div class="answers">${statusChoices.map(s=>`<button class="${tone(s)}" data-mark="${k}" data-value="${s}" ${selected(e.areas[k]===s)}>${s==='Both'?'Pain + sore':s}</button>`).join('')}</div>
    <label class="check"><input type="checkbox" id="focus" ${e.focus.includes(k)?'checked':''}>★ Main spot</label>
    <button class="text" data-mark="${k}" data-value="">Clear spot</button>`);
  }
  function refine(){
    const m=guidance(e,rows);
    modal(`<h2>Quick check</h2><p>${m.question}</p><div class="pills">${['Yes','No','Unsure'].map(x=>`<button data-answercheck="${x}">${x}</button>`).join('')}</div>`);
  }
  function exercise(id){
    const x=exercises[id];
    modal(`<div class="bigpic" style="background:${x.bg}">${drawing(id)}</div>
    <h2>${x.name}</h2><em>${x.dose}</em><ol>${x.steps.map(t=>`<li>${t}</li>`).join('')}</ol>
    <div class="yesno"><div><b>Why</b><p>${x.why}</p></div><div><b>Avoid</b><p>${x.avoid}</p></div></div>
    <p class="small">Stop if symptoms increase or you feel unsteady.</p><button class="primary" data-act="close">Got it</button>`);
  }
  async function save(next,keepPosition=false){
    if(!current()||busy)return;
    busy=true;
    try{
      await db.save(next);
      if(!current())return;
      rows=rows.filter(r=>rowKey(r)!==rowKey(next));
      rows.push(structuredClone(next));sort();e=structuredClone(next);dirty=false;tab='plan';
      render(!keepPosition||guidance(e,rows).hold);
    }catch{notify('Could not save. Keep this screen open and check your storage or connection.')}
    finally{busy=false}
  }
  function saveCheck(){
    if(metrics.some(([k])=>!Number.isInteger(e[k])||e[k]<0||e[k]>100))return notify('Set all three percentages from 0 to 100.');
    if(!e.safety)return notify('Choose how you feel under Before exercises.');
    if($('#reviewed')?.checked){
      e.reviewed=true;
      e.feedback=Object.fromEntries(Object.entries(e.feedback).filter(([,answer])=>answer!=='Worse'));
      e.reviewedMoves=[...guidance(existing()||e,rows).avoid];
    }
    if(existing()&&!dirty&&tab==='check') {tab='plan';render();return}
    return save({...e,updated:new Date().toISOString()});
  }
  root.addEventListener('input',ev=>{
    const t=ev.target, k=t.dataset.slide||t.dataset.number;
    if(t.id==='paste')return;
    if(k){
      e[k]=t.value===''?null:Math.min(100,Math.max(0,Math.round(+t.value)));
      if(t.dataset.slide)$('[data-number="'+k+'"]').value=e[k];
      else if(e[k]!=null)t.value=e[k];
      const range=$('[data-slide="'+k+'"]');
      range.value=e[k]??0;range.style.setProperty('--value',(e[k]??0)+'%');
    }else if(t.matches('textarea'))e.note=t.value;
    else if(t.id==='cleared')e.cleared=t.checked;
    else if(t.id!=='reviewed')return;
    dirty=true;notify('');
  });
  root.addEventListener('click',async ev=>{
    const b=ev.target.closest('button');if(!b||busy||!current())return;
    const d=b.dataset,act=d.act;
    notify('');
    if(act==='close'){dialog.close();return}
    if(d.tab==='plan'&&!existing()&&!dirty){
      return modal(`<h2>Personalise your plan</h2><div class="preview">${drawing('jaw')}${drawing('eyes')}${drawing('blades')}</div>
        <p>Set your three scores, mark the sore areas and check how you feel before exercises.</p>
        <button class="primary" data-act="start">Start check-in</button>`);
    }
    if(act==='start'){dialog.close();tab='check';render();return}
    if(d.tab){
      if(d.tab==='plan'&&(!existing()||dirty)){
        if(tab!=='check'){tab='check';render();return}
        return saveCheck();
      }
      tab=d.tab;render();return;
    }
    if(d.slot||d.view){
      if(dirty&&!confirm('Discard unsaved changes?'))return;
      const r=d.view?rows.find(t=>rowKey(t)===d.view):{day:timeContext().day,slot:d.slot};
      return choose(r.day,r.slot,true);
    }
    if(d.delete&&confirm('Delete this check-in permanently?')){
      const row=rows.find(r=>rowKey(r)===d.delete);
      try{await db.remove(row);rows=rows.filter(r=>r!==row);if(rowKey(e)===d.delete)e=blank(row.day,row.slot,previous());render(false)}catch{notify('Could not remove entry.')}
      return;
    }
    if(d.spot)return spot(d.spot);
    if(d.mark){
      if(d.value)e.areas[d.mark]=d.value;else delete e.areas[d.mark];
      e.focus=e.focus.filter(k=>k!==d.mark);
      if($('#focus').checked&&active(e,d.mark))e.focus.push(d.mark);
      dialog.close();dirty=true;$('.map').outerHTML=mapCard(e);return;
    }
    if(d.feel||d.trigger||d.safety){
      if(d.feel)e.feeling=d.feel;
      if(d.trigger)e.triggers=e.triggers.includes(d.trigger)?e.triggers.filter(x=>x!==d.trigger):[...e.triggers,d.trigger];
      if(d.safety){e.safety=d.safety;$('#warning').innerHTML=warning(e.safety);if(cautions[e.safety])$('#warning').scrollIntoView({block:'center'})}
      dirty=true;
      b.parentElement.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.trigger?e.triggers.includes(btn.dataset.trigger):btn===b)));
      return;
    }
    if(d.move)return exercise(d.move);
    if(d.reaction)return save({...e,reviewed:d.answer==='Worse'?false:e.reviewed,feedback:{...e.feedback,[d.reaction]:d.answer}},true);
    if(act==='paste')return modal(`<h2>Paste a check-in</h2>
      <p>Comfort / pain / soreness, then spots. A star marks the main ones.</p>
      <textarea id="paste" rows="4" maxlength="340" placeholder="Three ratings, then any spots"></textarea>
      <p id="pasteError" role="alert"></p><button class="primary" data-act="use">Fill check-in</button>`);
    if(act==='use'){
      const raw=$('#paste').value.toLowerCase().trim();
      const scores=raw.match(/^(\d{1,3})%?\s*[/, ]\s*(\d{1,3})%?\s*[/, ]\s*(\d{1,3})%?(?!\d)/);
      if(!scores||scores.slice(1).some(n=>+n>100)) {$('#pasteError').textContent='Start with three numbers from 0 to 100.';return}
      metrics.forEach(([k],i)=>e[k]=Number(scores[i+1]));
      const names={temple:/temples?/,ears:/ears?/,eyes:/eyes?/,jaw:/jaw/,scm:/scm|side of neck/,shoulders:/shoulders?/,traps:/traps|upper back|trapezius/,head:/back of head|head clear/,base:/skull base|suboccipital/};
      for(const part of raw.slice(scores[0].length).split(/[,|·;\n]+/)){
        for(const [k,re] of Object.entries(names)){
          if(!re.test(part))continue;
          e.areas[k]=/resolved|clear|gone/.test(part)?'Resolved':/pain/.test(part)?'Pain':k==='eyes'?'Strain':'Sore';
          e.focus=e.focus.filter(t=>t!==k);
          if(/[*★]/.test(part)&&active(e,k))e.focus.push(k);
        }
      }
      for(const t of triggers)if(raw.includes(t.toLowerCase())&&!e.triggers.includes(t))e.triggers.push(t);
      e.safety='';dirty=true;dialog.close();render();return;
    }
    if(act==='refine')return refine();
    if(d.answercheck){
      dialog.close();const m=guidance(e,rows), next=structuredClone(e);
      next.followup={question:m.question,answer:d.answercheck};
      if(m.ear&&d.answercheck!=='No')next.safety=d.answercheck==='Yes'?'urgent':'unsure';
      else if(d.answercheck==='Yes'){
        if(m.question.includes('teeth'))next.triggers=[...new Set([...e.triggers,'Clenching'])];
        if(m.question.includes('dipping'))next.triggers=[...new Set([...e.triggers,'Looking down'])];
        if(m.question.includes('worse'))next.feeling='Worse';
        if(m.question.includes('distance'))next.feedback.eyes='Easier';
      }
      return save(next);
    }
    if(act==='edit'){tab='check';render();return}
    if(act==='save')return saveCheck();
    if(act==='copy'&&previous()){
      const p=structuredClone(previous());
      for(const k of ['comfort','pain','soreness','areas','focus','triggers','cleared'])e[k]=p[k];
      dirty=true;render(false);
    }
  });
  try{
    rows=await db.list();sort();if(!current())return;
    const {day,slot}=timeContext();
    choose(day,slot,true);
  }catch{content.innerHTML='<p>Could not open your history. Check your connection and browser storage, then reopen the report.</p>'}
}
