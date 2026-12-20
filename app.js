// Встроенные данные: запасной вариант, если Supabase недоступен

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=x=>String(Math.round(x*100)/100);
const META=new Set(['id','название','уровень','габариты','вес кг','прочность','макс прочность','слотов занято','слотов максимум','внутренняя защита','эффективность']);
const ALIAS={'регенрация здоровья':'регенерация здоровья'};
const INF0=/^(температура|холод|радиация|пси излучение|биологическое заражение)$/;
const INV0=/^(температура|холод|радиация|пси излучение|биологическое заражение|кровотечение|горение|отдача)$/;
const NOPROT=new Set(['холод']);
const RAR=['Обычная','Необычная','Особая','Редкая','Исключительная','Легендарная','Уникальная'];
const rarI=q=>Math.min(6,q<100?0:Math.floor((q-100)/15)+1);
const rar=q=>RAR[rarI(q)];
const badge=(q,t)=>`<span class="rar r${rarI(q)}">${t}</span>`;
// Функция дебафа подтверждена пользователем, не менять без тестов
function debuff(x,isMax=false,base=2.75){
  const h=Math.round((x-100)*100);
  let p=h%1500;
  if(p===0&&h>0&&isMax)p=1500;
  const mult=p===0?100000:102000+12*p;
  const raw=Math.round(base*100)*mult;
  return -Math.floor((raw+49999)/100000)/100;
}
const scaled=(v,q,inv,mx,eff,isInf)=>{const e=isInf?1:eff;
  if(v===0)return 0;
  if(inv?v<0:v>0)return v*q/100*e;
  const d=debuff(q,mx||q>=190,Math.abs(v))*e;
  return v<0?d:-d;
};
const PROT=['пулестойкость','защита от разрыва','защита от взрыва','электрозащита','защита от огня','химзащита','защита от радиации','защита от температуры','защита от биозаражения','защита от пси излучения'];
let CUR;const g=k=>{const i=IDX[k];return i===undefined?0:CUR[i]};
const BASE_REGEN=2.5;
const DERIVED=[
 {key:'скорость бега итог',deps:['скорость передвижения','скорость бега'],f:()=>g('скорость передвижения')+g('скорость бега'),pct:1},
 {key:'лечение',deps:['периодическое лечение','эффективность лечения','регенерация здоровья'],f:()=>g('периодическое лечение')*(1+g('эффективность лечения')/100)+(g('регенерация здоровья')+BASE_REGEN)/5},
 ...PROT.filter(p=>!/радиации|температуры|биозаражения|пси/.test(p)).map(p=>({key:'прив. здоровье: '+p,deps:[p,'живучесть'],f:()=>(100+g(p))*(1+g('живучесть')/100)}))
];
let DB,STATS,IDX={};
const norm=h=>{let s=String(h==null?'':h).trim().toLowerCase();const pct=/_pct$/.test(s);s=s.replace(/_pct$/,'').replace(/[_\-]+/g,' ').trim();return{key:ALIAS[s]||s,pct}};
const lab=k=>DERIVED.some(d=>d.key===k)?k:k.charAt(0).toUpperCase()+k.slice(1)+(STATS.get(k)&&STATS.get(k).pct?' %':'');
function parseSheet(rows){
  if(!rows||!rows.length)return[];
  const hdr=rows[0].map(norm),out=[];
  for(const r of rows.slice(1)){
    const o={meta:{},st:{}};
    hdr.forEach((h,i)=>{
      const v=r[i];
      if(!h.key||h.key.startsWith('столбец'))return;
      if(META.has(h.key)){o.meta[h.key]=v;return}
      const n=typeof v==='number'?v:parseFloat(String(v).replace(',','.'));
      if(v==null||v===''||isNaN(n))return;
      o.st[h.key]=n;
      if(!STATS.has(h.key))STATS.set(h.key,{pct:h.pct});
    });
    if(o.meta['название'])out.push(o);
  }
  return out;
}
function load(get){
  STATS=new Map();
  DB={art:parseSheet(get('артефакт')),armor:parseSheet(get('бронекостюм')),cont:parseSheet(get('контейнер'))};
  IDX={};[...STATS.keys()].forEach((k,i)=>IDX[k]=i);
  init();
}
function statOpts(){
  return '<optgroup label="Итоговые">'+DERIVED.map(d=>`<option value="${esc(d.key)}">${esc(d.key)}</option>`).join('')+'</optgroup><optgroup label="Из таблицы">'+[...STATS.keys()].map(k=>`<option value="${esc(k)}">${esc(lab(k))}</option>`).join('')+'</optgroup>';
}
const OPT={};
function fillSel(id,ev){
  const t=$(id+'Q').value.trim().toLowerCase(),L=OPT[id].filter(x=>String(x[1]).toLowerCase().includes(t));
  $(id).innerHTML=L.length?L.map(x=>`<option value="${x[0]}">${esc(x[1])}</option>`).join(''):'<option value="-1">Ничего не найдено</option>';
  if(ev)refreshBase();
}
function fillArt(){
  const t=$('aq').value.trim().toLowerCase(),have=new Set([...document.querySelectorAll('#arts select[data-a]')].map(s=>+s.dataset.a));
  const L=DB.art.map((o,i)=>[i,o.meta['название']]).filter(x=>!have.has(x[0])&&String(x[1]).toLowerCase().includes(t));
  $('asel').innerHTML=L.length?L.map(x=>`<option value="${x[0]}">${esc(x[1])}</option>`).join(''):'<option value="-1">Ничего не найдено</option>';
}
function addArt(){
  const i=+$('asel').value;if(!(i>=0))return;
  const d=document.createElement('div');d.className='row';
  d.innerHTML=`<span>${esc(DB.art[i].meta['название'])}</span><select data-a="${i}"><option value="req">обязателен</option><option value="ban">запрещён</option></select><button type="button">Удалить</button>`;
  d.querySelector('button').onclick=()=>{d.remove();fillArt()};
  $('arts').append(d);$('aq').value='';fillArt();
}
function baseVec(){
  const arm=DB.armor[+$('armor').value],con=DB.cont[+$('cont').value],B=new Float64Array(STATS.size);
  [arm,con].forEach(o=>{if(o)for(const k in o.st)B[IDX[k]]+=o.st[k]});
  return B;
}
function showArmor(){
  const o=DB.armor[+$('armor').value],el=$('armorStats');
  if(!o){el.textContent='Костюм не выбран.';return}
  const M=[['уровень','Уровень'],['габариты','Габариты'],['вес кг','Вес, кг'],['прочность','Прочность, %']];
  const head=M.filter(([k])=>o.meta[k]!=null&&o.meta[k]!=='').map(([k,l])=>`${l}: ${esc(o.meta[k])}`);
  const st=Object.keys(o.st).filter(k=>o.st[k]).map(k=>`${esc(lab(k))}: ${fmt(o.st[k])}`);
  el.innerHTML=head.concat(st).join('<br>');
}
function refreshBase(){
  showArmor();
  const B=baseVec();CUR=B;const invS=new Set([...document.querySelectorAll('#inv input:checked')].map(e=>e.dataset.i));
  document.querySelectorAll('#tg .row').forEach(r=>{
    const key=r.querySelector('.tk').value,d=DERIVED.find(x=>x.key===key);
    r.querySelector('.tm').placeholder=!d&&invS.has(key)?'нужно ≤':'нужно ≥';
    r.querySelector('.now').textContent='сейчас '+fmt(d?d.f():B[IDX[key]]);
  });
}
function addT(k){
  const d=document.createElement('div');d.className='row';
  d.innerHTML=`<select class="tk">${statOpts()}</select><span class="now"></span><input class="tm" type="number" step="any" placeholder="нужно ≥"><input class="tw" type="number" step="any" value="1" title="Вес в рейтинге"><button class="x" title="Убрать">×</button>`;
  if(k)d.querySelector('.tk').value=k;
  d.querySelector('.x').onclick=()=>d.remove();
  d.querySelector('.tk').onchange=refreshBase;
  $('tg').append(d);refreshBase();
}
function init(){
  OPT.armor=DB.armor.map((o,i)=>[i,o.meta['название']]);OPT.cont=DB.cont.map((o,i)=>[i,`${o.meta['название']} (${o.meta['слотов максимум']||'?'} сл.)`]);$('armorQ').value=$('contQ').value='';fillSel('armor');fillSel('cont');
  
  $('arts').innerHTML='';$('aq').value='';fillArt();
  const ak=new Set();DB.art.forEach(o=>Object.keys(o.st).forEach(k=>ak.add(k)));
  $('infs').innerHTML=[...ak].map(k=>`<label class="chk"><input type="checkbox" data-i="${esc(k)}" ${INF0.test(k)?'checked':''}> ${esc(lab(k))}</label>`).join('');
  $('inv').innerHTML=[...ak].map(k=>`<label class="chk"><input type="checkbox" data-i="${esc(k)}" ${INV0.test(k)?'checked':''}> ${esc(lab(k))}</label>`).join('');
  $('tg').innerHTML='';addT('прив. здоровье: пулестойкость');
  $('stat').textContent=`Загружено: артефактов ${DB.art.length}, бронекостюмов ${DB.armor.length}, контейнеров ${DB.cont.length}, характеристик ${STATS.size}.`;
  $('lo').innerHTML=$('hi').innerHTML=$('msg').innerHTML='';
}
let CTX;
function search(){
  const msg=t=>{$('msg').innerHTML=t?`<div class="warn">${t}</div>`:''};
  msg('');$('lo').innerHTML=$('hi').innerHTML='';
  const arm=DB.armor[+$('armor').value],con=DB.cont[+$('cont').value];
  if(!arm||!con)return msg('Выбери бронекостюм и контейнер.');
  const q=Math.min(190,Math.max(100,+$('q').value||100)),slots=con.meta['слотов максимум']|0,n=STATS.size;
  const lim=$('lim').value===''?10:+$('lim').value,prot=(con.meta['внутренняя защита']||0)/100;
  const vec=o=>{const a=new Float64Array(n);for(const k in o.st)a[IDX[k]]=o.st[k];return a};
  const B0=vec(arm),cv=vec(con);for(let i=0;i<n;i++)B0[i]+=cv[i];
  const effK=(con.meta['эффективность']||100)/100,mx=$('mx').checked,inv=new Set([...document.querySelectorAll('#inv input:checked')].map(e=>e.dataset.i)),infS=new Set([...document.querySelectorAll('#infs input:checked')].map(e=>e.dataset.i));
  const qs=Math.max(.5,+$('qs').value||5),lvls=[];for(let x=100;x<q-1e-9;x+=qs)lvls.push(+x.toFixed(2));lvls.push(q);
  const mk=qq=>DB.art.map(o=>{const a=new Float64Array(n);for(const k in o.st){a[IDX[k]]=scaled(o.st[k],qq,inv.has(k),mx,effK,infS.has(k))}return a});let art=mk(q);
  const sel=[...document.querySelectorAll('#arts select[data-a]')],st=DB.art.map(()=>'auto');sel.forEach(s=>{st[+s.dataset.a]=s.value});
  const req=[],ban=new Set();st.forEach((s,i)=>{if(s==='req')req.push(i);if(s==='ban')ban.add(i)});
  const left=slots-req.length;
  if(left<0)return msg('Обязательных артефактов больше, чем слотов в контейнере.');
  const T0=Float64Array.from(B0);req.forEach(j=>{for(let i=0;i<n;i++)T0[i]+=art[j][i]});
  const infK=[...document.querySelectorAll('#infs input:checked')].map(e=>e.dataset.i).filter(k=>IDX[k]!==undefined),infI=infK.map(k=>IDX[k]),pf=infK.map(k=>NOPROT.has(k)?1:1-prot),lm=infK.map(k=>NOPROT.has(k)?20:lim);
  const tg=[...document.querySelectorAll('#tg .row')].map(r=>{
    const key=r.querySelector('.tk').value,d=DERIVED.find(x=>x.key===key),m=r.querySelector('.tm').value,w=r.querySelector('.tw').value;
    const dir=!d&&inv.has(key)?-1:1,k=infK.indexOf(key);
    const f=d?d.f:k>=0?()=>{const i=infI[k],S=CUR[i]-B0[i];return(S>0?S*pf[k]:S)+B0[i]}:()=>CUR[IDX[key]];
    return{key,d,dir,min:m===''?-dir*Infinity:+m,w:w===''?1:+w,f};
  });
  if(!tg.length)return msg('Добавь хотя бы одну цель.');
  const R=new Set(infK);tg.forEach(t=>(t.d?t.d.deps:[t.key]).forEach(k=>R.add(k)));
  const rk=[...R].filter(k=>IDX[k]!==undefined).map(k=>IDX[k]);
  const cand=[];art.forEach((a,i)=>{if(ban.has(i)||req.includes(i))return;CUR=T0;const b=tg.map(t=>t.f());CUR=Float64Array.from(T0,(v,x)=>v+a[x]);if(tg.some((t,u)=>t.dir*(t.f()-b[u])>1e-9)||infI.some(x=>a[x]<0))cand.push(i)});
  const m=cand.length,rep=$('rep').checked;
  CUR=T0;tg.forEach(t=>{t.b=t.f();t.sc=1});
  tg.forEach(t=>{let mx=0;cand.forEach(j=>{CUR=Float64Array.from(T0,(v,i)=>v+art[j][i]);mx=Math.max(mx,Math.abs(t.f()-t.b))});t.sc=mx*left||1});
  const lo=[],hi=[],CAP=3e6,pick=[];let count=0;
  const cl=(a,b)=>a.s-b.s||a.p.length-b.p.length,ch=(a,b)=>b.s-a.s||a.p.length-b.p.length;
  let cq=q;const ins=(L,s,T,d,c)=>{const it={s,q:cq,k:pick.slice(0,d).join(),p:pick.slice(0,d),T:Float64Array.from(T)},ex=L.findIndex(x=>x.k===it.k);if(ex>=0){if(c(it,L[ex])<0)L[ex]=it}else L.push(it);L.sort(c);if(L.length>3)L.pop()};
  function visit(T,d){
    count++;CUR=T;
    for(let u=0;u<infI.length;u++){const i=infI[u],S=T[i]-B0[i],z=(S>0?S*pf[u]:S)+B0[i];if(z>lm[u])return}
    let s=0;
    for(const t of tg){const v=t.f();if(t.dir>0?v<t.min-1e-9:v>t.min+1e-9)return;s+=t.w*t.dir*(v-t.b)/t.sc}
    if(lo.length<3||s<=lo[2].s)ins(lo,s,T,d,cl);
    if(hi.length<3||s>=hi[2].s)ins(hi,s,T,d,ch);
  }
  const lv=Array.from({length:left+2},()=>new Float64Array(n));
  function rec(d,start){
    visit(lv[d],d);
    if(d===left||count>=CAP)return;
    for(let j=start;j<m;j++){
      const a=art[cand[j]],s=lv[d],t=lv[d+1];
      for(let i=0;i<n;i++)t[i]=s[i]+a[i];
      pick[d]=cand[j];
      rec(d+1,rep?j:j+1);
      if(count>=CAP)return;
    }
  }
  for(const qq of lvls){art=mk(qq);cq=qq;lv[0].set(B0);req.forEach(j=>{for(let i=0;i<n;i++)lv[0][i]+=art[j][i]});rec(0,0);if(lo.length||count>=CAP)break}
  CTX={tg,infK,infI,pf,B0,prot,req,slots,arm,con};
  if(count>=CAP)msg(`Перебор остановлен на ${CAP.toLocaleString('ru')} вариантах: сужай список артефактов или цели.`);
  if(!lo.length)return msg('Нет сборок, которые проходят все ограничения. Снизь минимумы, подними лимит заражения или разреши больше артефактов.');
  $('lo').innerHTML=lo.map((it,i)=>card(it,i,1)).join('');
  $('hi').innerHTML=hi.map((it,i)=>card(it,i,0)).join('');
}
function card(it,i,weak){
  const{tg,infK,infI,pf,B0,prot,req,slots,arm,con}=CTX,all=req.concat(it.p),cnt={};
  all.forEach(j=>cnt[j]=(cnt[j]||0)+1);
  const names=Object.entries(cnt).map(([j,c])=>esc(DB.art[j].meta['название'])+(c>1?' ×'+c:'')).join(', ')||'без артефактов';
  CUR=it.T;
  const tv=tg.map(t=>`<li>${esc(lab(t.key))}: <b>${fmt(t.f())}</b>${isFinite(t.min)?` (${t.dir<0?'максимум':'минимум'} ${t.min})`:''}</li>`).join('');
  const iv=infI.map((x,k)=>{const s=it.T[x]-B0[x],z=(s>0?s*pf[k]:s)+B0[x];return it.T[x]||B0[x]?`<li>Заражение, ${esc(infK[k])}: <b>${fmt(z)}</b></li>`:''}).join('');
  const all2=[...STATS.keys()].map((k,x)=>it.T[x]?`${esc(lab(k))}: ${fmt(it.T[x])}`:'').filter(Boolean).concat(DERIVED.map(d=>`${esc(d.key)}: ${fmt(d.f())}`));
  const w=(arm.meta['вес кг']||0)+(con.meta['вес кг']||0);
  return `<div class="card ${weak?'w':''}"><b>Сборка ${i+1}.</b> ${names}<div class="mut">${badge(it.q,'Качество артефактов: '+fmt(it.q)+'% · '+rar(it.q))} Слотов: ${all.length} из ${slots}. Вес костюма и контейнера: ${fmt(w)} кг.</div><ul>${tv}${iv}</ul><details><summary>Все характеристики</summary><div class="mut">${all2.join('<br>')}</div></details></div>`;
}
$('q').oninput=()=>{const v=+$('q').value||100;$('rar').innerHTML=badge(v,'редкость на максимуме: '+rar(v))};
$('addT').onclick=()=>addT();
$('armor').onchange=$('cont').onchange=refreshBase;
$('armorQ').oninput=()=>fillSel('armor',1);$('contQ').oninput=()=>fillSel('cont',1);
$('aq').oninput=fillArt;$('aaddB').onclick=addArt;$('aq').onkeydown=e=>{if(e.key==='Enter')addArt()};
$('go').onclick=search;
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    if(typeof XLSX==='undefined')throw new Error('библиотека чтения Excel не загрузилась');
    const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
    load(p=>{const nm=wb.SheetNames.find(s=>s.toLowerCase().includes(p));return nm?XLSX.utils.sheet_to_json(wb.Sheets[nm],{header:1,defval:null}):[]});
  }catch(err){$('msg').innerHTML=`<div class="warn">Не удалось прочитать файл: ${esc(err.message)}</div>`}
};
// Вставь адрес проекта и публичный ключ (тот же, что в admin.html). Секретный ключ сюда нельзя.
const SB_URL='https://xurzwopzhyknnyyfhkfp.supabase.co';
const SB_KEY='sb_publishable_Z-4nYm4-BMI7UkuCtgWx3A_Sf1uN3Mk';
const embedded=p=>{const nm=Object.keys(RAW).find(s=>s.toLowerCase().includes(p));return nm?RAW[nm]:[]};
async function fromDB(){
  const sb=window.supabase.createClient(SB_URL,SB_KEY);
  let all=[],from=0;
  for(;;){
    const{data,error}=await sb.from('items').select('kind,data').order('id').range(from,from+999);
    if(error)throw error;
    all=all.concat(data);
    if(data.length<1000)break;
    from+=1000;
  }
  if(!all.length)throw new Error('таблица items пуста');
  const SH={artifact:'артефакт',armor:'бронекостюм',container:'контейнер'},by={};
  for(const k in SH){
    const rs=all.filter(x=>x.kind===k).map(x=>x.data),hd=[];
    rs.forEach(d=>Object.keys(d).forEach(h=>{if(!hd.includes(h))hd.push(h)}));
    by[SH[k]]=[hd,...rs.map(d=>hd.map(h=>d[h]===undefined?null:d[h]))];
  }
  return by;
}
(async()=>{
  try{
    if(SB_URL.startsWith('ВСТАВЬ'))throw new Error('Supabase не настроен');
    const by=await fromDB();
    load(p=>by[p]||[]);
    $('stat').textContent+=' Источник: Supabase.';
  }catch(err){
    load(embedded);
    $('stat').textContent+=' Источник: встроенные данные (Supabase недоступен: '+(err.message||err)+').';
  }
  $('q').oninput();
})();

// Переключатель темы
const root=document.documentElement;
const curTheme=()=>root.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
const paintTheme=()=>{$('theme').textContent=curTheme()==='dark'?'☀️ Светлая тема':'🌙 Тёмная тема'};
try{const t=localStorage.getItem('theme');if(t)root.dataset.theme=t}catch(e){}
$('theme').onclick=()=>{const n=curTheme()==='dark'?'light':'dark';root.dataset.theme=n;try{localStorage.setItem('theme',n)}catch(e){}paintTheme()};
paintTheme();

