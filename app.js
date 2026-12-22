{
const els={};document.querySelectorAll('[id]').forEach(e=>els[e.id]=e);const $=i=>els[i]; // guardados: a janela flutuante tira os elementos do documento
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const pref=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('legt.'+k));localStorage.setItem('legt.'+k,JSON.stringify(v))}catch{return null}};
const main=$('main'), log=$('log'), now=$('now');
const CHROME='Abra este arquivo no Google Chrome do computador, atualizado.', PAIR={sourceLanguage:'en',targetLanguage:'pt'};
const LOCAL=location.protocol==='http:', FORA='Para isso, abra a página pelo arquivo Iniciar.cmd.';
let running=false, rec=null, stream=null, ac=null, meterT=0, quiet=0, startedAt=0, quick=0, netErr=0;
let taken=0, nextFinal=0, interim=[], q=[], busy=false, stick=true, tr=null, making=false, pip=null;
let paused=false, dict=null, mic=null, back2=null, base='', gerando=false, denovo=false, autoT=0;
let conv, sujo=false, atualResp=null;

const say=t=>{$('msg').textContent=t};
const words=t=>t.trim().split(/\s+/).filter(Boolean);
const hhmm=()=>new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const follow=()=>{if(stick)main.scrollTop=main.scrollHeight};
const flash=(b,t)=>{const o=b.dataset.o||=b.textContent;b.textContent=t;setTimeout(()=>b.textContent=o,1800)};
const copiar=async(t,b)=>{try{await (b.ownerDocument.defaultView||window).navigator.clipboard.writeText(t);flash(b,'Copiado')}catch{flash(b,'Não copiou')}};
const el=(tag,props,...filhos)=>{const e=Object.assign(document.createElement(tag),props);e.append(...filhos);return e};

async function api(url,dados){
  const r=await fetch(url,dados===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(dados)});
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error(j?.erro||'O servidor não respondeu.');
  return j;
}

/* conversa atual e rascunho */
const novaConversa=()=>({id:Date.now().toString(36),inicio:new Date().toISOString(),nome:'',resumo:'',contexto:'',falas:[]});
conv=novaConversa();
const paraGravar=()=>({...conv,modo:$('modo').value,perfil:$('perfil').value.trim(),contexto:conv.contexto||$('notes').value,falas:conv.falas.map(({hora,quem,en,pt})=>({hora,quem,en,pt}))});
// rascunho, salvar e descartar passam pela mesma fila, para um rascunho atrasado não reaparecer
let fila=Promise.resolve();
const emOrdem=f=>{const r=fila.then(f);fila=r.catch(()=>{});return r};
function rascunho(){
  if(!LOCAL||!sujo)return;
  emOrdem(()=>sujo&&api('/rascunho',{conversa:paraGravar()})).catch(()=>say('Não consegui guardar o rascunho. O Iniciar.cmd está aberto?'));
}
function mudou(){sujo=true;rascunho()}

/* legendas */
function marca(){
  const L=log.querySelectorAll('.row:not(.eu)'), n=L.length;
  L.forEach((r,i)=>{r.classList.toggle('ult',i>=n-2);r.classList.toggle('penult',i===n-2)});
}
function emIngles(p,en){
  p.textContent='';
  for(const parte of en.split(/(\s+)/))p.append(/\S/.test(parte)?el('span',{textContent:parte}):parte);
}
function addRow(f){
  log.querySelectorAll('.ex').forEach(e=>e.remove());
  const eu=f.quem==='resposta';
  const t=el('time',{textContent:f.hora+(eu?' · você':'')}), p=el('p',{className:'pt',textContent:f.pt||(eu?'':'…')}), e=el('p',{className:'en'});
  emIngles(e,f.en);
  f.el=el('div',{className:eu?'row eu':'row'},t,p,e);f.p=p;f.e=e;
  log.insertBefore(f.el,now);marca();follow();
}
function emit(list){
  const en=list.join(' ').trim();if(!en)return;
  const f={hora:hhmm(),quem:'outra',en,pt:''};
  conv.falas.push(f);addRow(f);q.push(f);mudou();pump();ouviu(en);
}
function mostraConversa(c){
  limpaTela();
  conv={...novaConversa(),...c,falas:c.falas.map(f=>({...f}))};
  if(c.modo)setModo(c.modo);
  $('perfil').value=c.perfil||'';
  conv.falas.forEach(f=>{addRow(f);if(!f.pt&&f.quem==='outra')f.p.textContent=f.en});
}
function limpaTela(){
  log.querySelectorAll('.row').forEach(e=>e.remove());
  q=[];interim=[];taken=0;nextFinal=0;conv=novaConversa();sujo=false;$('pt').value=base='';out('');$('opts').replaceChildren();$('opts').hidden=true;$('palavra').hidden=true;draft();
}

