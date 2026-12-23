// Core rules are deliberately simple, visible suggestions. Ratings are independent self-reports.
export const zone='Australia/Melbourne';
export const metrics=[['comfort','Comfort','#09875f'],['pain','Pain','#d83a5f'],['soreness','Soreness','#be6109']];
export const triggers=['Looking down','Desktop','Clenching','Waking up','Stress','Unsure'];
export const periods=['am','pm'];
export function dayPlus(day,n){
  const d=new Date(day+'T12:00:00Z');
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
export const labelDay=(day,opts={day:'numeric',month:'short'})=>new Date(day+'T12:00:00Z').toLocaleDateString('en-AU',{...opts,timeZone:'UTC'});
export function timeContext(now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-AU',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  const day=[parts.year,parts.month,parts.day].join('-'), h=Number(parts.hour);
  // A late evening entry after midnight still belongs to the previous night's reminder.
  return {day:h<5?dayPlus(day,-1):day,slot:h<5||h>=17?'pm':'am'};
}
export const rowKey=e=>e.day+'-'+e.slot;
export const active=(e,k)=>['Sore','Pain','Both','Strain'].includes(e?.areas?.[k]);
export function blank(day,slot,prev){
  return {day,slot,comfort:null,pain:null,soreness:null,areas:{},focus:[],triggers:[],note:'',feeling:'',safety:'',cleared:prev?.cleared===true,feedback:{}};
}
export function changes(e,prev){
  if(!prev) return [];
  return metrics.map(([key,name])=>({key,name,change:e[key]-prev[key]}));
}
export const exercises={
  jaw:{name:'Rest your jaw',dose:'30 seconds',bg:'#ffe1d1',steps:['Rest your lips softly. Leave a small gap between your teeth.','Relax your tongue and cheeks. No pushing.'],why:'Clenching can contribute to temple and jaw aches.',avoid:'Gum, big yawns and forceful jaw stretches.'},
  eyes:{name:'Distance break',dose:'20 seconds',bg:'#dceeff',steps:['Look at something about 6 metres away.','Blink fully a few times. Repeat every 20 minutes at a screen.'],why:'Sustained focus and fewer blinks can tire your eyes.',avoid:'Looking down at your phone during a screen break.'},
  breath:{name:'Easy breathing',dose:'3 easy breaths',bg:'#d7f6ef',steps:['Sit supported. Let your shoulders soften.','Breathe in gently through your nose and out easily. Stay comfortable.'],why:'A short pause can help you notice and ease bracing.',avoid:'Holding your breath or forcing big breaths.'},
  roll:{name:'Shoulder circles',dose:'3 each way',bg:'#fff0c5',steps:['Sit with arms loose. Keep your head still.','Make small slow circles with both shoulders. Reverse direction.'],why:'A break from a fixed desk position can ease shoulder tension.',avoid:'Forcing the shoulders up to your ears.'},
  blades:{name:'Shoulder blade hold',dose:'5 × 3 seconds',bg:'#d6f1fa',steps:['Arms at your sides. Gently draw your shoulder blades together.','Hold 3 seconds, breathing normally. Relax fully.'],why:'This trains the muscles supporting your upper back.',avoid:'Arching your back, shrugging or squeezing hard.'},
  glide:{name:'Chin glide',dose:'3 × 2 seconds',bg:'#eae3ff',steps:['Sit supported and look straight ahead. Slide your head back a few millimetres.','Keep your chin level. Release gently after 2 seconds.'],why:'A small glide practises moving without bending down.',avoid:'Pushing with your hands or tucking to your chest.'}
};
export const cautions={
  emergency:['Call 000 now','Breathlessness with neck, jaw or shoulder pain, chest pressure, current dizziness with neck pain, sudden severe headache, or sudden balance, speech, strength or vision changes. Do not drive yourself.'],
  urgent:['Get assessed today','New ear swelling, redness, fever, discharge, hearing changes, unsteadiness or worsening headaches need urgent medical review. Severe eye pain or sudden vision changes need emergency care.'],
  unsure:['Pause for advice','Call Victoria’s Nurse-on-Call on 1300 60 60 24. If breathing is difficult with neck or jaw pain, call 000.']
};
export function guidance(e,history){
  const old=history.filter(r=>rowKey(r)<rowKey(e)).sort((a,b)=>rowKey(b).localeCompare(rowKey(a)));
  const prev=old[0], has=k=>active(e,k);
  const unavailable=e.safety!=='steady';
  const worse=prev&&(e.pain>prev.pain||e.soreness>prev.soreness||e.comfort<prev.comfort);
  const ear=has('ears'), temple=has('temple'), face=has('jaw')||temple||e.triggers.includes('Clenching');
  const desk=e.triggers.some(t=>t==='Looking down'||t==='Desktop');
  const neck=has('scm')||has('base')||has('head'), upper=has('traps')||has('shoulders');
  const priority=(e.focus||[]).filter(has);
  const explain=ear?'Muscle tension can overlap with jaw and temple aches. Ear soreness alone cannot confirm inflammation.':face?'Jaw clenching can refer discomfort to your temples.':desk||upper||neck?'Holding your head forward for long periods may tire your neck and upper back.':has('eyes')?'Long periods of close focus and less blinking can strain your eyes.':'Use the same desk task to compare your next check-in.';
  const same=!!prev && e.triggers.some(t=>t!=='Unsure'&&prev.triggers?.includes(t));
  const confidence=same?'Repeated trigger · cause uncertain':'Possible explanation · low certainty';
  const avoid=new Set();
  for(const id of Object.keys(exercises)){
    const finding=[e,...old].find(r=>r.feedback?.[id]||r.reviewed);
    if(finding?.feedback?.[id]==='Worse'&&!finding.reviewed)avoid.add(id);
  }
  const high=e.pain>=70||e.feeling==='Much worse';
  const hold=high||unavailable||avoid.size>0;
  const cautious=worse||e.feeling==='Worse'||e.soreness>=70||e.comfort<=25;
  const focus=priority.map(k=>({ears:'jaw',jaw:'jaw',temple:'jaw',eyes:'eyes',traps:'blades',shoulders:'roll',scm:'breath',base:'breath',head:'breath'})[k]);
  const body=e.cleared&&!hold&&!cautious;
  const ordered=[...new Set([...focus,face||ear?'jaw':null,has('eyes')||desk?'eyes':null,'breath',upper?'roll':null,upper||desk?'blades':null,neck&&!ear?'glide':null,'jaw','eyes'])].filter(Boolean);
  const plan=ordered.filter(id=>!avoid.has(id)&&(!(id==='glide'||id==='roll'||id==='blades')||body));
  let message='Keep movements small and easy.';
  if(!e.cleared)message='Get the neck exercises checked before starting them.';
  else if(ear)message='Skip neck pressure and chin glides while your ears are sore.';
  if(cautious)message='Use gentle breaks only. Skip strengthening until you settle.';
  if(high)message='Pause practice and seek medical advice today.';
  if(avoid.size)message='Pause exercises. Review the movement that made you worse with your physio.';
  if(unavailable)message=(cautions[e.safety]||cautions.unsure)[0];
  let question=ear?'Any redness, swelling, fever or hearing change?':face?'Are your teeth touching while you work?':desk?'Are you dipping your chin to read?':has('eyes')?'Do your eyes ease after a distance break?':'Do you feel worse after your last session?';
  return {prev,plan:hold?[]:plan,message,explain,confidence,question,ear,avoid,body,desk,hold,cautious};
}
