// Diagrams indicate regions, not diagnostic findings. Every map target also has a text control.
const ink='#222951', hair='#293150', skin='#ffba8d', shade='#e78d65', shirt='#5987ee';
function figure(back=false){
  return `<g stroke="${ink}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
    <path fill="${skin}" d="M66 99L65 128Q64 135 39 143Q14 148 10 167L5 203H175L170 167Q166 148 141 143Q116 135 115 128L114 99Z"/>
    <path fill="${shade}" stroke="none" d="M66 99L66 123Q89 142 114 118L114 99Z"/>
    <path fill="${back?'#13ad99':shirt}" d="M58 135Q90 ${back?153:171} 122 135Q130 140 145 144Q168 149 171 169L175 203H5L9 169Q12 150 35 144Q50 140 58 135Z"/>
    <path fill="none" d="M32 179L34 202M148 179L146 202" opacity=".5"/>
    <path fill="none" stroke="#fff" stroke-width="2.4" d="M52 138Q90 ${back?160:181} 128 138" opacity=".68"/>
    <path fill="none" stroke="${shade}" stroke-width="3.5" d="M68 109Q73 127 86 143M112 109Q107 127 94 143"/>
    <path fill="${skin}" d="M48 70Q31 61 39 86Q42 96 53 92M132 70Q149 61 141 86Q138 96 127 92"/>
    <path fill="${skin}" d="M46 53C45 21 66 17 90 17S135 26 134 53L131 83C129 100 111 121 94 122H86C69 121 51 100 49 83Z"/>
    ${back?`
    <path fill="${hair}" d="M45 62Q36 35 53 24Q58 9 80 10Q94 2 114 14Q141 21 135 62L130 80L124 82Q117 102 111 109Q90 104 69 109Q63 101 56 82L50 80Z"/>
    <path fill="none" stroke="#484f76" stroke-width="3" d="M51 53Q51 24 79 22M74 96Q89 89 106 96M59 61Q80 75 112 58"/>
    <g fill="none" stroke="#077c78" opacity=".7" stroke-width="2.5">
      <path d="M47 153Q65 163 71 190M133 153Q115 163 109 190M90 154V197"/>
    </g>`:`
    <path fill="${hair}" d="M45 69L42 46Q41 26 54 22Q55 11 76 11Q91 0 114 12Q142 17 136 52L133 69L128 70Q127 39 116 38Q92 51 64 39Q53 42 52 70Z"/>
    <path fill="none" stroke="#4c5680" stroke-width="3.4" d="M54 34Q70 23 84 25T114 22M74 17Q86 12 101 15"/>
    <path fill="none" stroke-width="3" d="M58 62Q70 57 80 63M100 63Q110 57 122 62"/>
    <path fill="white" d="M58 73Q69 63 81 73Q69 82 58 73M99 73Q110 63 122 73Q110 82 99 73"/>
    <g fill="${ink}"><circle cx="70" cy="72.5" r="3.7"/><circle cx="110" cy="72.5" r="3.7"/></g>
    <path fill="none" stroke="#ae604d" d="M89 74L86 87L92 88"/>
    <path fill="${hair}" d="M51 81Q61 99 75 98Q91 92 105 98Q119 99 129 81L127 95Q112 123 90 123Q68 123 53 95Z"/>
    <path fill="${skin}" stroke="none" d="M75 101Q90 97 105 101Q98 114 90 109Q82 114 75 101"/>
    <path fill="none" d="M81 102Q90 106 99 102"/>`}
    </g>`;
}
export const spots=[
  ['temple','Temples',0,44,56],['eyes','Eyes',0,110,74],['jaw','Jaw',0,60,103],
  ['scm','Side of neck · SCM',0,111,130],['head','Back of head',1,89,48],
  ['ears','Behind ears',1,137,86],['base','Skull base',1,89,109],
  ['shoulders','Shoulders',1,31,152],['traps','Upper back · traps',1,104,168]
];
export function bodyMap(side,areas){
  const name=side?'Back':'Front';
  return `<div class="anatomy"><svg viewBox="0 0 180 204" aria-hidden="true"><circle cx="90" cy="102" r="85" fill="${side?'#c5f2e7':'#e0e4ff'}"/>${figure(side)}</svg>
    ${spots.map(([key,label,view,x,y],i)=>view!==side?'':`<button class="pin ${tone(areas[key])}" data-spot="${key}" style="left:${x/1.8}%;top:${y/2.04}%" aria-label="${label}, ${areas[key]||'unmarked'}"><b>${i+1}</b></button>`).join('')}
    <span>${name}</span></div>`;
}
export function tone(s){ return ({'Sore':'sore','Pain':'pain','Both':'both','Strain':'strain','Resolved':'resolved','Fine':'resolved'})[s]||'' }
const sideHead=`<path d="M57 74L53 103L32 114L98 122L95 85L111 86Q117 87 118 72L125 69Q128 66 117 55Q119 18 83 17Q34 19 49 67Z" fill="${skin}"/>
<path d="M56 85L44 66Q29 17 67 13Q90 1 105 17Q123 16 117 38Q109 31 96 36T72 33L75 58L65 60Z" fill="${hair}"/>
<path d="M72 57C60 49 58 74 73 71" fill="${skin}"/>
<path d="M102 54H112M101 49Q108 46 113 49M110 76L117 76" fill="none"/>
<path fill="${hair}" d="M74 66Q88 81 111 72L118 72L114 85Q85 94 74 66Z"/>`;
const arrow=(d,color='#5528bd')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
export function drawing(key){
  let content='';
  const upper=(back,cls)=>`<g transform="translate(20 -6) scale(.78)"><g class="${cls}">${figure(back)}</g></g>`;
  switch(key){
    case 'jaw':content=`<g transform="translate(-8 1) scale(1.08)"><g class="quiet">${sideHead}</g><path fill="#4e72ee" d="M13 130Q11 112 48 103Q75 113 95 101Q127 110 135 130"/></g><path d="M114 74L139 49" stroke-dasharray="3 3"/><circle cx="144" cy="38" r="30" fill="white"/><path d="M122 22H166L160 32H128ZM122 54H166L160 44H128Z" fill="#d3ece9"/><path d="M129 38H159" stroke="#059a7a" stroke-width="3" stroke-dasharray="3 5"/>`;break;
    case 'breath':content=upper(false,'')+`<path class="pulse" d="M59 113Q38 101 36 128V145Q48 151 79 136V113ZM121 113Q142 101 144 128V145Q132 151 101 136V113Z" fill="#c6fff3" stroke="none" opacity=".7"/>`+arrow('M28 118L8 118M16 109L7 118L16 127M152 118H172M164 109L173 118L164 127','#08776b');break;
    case 'eyes':content=`<rect x="59" y="12" width="111" height="80" rx="7" fill="#a3ddff"/><circle cx="142" cy="33" r="13" fill="#ffda58" stroke="none"/><path fill="#62be99" d="M61 80L93 44L132 85L153 58L168 73V90H61Z"/><path fill="#18857f" d="M60 90Q125 54 168 89Z"/><path fill="#fff" d="M8 100Q55 51 102 100Q55 149 8 100Z"/><circle cx="55" cy="100" r="21" fill="#5a70ea"/><circle cx="60" cy="96" r="11" fill="${ink}"/><circle cx="65" cy="91" r="4" fill="white" stroke="none"/><path stroke-dasharray="4 6" stroke-width="3" d="M81 80L132 43"/>`;break;
    case 'blades':content=upper(true,'')+`<g class="inward">${arrow('M17 117L64 117M52 105L64 117L52 129','#273266')}</g><g transform="translate(180 0) scale(-1 1)"><g class="inward">${arrow('M17 117L64 117M52 105L64 117L52 129','#273266')}</g></g>`;break;
    case 'roll':content=upper(false,'')+`<g class="roll">${arrow('M20 128A21 21 0 1 1 51 110M53 94L51 110L36 106','#8c3f12')}</g><g transform="translate(180 0) scale(-1 1)"><g class="roll">${arrow('M20 128A21 21 0 1 1 51 110M53 94L51 110L36 106','#8c3f12')}</g></g>`;break;
    case 'glide':content=`<path stroke-dasharray="3 4" d="M10 54H176" opacity=".65"/><g class="glide" transform="translate(8 0)">${sideHead}</g><path fill="#7065dc" d="M24 148Q15 113 51 103Q78 116 100 102Q140 116 138 148Z"/>${arrow('M165 90H126M140 77L126 90L140 103')}`;break;
    case 'desk':content=`<path stroke-dasharray="4 3" opacity=".55" d="M64 52H158"/><g transform="translate(-13 22) scale(.56)">${sideHead}</g><path fill="#4080df" d="M4 136L6 96Q7 86 16 80Q35 89 41 80Q52 87 49 98L72 99V111L48 110L48 136"/><path d="M60 111H179M148 100H171M159 98V83"/><rect x="151" y="52" width="14" height="37" rx="3" fill="${ink}"/>${arrow('M66 69H136M74 62L66 69L74 76M128 62L136 69L128 76','#096f67')}`;break;
  }
  return `<svg viewBox="0 0 180 146" class="pic" aria-hidden="true"><g stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${content}</g></svg>`;
}