// o tradutor roda dentro do Chrome; na primeira vez ele baixa o pacote inglês-português
async function makeTr(){
  if(tr||making)return;
  if(!('Translator' in self)){say('Este navegador não tem o tradutor embutido. '+CHROME+' Mostrando só o inglês.');return}
  making=true;$('dl').hidden=true;
  try{
    tr=await Translator.create({...PAIR,monitor:m=>m.addEventListener('downloadprogress',e=>{if(e.loaded<1)say(`Baixando o tradutor, só na primeira vez: ${Math.round(e.loaded*100)}%`)})});
    if(running)say('Ouvindo. As legendas aparecem quando alguém falar em inglês.');
    pump();draft();
  }catch(e){$('dl').hidden=false;say('Falta baixar o tradutor. Clique em “Baixar o tradutor”.')}
  making=false;
}
async function pump(){
  if(busy||!tr||!q.length)return;busy=true;
  while(q.length){
    const f=q.shift();
    try{f.pt=(await tr.translate(f.en)).trim();f.p.textContent=f.pt||f.en}
    catch{f.p.textContent=f.en}
    if(conv.falas.includes(f))mudou();
    follow();
  }
  busy=false;
}
// tradução provisória enquanto a pessoa ainda está falando
let drafting=false,last='';
async function draft(){
  const t=interim.slice(taken).join(' ');$('nen').textContent=t;
  if(!t){last='';$('npt').textContent='';return}
  if(drafting||!tr||t===last){follow();return}
  drafting=true;last=t;
  try{const x=await tr.translate(t);if(interim.slice(taken).length)$('npt').textContent=x}catch{}
  drafting=false;follow();
  if(interim.slice(taken).join(' ')!==last)draft();
}

function onResult(ev){
  const R=ev.results;
  while(nextFinal<R.length&&R[nextFinal].isFinal){
    const w=words(R[nextFinal][0].transcript);
    emit(w.slice(taken));taken=Math.max(0,taken-w.length);nextFinal++;
  }
  interim=[];for(let i=nextFinal;i<R.length;i++)interim.push(...words(R[i][0].transcript));
  if(interim.length-taken>40){const c=interim.length-8;emit(interim.slice(taken,c));taken=c}
  draft();
}
function flush(){emit(interim.slice(taken));interim=[];taken=0;nextFinal=0;draft()}

function listen(){
  if(!running||paused)return;
  const me=rec=new SR();me.lang='en-US';me.continuous=true;me.interimResults=true;
  taken=0;nextFinal=0;interim=[];startedAt=Date.now();
  me.onresult=e=>{if(me!==rec)return;quick=netErr=0;if(tr)say('Ouvindo e traduzindo.');onResult(e)};
  me.onerror=e=>{
    if(me!==rec)return;
    if(e.error==='not-allowed'||e.error==='service-not-allowed'){stop();say('O Chrome bloqueou o reconhecimento de voz. '+CHROME)}
    else if(e.error==='language-not-supported'){stop();say(CHROME)}
    else if(e.error==='network'&&++netErr>1)say('O serviço de voz do Chrome não respondeu. Confira a internet, a VPN ou o firewall. Tentando de novo.');
  };
  me.onend=()=>{
    if(me!==rec)return;flush();if(!running||paused)return;
    quick=Date.now()-startedAt<1500?quick+1:0;setTimeout(listen,Math.min(5000,100*2**quick));
  };
  try{me.start(stream.getAudioTracks()[0])}catch{stop();say(CHROME)}
}

const release=()=>{clearInterval(meterT);stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null;ac?.close().catch(()=>{});ac=null;$('meter').firstChild.style.width='0'};
function meter(){
  ac=new AudioContext();const an=ac.createAnalyser();an.fftSize=1024;ac.createMediaStreamSource(stream).connect(an);
  const buf=new Float32Array(1024);quiet=Date.now();let warned=false;
  meterT=setInterval(()=>{
    an.getFloatTimeDomainData(buf);let s=0;for(const x of buf)s+=x*x;const v=Math.sqrt(s/1024);
    $('meter').firstChild.style.width=Math.min(100,v*500)+'%';
    if(v>.0005){quiet=Date.now();warned=false}
    else if(!warned&&Date.now()-quiet>12000){warned=true;say('Nenhum som chegando. Se tem alguém falando, veja “Como usar”.')}
  },100);
}

