// 1. Вставь сюда адрес проекта и публичный ключ anon (Project Settings → API). Ключ service_role сюда вставлять нельзя.
const SB_URL='https://xurzwopzhyknnyyfhkfp.supabase.co';
const SB_KEY='sb_publishable_Z-4nYm4-BMI7UkuCtgWx3A_Sf1uN3Mk';

const sb=window.supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KINDS={'артефакт':['artifact','Артефакты'],'бронекостюм':['armor','Бронекостюмы'],'контейнер':['container','Контейнеры']};
const ss=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
const log=t=>{$('log').textContent=t};
let PLAN=null;

function show(which){$('login').hidden=which!=='login';$('panel').hidden=which!=='panel'}

async function enter(){
  const{data:{session}}=await sb.auth.getSession();
  if(!session)return show('login');
  const{data,error}=await sb.from('admins').select('user_id').eq('user_id',session.user.id);
  if(error||!data.length){
    await sb.auth.signOut();
    $('lerr').textContent='У этого аккаунта нет прав администратора.';
    return show('login');
  }
  $('who').textContent=session.user.email;
  show('panel');
}
$('loginB').onclick=async()=>{
  $('lerr').textContent='';
  const{error}=await sb.auth.signInWithPassword({email:$('em').value.trim(),password:$('pw').value});
  if(error){$('lerr').textContent='Не удалось войти: '+error.message;return}
  enter();
};
$('out').onclick=async()=>{await sb.auth.signOut();$('plan').hidden=true;show('login')};

async function existing(){
  let all=[],from=0;
  for(;;){
    const{data,error}=await sb.from('items').select('id,kind,name_key,data').range(from,from+999);
    if(error)throw error;
    all=all.concat(data);
    if(data.length<1000)break;
    from+=1000;
  }
  return all;
}

$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  $('plan').hidden=true;$('warn').textContent='';log('Читаю файл и сверяю с базой…');
  try{
    const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
    const rows=[],warn=[];
    for(const[part,[kind,label]]of Object.entries(KINDS)){
      const nm=wb.SheetNames.find(s=>s.toLowerCase().includes(part));
      if(!nm){warn.push(`Лист «${label}» не найден.`);continue}
      const aoa=XLSX.utils.sheet_to_json(wb.Sheets[nm],{header:1,defval:null});
      const h=(aoa[0]||[]).map(x=>x==null?'':String(x).trim());
      const nameK=h.find(k=>k.toLowerCase()==='название'),idK=h.find(k=>k.toLowerCase()==='id');
      if(!nameK){warn.push(`На листе «${label}» нет столбца «название».`);continue}
      const seen=new Set();
      for(const r of aoa.slice(1)){
        const data={};
        h.forEach((k,i)=>{if(!k||/^столбец/i.test(k))return;const v=r[i];if(v!==null&&v!==undefined&&v!=='')data[k]=v});
        if(!data[nameK])continue;
        const name=String(data[nameK]).trim(),nk=name.toLowerCase();
        if(seen.has(nk)){warn.push(`Повтор в файле: «${name}» (${label}), взята первая строка.`);continue}
        seen.add(nk);
        rows.push({kind,ext_id:idK&&data[idK]!=null?String(data[idK]):null,name,name_key:nk,data});
      }
    }
    const ex=new Map((await existing()).map(x=>[x.kind+'|'+x.name_key,x]));
    PLAN={new:[],same:[],changed:[]};
    for(const r of rows){
      const old=ex.get(r.kind+'|'+r.name_key);
      if(!old)PLAN.new.push(r);
      else if(ss(old.data)===ss(r.data))PLAN.same.push(r);
      else PLAN.changed.push({...r,dbid:old.id});
    }
    $('warn').innerHTML=warn.map(esc).join('<br>');
    $('rows').innerHTML=Object.values(KINDS).map(([k,l])=>{
      const c=a=>a.filter(x=>x.kind===k).length;
      return `<tr><td>${l}</td><td>${c(PLAN.new)}</td><td>${c(PLAN.same)}</td><td>${c(PLAN.changed)}</td></tr>`;
    }).join('');
    const list=(t,a)=>a.length?`<details><summary>${t} (${a.length})</summary><div class="mut">${a.map(x=>esc(x.name)).join(', ')}</div></details>`:'';
    $('det').innerHTML=list('Новые',PLAN.new)+list('Изменённые',PLAN.changed)+list('Уже есть без изменений',PLAN.same);
    $('go').disabled=!rows.length;
    $('plan').hidden=false;log('');
  }catch(err){log('Ошибка: '+(err.message||err))}
};

$('go').onclick=async()=>{
  if(!PLAN)return;
  $('go').disabled=true;
  const ins=PLAN.new,upd=$('upd').checked?PLAN.changed:[];
  try{
    for(let i=0;i<ins.length;i+=200){
      log(`Добавляю: ${Math.min(i+200,ins.length)} из ${ins.length}…`);
      const{error}=await sb.from('items').insert(ins.slice(i,i+200));
      if(error)throw error;
    }
    for(let i=0;i<upd.length;i++){
      log(`Обновляю: ${i+1} из ${upd.length}…`);
      const r=upd[i],{error}=await sb.from('items').update({ext_id:r.ext_id,name:r.name,data:r.data,updated_at:new Date().toISOString()}).eq('id',r.dbid);
      if(error)throw error;
    }
    log(`Готово. Добавлено: ${ins.length}, обновлено: ${upd.length}, пропущено без изменений: ${PLAN.same.length}${$('upd').checked?'':', изменённых пропущено: '+PLAN.changed.length}.`);
    $('plan').hidden=true;PLAN=null;$('file').value='';
  }catch(err){log('Ошибка записи: '+(err.message||err));$('go').disabled=false}
};

sb.auth.onAuthStateChange((ev)=>{if(ev==='SIGNED_OUT')show('login')});
enter();