async function start(){
  if(!SR||!navigator.mediaDevices?.getDisplayMedia){say(CHROME);return}
  $('go').disabled=true;say('Escolha “Tela inteira” e ligue “Compartilhar também o áudio do sistema”.');
  const ask=navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'monitor',frameRate:1},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,suppressLocalAudioPlayback:false},systemAudio:'include',windowAudio:'system',monitorTypeSurfaces:'include',selfBrowserSurface:'exclude'});
  makeTr(); // no mesmo clique, porque baixar o tradutor também exige um clique
  try{stream=await ask}catch(e){$('go').disabled=false;say(e.name==='NotAllowedError'?'Compartilhamento cancelado. Sem ele não dá para ouvir a chamada.':'Não consegui capturar o som: '+e.message);return}
  if(!stream.getAudioTracks().length){release();$('go').disabled=false;say('Veio só a imagem, sem som. Inicie de novo e ligue “Compartilhar também o áudio do sistema”.');return}
  stream.getTracks().forEach(t=>t.onended=()=>{if(running){stop();say('O compartilhamento foi encerrado. Clique em Iniciar para voltar.')}});
  meter();running=true;quick=netErr=0;$('go').disabled=false;$('go').textContent='Parar';$('go').classList.add('on');
  if(tr)say('Ouvindo. As legendas aparecem quando alguém falar em inglês.');
  listen();
}
function stop(){
  flush(); // guarda o que estava sendo dito
  running=false;const r=rec;rec=null;try{r?.stop()}catch{}
  release();$('go').disabled=false;$('go').textContent='Iniciar';$('go').classList.remove('on');say('Parado.');
}
$('go').onclick=()=>running?stop():start();
$('dl').onclick=makeTr;

/* janela flutuante */
const back=()=>{$('info').after($('live'));pip=null;$('float').textContent='Janela flutuante';$('minb').hidden=true;follow()};
const ALTURA=520, ALTURA_MINI=130;
function setMini(v){
  pref('mini',v);$('live').classList.toggle('mini',v);
  $('minb').textContent=v?'+':'–';$('minb').setAttribute('aria-label',v?'Expandir':'Minimizar');
  $('menu').hidden=true;$('menub').setAttribute('aria-expanded',false);
  // o Chrome só deixa redimensionar logo após um clique ou tecla na própria janela
  try{pip?.resizeTo(pip.outerWidth,pip.outerHeight-pip.innerHeight+(v?ALTURA_MINI:ALTURA))}catch{}
  setTimeout(follow,50);
}
$('float').hidden=!('documentPictureInPicture' in window);
$('float').onclick=async()=>{
  if(pip){pip.close();return}
  try{
    pip=await documentPictureInPicture.requestWindow({width:640,height:pref('mini')?ALTURA_MINI:ALTURA});
    document.querySelectorAll('link[rel=stylesheet]').forEach(s=>{const c=s.cloneNode();c.href=s.href;pip.document.head.append(c)});
    pip.document.body.className='pip';
    pip.document.body.append($('live'));$('float').textContent='Trazer de volta';$('minb').hidden=false;
    $('live').classList.toggle('mini',!!pref('mini'));$('minb').textContent=pref('mini')?'+':'–';
    pip.document.addEventListener('keydown',tecla);
    pip.addEventListener('pagehide',back);setTimeout(follow,50);
  }catch{pip=null;say('Não consegui abrir a janela flutuante.')}
};
$('minb').onclick=()=>setMini(!$('live').classList.contains('mini'));
main.onscroll=()=>{stick=main.scrollHeight-main.scrollTop-main.clientHeight<60;$('down').hidden=stick};
$('down').onclick=()=>{stick=true;follow()};

/* resposta: o bloco só aparece quando há o que mostrar */
let ptSeq=0, ptT=0, escondida=null;
const BACK={sourceLanguage:'pt',targetLanguage:'en'};
// aviso=true é uma mensagem do app, e não uma resposta para ler
function out(t,aviso,som=''){
  atualResp=null;escondida=null;$('ver').hidden=true;
  $('som').textContent=som;$('som').hidden=!som;$('eno').textContent=t;$('eno').classList.toggle('hint',!!aviso);
  $('hear').hidden=$('cpen').hidden=$('treinar').hidden=!!aviso;
  $('resp').hidden=!t&&!$('opts').children.length;$('live').classList.toggle('temresp',!!t);
  follow();
}
function resposta(en,pt,som=''){out(en,false,som);atualResp={en,pt,som}}
// entra na conversa só o que você escolheu; trocar de opção antes de a pessoa falar substitui a anterior
function escolheu(){
  if(!atualResp)return;
  const {en,pt}=atualResp, f=conv.falas.at(-1);
  if(f?.escolhida){f.en=en;f.pt=pt;f.p.textContent=pt;emIngles(f.e,en)}
  else{const n={hora:hhmm(),quem:'resposta',en,pt,escolhida:true};conv.falas.push(n);addRow(n)}
  mudou();
}
const getBack=()=>back2||=Translator.create(BACK).catch(e=>{back2=null;throw e});
async function answer(){
  const t=$('pt').value.trim(), n=++ptSeq;
  if(!t){out('');return}
  try{const b=await getBack(), x=await b.translate(t);if(n===ptSeq)resposta(x.trim(),t)}
  catch{if(n===ptSeq)out('Não deu para traduzir. Aperte Enter para tentar de novo.',true)}
}
$('pt').oninput=()=>{base='';clearTimeout(ptT);ptT=setTimeout(answer,400)};
$('pt').onfocus=()=>$('pt').select();
$('bar').onsubmit=e=>{e.preventDefault();clearTimeout(ptT);answer()};
$('cpen').onclick=()=>{if(!atualResp)return;copiar(atualResp.en,$('cpen'));escolheu()};

let voices=[];const S=window.speechSynthesis, loadV=()=>{voices=S.getVoices().filter(v=>/^en[-_]US/i.test(v.lang))};
if(S){loadV();S.onvoiceschanged=loadV}
// a voz sai no fone e voltaria como legenda, então a escuta fica muda enquanto ela fala
const hush=v=>stream?.getAudioTracks().forEach(t=>t.enabled=!v);
function ouvir(){
  if(!S)return;
  if(S.speaking){S.cancel();return}
  if(!atualResp)return;
  const u=new SpeechSynthesisUtterance(atualResp.en);u.lang='en-US';u.rate=.85;
  u.voice=voices.find(v=>/natural/i.test(v.name))||voices.find(v=>/google/i.test(v.name))||voices[0]||null;
  const end=()=>{$('hear').textContent='F3 Ouvir';setTimeout(()=>{if(!S.speaking)hush(false)},400)};
  u.onend=u.onerror=end;hush(true);$('hear').textContent='F3 Parar';S.speak(u);
  escolheu();
}
$('hear').onclick=ouvir;

/* microfone: ditado e treino. Nada do que você fala é gravado */
async function ouveMicrofone(lang,continuo,pronto,falou,fim){
  try{mic||=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch{out('O microfone foi bloqueado. Permita no Chrome ou escreva.',true);return false}
  mic.getTracks().forEach(t=>t.enabled=true);
  paused=true;try{rec?.stop()}catch{}
  await new Promise(r=>setTimeout(r,350));
  const d=dict=new SR();let err='';d.lang=lang;d.continuous=continuo;d.interimResults=true;
  d.onresult=e=>falou([...e.results].map(r=>r[0].transcript.trim()).join(' '));
  d.onerror=e=>{err=e.error};
  d.onend=()=>{
    if(dict!==d)return;
    dict=null;paused=false;mic?.getTracks().forEach(t=>t.enabled=false);
    fim(err);
    if(running){say('Ouvindo.');listen()}
  };
  pronto();
  if(running)say('Legendas em pausa enquanto você fala. Fique no mudo na chamada.');
  try{d.start(mic.getAudioTracks()[0])}catch{d.onend()}
  return true;
}
let abrindoMic=false;
async function dictate(){
  if(dict){dict.stop();return}
  if(abrindoMic)return;abrindoMic=true;$('mic').disabled=true;
  let cancelado=false;
  await ouveMicrofone('pt-BR',true,()=>{
    $('pt').value='';out('');
    $('mic').innerHTML='F2<span> Terminar</span>';$('mic').classList.add('rec');
    dict.cancelar=()=>{cancelado=true;dict.abort()};
  },t=>{$('pt').value=t;$('pt').oninput()},err=>{
    $('mic').innerHTML='F2<span> Ditar</span>';$('mic').classList.remove('rec');
    clearTimeout(ptT);
    if(cancelado){$('pt').value='';ptSeq++;out('')}
    else if($('pt').value)answer();
    else if(err&&err!=='aborted')out(err==='no-speech'?'Não ouvi nada. Tente de novo.':'O ditado falhou. Escreva a ideia.',true);
  });
  abrindoMic=false;$('mic').disabled=false;
}
$('mic').onclick=dictate;

const limpa=w=>w.toLowerCase().replace(/[^a-z0-9']/g,'');
async function treinar(){
  if(dict){dict.stop();return}
  if(!atualResp||abrindoMic)return;abrindoMic=true;
  const alvo=atualResp;let ouvido='';
  await ouveMicrofone('en-US',false,()=>{$('treinar').textContent='Ouvindo…'},t=>{ouvido=t},()=>{
    $('treinar').textContent='Treinar';
    if(atualResp!==alvo)return;
    if(!ouvido){$('som').textContent='Não ouvi nada. Tente de novo.';$('som').hidden=false;return}
    const disse=words(ouvido).map(limpa);let erros=0;
    $('eno').textContent='';
    for(const w of words(alvo.en)){
      const i=disse.indexOf(limpa(w)), ok=!limpa(w)||i>=0;
      if(i>=0)disse.splice(i,1);
      if(!ok)erros++;
      $('eno').append(el('span',{textContent:w,className:ok?'':'erro'}),' ');
    }
    $('som').textContent=erros?`Entendi: “${ouvido}”. Repita as palavras marcadas.`:'Ótimo, entendi todas as palavras.';$('som').hidden=false;
  });
  abrindoMic=false;
}
$('treinar').onclick=treinar;

/* respostas criadas pelo Claude, pelo servidor local */
const NOMES={aula:['Simples','Completa','Expressão nova'],amigos:['Curta','Com detalhe','Devolver a pergunta']};
const PERG=/\b(what|when|where|why|who|whose|which|how)\b|\b(can|could|would|will|do|did|are|have|were|should|may)\s+(you|we|they)\b|\b(tell|walk|show|explain|describe)\b.{0,20}\b(me|us|through)\b|\b(right|thoughts|okay with that)$/i;
function parse(t){
  const L=[];let c=null;
  for(const l of t.split('\n')){const m=/^\W*(EN|SOM|PT|DICA)\W*:\s*(.*)$/.exec(l.trim());if(!m)continue;if(m[1]==='EN'){c={};L.push(c)}if(c)c[m[1]]=m[2]}
  return L;
}
function usar(o,b){
  ptSeq++;clearTimeout(ptT);$('opts').querySelectorAll('button').forEach(x=>x.classList.toggle('sel',x===b));$('pt').value=base=o.PT;
  if(o.DICA){out('Dica: '+o.DICA,true);escondida=o;$('ver').hidden=false}
  else resposta(o.EN,o.PT,o.SOM||'');
}
$('ver').onclick=()=>{const o=escondida;if(o)resposta(o.EN,o.PT,o.SOM||'')};
function mostra(L,ideia,modo,escolhe){
  L.slice(0,3).forEach((o,i)=>{
    let b=$('opts').children[i];
    if(!b){b=el('button',{type:'button',title:ideia?'':NOMES[modo][i]});$('opts').append(b)}
    b.textContent=`${i+1}. ${o.PT}`;b.onclick=()=>{usar(o,b);escolheu()};
    if(i===0&&escolhe)usar(o,b);
  });
  $('opts').hidden=!$('opts').children.length;
}
async function criar(auto){
  if(!LOCAL){out(FORA,true);return}
  if(gerando){denovo=true;return}
  const linhas=conv.falas.slice(-12).map(f=>(f.quem==='resposta'?'Me: ':'Them: ')+f.en);
  const falando=interim.slice(taken).join(' ');if(falando)linhas.push('Them: '+falando);
  const conversa=linhas.join('\n');
  // só vale como ideia o que a pessoa digitou, e não a sugestão que já estava no campo
  const v=$('pt').value.trim(), ideia=v&&v!==base?v:'';
  if(!conversa&&!ideia){out('Ainda não há conversa. Clique em Iniciar ou escreva sua ideia.',true);return}
  const modo=$('modo').value, dica=modo==='aula'&&$('dica').checked;
  gerando=true;denovo=false;$('sug').disabled=true;$('sug').innerHTML='F1<span> Criando…</span>';
  clearTimeout(ptT);const n=++ptSeq;let feito=0;
  if(!auto||!atualResp)out('Criando a resposta…',true);
  try{
    const res=await fetch('/sugerir',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:conv.id,nome:conv.nome,resumo:conv.resumo,perfil:$('perfil').value.trim(),modo,dica,conversa,ideia,contexto:$('notes').value})});
    if(!res.ok)throw 0;
    const rd=res.body.pipeThrough(new TextDecoderStream()).getReader();let t='';
    for(;;){
      const {value,done}=await rd.read();if(value)t+=value;
      const L=parse(done?t:t.slice(0,t.lastIndexOf('\n')+1)).filter(o=>o.EN&&o.PT&&(!dica||o.DICA||done));
      if(L.length>feito){if(!feito)$('opts').replaceChildren();mostra(L,ideia,modo,!feito&&n===ptSeq);feito=L.length}
      if(done)break;
    }
    const e=/^ERRO: (.*)$/m.exec(t);
    if(!feito&&n===ptSeq)out(e?e[1]:'Não veio resposta. Tente de novo.',true);
  }catch{if(n===ptSeq)out('O servidor fechou. Abra o Iniciar.cmd de novo.',true)}
  gerando=false;$('sug').disabled=false;$('sug').innerHTML='F1<span> Criar</span>';
  if(denovo){denovo=false;criar(true)}
}
$('sug').onclick=()=>criar(false);
function ouviu(en){
  if(!LOCAL||!$('auto').checked||!PERG.test(en))return;
  clearTimeout(autoT);
  autoT=setTimeout(()=>{const v=$('pt').value.trim();if(dict||(v&&v!==base)||S?.speaking)return;criar(true)},900);
}
$('corrigir').onclick=async()=>{
  const frase=$('pt').value.trim();
  if(!LOCAL||!frase){out(LOCAL?'Escreva no campo a frase em inglês que quer corrigir.':FORA,true);return}
  clearTimeout(ptT);const n=++ptSeq;$('menu').hidden=true;out('Corrigindo…',true);
  try{
    const r=await api('/corrigir',{frase});
    if(n!==ptSeq)return;
    if(r.erro)out(r.erro,true);else{resposta(r.en,'');$('som').textContent=r.pt||'';$('som').hidden=!r.pt;base=frase}
  }catch(e){if(n===ptSeq)out(e.message,true)}
};

/* palavras */
log.onclick=async e=>{
  const s=e.target.closest('.en span');if(!s)return;
  const palavra=s.textContent.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu,''), frase=s.parentElement.textContent;
  if(!palavra)return;
  $('palavra').hidden=false;
  if(!LOCAL){$('paltxt').textContent=FORA;return}
  $('paltxt').textContent=`${palavra}: procurando…`;
  try{const r=await api('/significado',{palavra,frase});$('paltxt').textContent=r.erro||`${palavra}: ${r.significado} (guardada)`}
  catch(x){$('paltxt').textContent=x.message}
};
$('palx').onclick=()=>$('palavra').hidden=true;

let cartas=[], carta=0;
function mostraCarta(){
  const p=cartas[carta%cartas.length];
  $('cfrente').textContent=p.palavra;$('cfrase').textContent=p.frase;$('cverso').textContent=p.significado;$('cverso').hidden=true;
}
async function listaPalavras(){
  cartas=await api('/palavras');$('card').hidden=true;
  $('pals').replaceChildren(...[...cartas].reverse().map(p=>{
    const x=el('button',{textContent:'Remover'});
    x.onclick=async()=>{await api('/palavras/apagar',p);listaPalavras()};
    return el('li',{},el('span',{textContent:`${p.palavra}: ${p.significado}`}),x);
  }));
  if(!cartas.length)$('pals').append(el('li',{textContent:'Nenhuma palavra ainda. Clique em uma palavra em inglês na legenda.'}));
  $('revisar').disabled=$('anki').disabled=!cartas.length;
}
$('palb').onclick=async()=>{if(!LOCAL){say(FORA);return}try{await listaPalavras();$('pal').showModal()}catch(e){say(e.message)}};
$('revisar').onclick=()=>{cartas=[...cartas].sort(()=>Math.random()-.5);carta=0;$('card').hidden=false;mostraCarta()};
$('cvira').onclick=()=>$('cverso').hidden=false;
$('cprox').onclick=()=>{carta++;mostraCarta()};
$('anki').onclick=()=>{
  const c=t=>t.replace(/[\t\r\n]+/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const tsv='#separator:tab\n#html:true\n'+cartas.map(p=>`${c(p.palavra)}\t${c(p.significado)}<br><i>${c(p.frase)}</i>`).join('\n');
  const a=el('a',{href:URL.createObjectURL(new Blob([tsv],{type:'text/plain'})),download:'palavras-anki.txt'});
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};

/* salvar */
const carregaPerfis=async()=>{try{$('perfis').replaceChildren(...(await api('/perfis')).map(p=>el('option',{value:p})))}catch{}};
let perguntando=null;
// devolve 'salvo', 'descartado' ou 'cancelado'
function perguntar(titulo='Salvar a conversa?'){
  return perguntando||=new Promise(fim=>{
    $('askh').textContent=titulo;$('askp').value=$('perfil').value;$('aske').textContent='';carregaPerfis();
    const acaba=v=>{perguntando=null;$('ask').onclose=null;$('ask').close();fim(v)};
    $('asksim').onclick=async()=>{
      $('perfil').value=$('askp').value;$('asksim').disabled=true;
      try{await salvar();acaba('salvo')}catch(e){$('aske').textContent=e.message}
      $('asksim').disabled=false;
    };
    $('asknao').onclick=async()=>{
      sujo=false;
      try{await emOrdem(()=>api('/rascunho/apagar',{}));acaba('descartado')}catch(e){sujo=true;$('aske').textContent=e.message}
    };
    $('askx').onclick=()=>acaba('cancelado');
    $('ask').onclose=()=>acaba('cancelado');
    $('ask').showModal();
  });
}
async function salvar(){
  // espera as últimas traduções, sem travar se o tradutor não responder
  for(let i=0;i<30&&tr&&(busy||q.length);i++)await new Promise(r=>setTimeout(r,100));
  const r=await emOrdem(()=>api('/conversas/salvar',{conversa:paraGravar()}));
  conv.nome=r.nome;sujo=false;say(`Conversa salva: ${r.nome}`);
}
// verdadeiro se a conversa atual pode ser trocada
async function liberar(){
  if(!LOCAL||!sujo)return true;
  return await perguntar()!=='cancelado';
}
async function nova(){if(await liberar())limpaTela()}
$('nova').onclick=nova;
$('fim').onclick=()=>{if(running)stop();if(!conv.falas.length){say('Parado. Não há conversa para salvar.');return}nova()};
// o Chrome só mostra o aviso padrão; quem fica na página vê a pergunta em seguida
window.addEventListener('beforeunload',e=>{
  if(!LOCAL||!sujo)return;
  e.preventDefault();e.returnValue='';
  setTimeout(async()=>{if(await perguntar()==='descartado')limpaTela()},300);
});

/* histórico */
let aberta=null;
async function listaConversas(){
  try{
    const L=await api('/conversas?q='+encodeURIComponent($('busca').value.trim()));
    $('lista').replaceChildren(...L.map(c=>{
      const b=el('button',{className:'item',textContent:`${c.nome.replace(/\.txt$/i,'')}${c.perfil?' · '+c.perfil:''} (${c.falas} falas)`});
      b.onclick=()=>abre(c.nome);return el('li',{},b);
    }));
    if(!L.length)$('lista').append(el('li',{textContent:'Nenhuma conversa encontrada.'}));
  }catch(e){$('histe').textContent=e.message}
}
async function abre(nome){
  try{
    aberta=await api('/conversa?nome='+encodeURIComponent(nome));
    $('conv').hidden=false;$('histe').textContent='';
    $('cnome').value=nome.replace(/\.txt$/i,'');$('cres').value=aberta.conversa.resumo;$('ctexto').textContent=aberta.texto;
  }catch(e){$('histe').textContent=e.message}
}
const tentar=f=>async()=>{$('histe').textContent='';try{await f()}catch(e){$('histe').textContent=e.message}};
$('histb').onclick=()=>{if(!LOCAL){say(FORA);return}aberta=null;$('conv').hidden=true;$('histe').textContent='';$('busca').value='';listaConversas();$('hist').showModal()};
$('busca').oninput=()=>listaConversas();
$('cren').onclick=tentar(async()=>{
  const antes=aberta.nome, {nome}=await api('/conversas/renomear',{nome:antes,novo:$('cnome').value});
  if(conv.nome===antes)conv.nome=nome;
  await abre(nome);listaConversas();
});
$('cguarda').onclick=tentar(async()=>{
  await api('/conversas/resumo',{nome:aberta.nome,resumo:$('cres').value});
  if(conv.nome===aberta.nome)conv.resumo=$('cres').value;
  await abre(aberta.nome);flash($('cguarda'),'Guardado');
});
$('ccopia').onclick=()=>aberta&&copiar(aberta.texto,$('ccopia'));
let armado=0;
$('capaga').onclick=tentar(async()=>{
  if(Date.now()-armado>2500){armado=Date.now();flash($('capaga'),'Apagar mesmo?');return}
  armado=0;
  await api('/conversas/apagar',{nome:aberta.nome});
  if(conv.nome===aberta.nome)conv.nome='';
  aberta=null;$('conv').hidden=true;listaConversas();
});
$('ccont').onclick=tentar(async()=>{
  const nome=aberta.nome;$('hist').close();
  if(!await liberar())return;
  mostraConversa((await api('/conversa?nome='+encodeURIComponent(nome))).conversa);
  say('Conversa retomada. Ao salvar, o mesmo arquivo é atualizado.');
});

/* modo, contexto e frases prontas */
const FRASES={
  aula:[["What does ___ mean?","O que significa ___?"],["How do I say ___ in English?","Como se diz ___ em inglês?"],["Did I say that right?","Falei certo?"],["Can you give me an example?","Pode dar um exemplo?"],["Could you repeat that, please?","Pode repetir, por favor?"],["Could you speak a little slower, please?","Pode falar mais devagar?"]],
  amigos:[["No way!","Não acredito!"],["What about you?","E você?"],["That's so cool!","Que legal!"],["Sorry, I didn't catch that.","Desculpa, não entendi."],["Let me think for a second.","Deixa eu pensar um segundo."],["Could you type that in the chat?","Pode escrever no chat?"]]
};
const EXEMPLOS={
  aula:'Meu nível de inglês\nTema da aula\nO que quero praticar\nSobre mim: nome, trabalho, cidade, gostos',
  amigos:'Quem são os amigos\nAssuntos que temos em comum\nSobre mim: nome, trabalho, cidade, gostos\nO que aconteceu comigo esses dias'
};
function setModo(m){
  if(!FRASES[m])m='aula';
  $('modo').value=m;pref('modo',m);
  $('notes').value=pref('notes_'+m)||'';$('notes').placeholder=EXEMPLOS[m];
  $('ctxh').textContent=m==='aula'?'Contexto da aula':'Contexto com amigos';
  $('dical').hidden=m!=='aula';
  $('fast').replaceChildren(...FRASES[m].map(([en,pt])=>{
    const b=el('button',{type:'button',textContent:pt});
    b.onclick=()=>{ptSeq++;clearTimeout(ptT);$('pt').value=base=pt;resposta(en,pt);$('menu').hidden=true;$('menub').setAttribute('aria-expanded',false)};
    return b;
  }));
}
$('modo').onchange=()=>{setModo($('modo').value);rascunho()};
$('perfil').onchange=()=>rascunho();
$('notes').oninput=()=>pref('notes_'+$('modo').value,$('notes').value);
$('ctxb').onclick=()=>$('ctx').showModal();
$('help').onclick=()=>$('dlg').showModal();
document.querySelectorAll('[data-fecha]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('menub').onclick=()=>{$('menu').hidden=!$('menu').hidden;$('menub').setAttribute('aria-expanded',!$('menu').hidden);if(!$('menu').hidden&&LOCAL)carregaPerfis()};

function setAuto(v){$('auto').checked=v;$('autob').hidden=!v;pref('auto2',v);if(!v)clearTimeout(autoT)}
$('auto').onchange=()=>setAuto($('auto').checked);
$('autob').onclick=()=>setAuto(false);
$('dica').onchange=()=>pref('dica',$('dica').checked);

/* atalhos */
const ATALHOS={
  F1:()=>criar(false),
  F2:()=>dictate(),
  F3:()=>ouvir(),
  F4:()=>{if(pip)setMini(!$('live').classList.contains('mini'));else say('F4 minimiza a janela flutuante.')},
  F6:()=>setAuto(!$('auto').checked)
};
function tecla(e){
  if(document.querySelector('dialog[open]'))return;
  const semMod=!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey;
  if(semMod&&ATALHOS[e.key]){e.preventDefault();if(!e.repeat)ATALHOS[e.key]();return}
  const n=e.altKey&&!e.ctrlKey&&/^(?:Digit|Numpad)([123])$/.exec(e.code);
  if(n){e.preventDefault();$('opts').children[n[1]-1]?.click();return}
  if(e.key==='Escape'){
    if(dict){e.preventDefault();(dict.cancelar||(()=>dict.abort()))();return}
    if(!$('menu').hidden){$('menu').hidden=true;return}
    ptSeq++;clearTimeout(ptT);$('pt').value=base='';$('opts').replaceChildren();$('opts').hidden=true;out('');
  }
}
document.addEventListener('keydown',tecla);

async function globais(v){
  try{
    const r=await api('/atalhos',{ligado:v});
    if(!r.ok){$('global').checked=false;pref('global',false);say(r.msg);return}
    pref('global',v);
    say(!v?'Atalhos globais desligados.':r.falhas.length?`Atalhos globais ligados, menos ${r.falhas.join(', ')}: outro programa já usa.`:'Atalhos globais ligados.');
  }catch(e){$('global').checked=false;say(e.message)}
}
$('global').onchange=()=>globais($('global').checked);

/* início */
setModo(pref('modo')||'aula');
setAuto(pref('auto2')===true);
$('dica').checked=pref('dica')===true;
new ResizeObserver(follow).observe(main);
if(!SR||!('Translator' in self))say(CHROME);
$('globall').hidden=!LOCAL;
if(LOCAL){
  new EventSource('/eventos').onmessage=e=>{if(!document.querySelector('dialog[open]'))ATALHOS[e.data]?.()};
  if(pref('global')){$('global').checked=true;globais(true)}
  (async()=>{
    try{
      const r=await api('/rascunho');
      // conversa que ficou sem salvar da última vez
      if(r?.falas?.length&&!conv.falas.length){
        mostraConversa(r);sujo=true;
        if(await perguntar('Há uma conversa não salva. Salvar?')==='descartado')limpaTela();
      }
    }catch{}
  })();
  (async()=>{for(let i=0;i<40;i++){try{const e=await api('/estado');if(e.ok)return;if(!/Conectando/.test(e.msg)){out(e.msg,true);return}}catch{return}await new Promise(r=>setTimeout(r,1500))}})();
}
}
