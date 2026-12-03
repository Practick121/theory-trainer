/* Pure, UI-independent scheduling, validation and reporting. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TrainerCore=api;})(globalThis,function(){
'use strict';
const DAY=86400000, MIN=60000;
const TYPES={definition:'Определение',theorem:'Формулировка теоремы',truefalse:'Верно / неверно',counterexample:'Контрпример',proof:'Идея доказательства',relation:'Связь понятий',multi:'Несколько верных утверждений'};
const VERSION='0.2.0';
const CONTENT_TYPES={...TYPES,comparison:'Сравнение',explanation:'Объяснение',standard_guarantee:'Гарантии стандарта',code_analysis:'Анализ кода',design:'Проектирование',concept_connection:'Связь понятий'};
const format=q=>q.format||({multi:'multiple_select',truefalse:'true_false'}[q.type]||'open');
const courseTypes=c=>Object.fromEntries(Object.entries(CONTENT_TYPES).filter(([key])=>c.questions.some(q=>q.type===key)));
const DIFFICULTY={1:'Базовый',2:'Средний',3:'Продвинутый'};
const RATINGS=[{label:'Не вспомнил',desc:'10 мин',class:'bad'},{label:'Частично',desc:'1 день',class:'partial'},{label:'Верно, с трудом',desc:'3 дня',class:'good'},{label:'Уверенно',desc:'7 дней',class:'easy'}];
const MODES={blitz:'Блиц',review:'Повторение',topic:'По темам'};
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fresh=()=>({version:1,attempts:[],studied:{},settings:{theme:'system',length:10,course:'algebra'},savedAt:0});
const validAttempt=a=>isObj(a)&&typeof a.id==='string'&&typeof a.qid==='string'&&typeof a.course==='string'&&typeof a.topic==='string'&&Object.hasOwn(CONTENT_TYPES,a.type)&&Object.hasOwn(MODES,a.mode)&&(a.k===undefined||Number.isFinite(a.k)&&Math.abs(a.k)<=1)&&Number.isInteger(a.rating)&&a.rating>=0&&a.rating<=3&&Number.isFinite(a.at)&&a.at>=0&&Number.isFinite(a.seconds)&&a.seconds>=0&&a.seconds<=7200&&(a.answer===undefined||typeof a.answer==='string'&&a.answer.length<=10000)&&(a.selected===undefined||Array.isArray(a.selected)&&a.selected.every(s=>typeof s==='string'));
function normalize(data){if(!isObj(data)||data.version!==1||!Array.isArray(data.attempts)||!data.attempts.every(validAttempt))throw Error('Неверный формат файла прогресса.');const seen=new Set();const attempts=data.attempts.filter(a=>!seen.has(a.id)&&seen.add(a.id)).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));const s=isObj(data.settings)?data.settings:{};return {version:1,attempts,studied:mergeMarks({},data.studied),settings:{theme:['system','light','dark'].includes(s.theme)?s.theme:'system',length:[5,10,15,20,30].includes(s.length)?s.length:10,course:typeof s.course==='string'?s.course:'algebra'},savedAt:Number.isFinite(data.savedAt)?data.savedAt:0};}
function mergeProgress(current,incoming){const x=normalize(incoming);return normalize({...current,studied:mergeMarks(current.studied,x.studied),attempts:[...current.attempts,...x.attempts],savedAt:Date.now()});}
function nextInterval(previous,rating){const p=previous?.interval||0; if(rating===0)return 10*MIN; if(rating===1)return DAY; if(rating===2)return Math.min(90*DAY,Math.max(3*DAY,p*1.7));return Math.min(180*DAY,Math.max(7*DAY,p*2.5));}
function summarize(attempts){const map=new Map();for(const a of [...attempts].sort((x,y)=>x.at-y.at||x.id.localeCompare(y.id))){const prev=map.get(a.qid);const interval=nextInterval(prev,a.rating);map.set(a.qid,{interval,due:a.at+interval,last:a.at,rating:a.rating,count:(prev?.count||0)+1,success:(prev?.success||0)+(a.rating>=2?1:0),lapses:(prev?.lapses||0)+(a.rating===0?1:0)});}return map;}
function questionState(q,map,now=Date.now()){const x=map.get(q.id);return !x?'new':x.due<=now?'due':x.rating<2?'weak':'scheduled';}
function filterQuestions(course,filters={}){const topics=filters.topics;const types=filters.types;const levels=filters.levels;return course.questions.filter(q=>(!topics||topics.includes(q.topic))&&(!types||types.includes(q.type))&&(!levels||levels.includes(q.difficulty)));}
function getQueue(course,attempts,mode,filters={},length=10,now=Date.now(),rng=Math.random){const map=summarize(attempts);let candidates=filterQuestions(course,filters);if(mode==='review')candidates=candidates.filter(q=>map.has(q.id)&&map.get(q.id).due<=now);const weakByTopic=new Map(),weakByConcept=new Map();for(const q of course.questions){const h=map.get(q.id);if(!h)continue;for(const [bucket,key] of [[weakByTopic,q.topic],[weakByConcept,q.concept]]){const a=bucket.get(key)||{n:0,weak:0};a.n++;a.weak+=h.rating<2?1:0;bucket.set(key,a);}}const weakness=(bucket,key)=>{const x=bucket.get(key);return x?x.weak/x.n:0;};const weight=q=>{const s=map.get(q.id);const boost=1+.5*weakness(weakByTopic,q.topic)+.4*weakness(weakByConcept,q.concept);if(!s)return 3.2*boost;return boost*(s.due<=now?3:1)*(s.rating<2?2.6:s.rating===2?1.3:0.8)*(s.last>now-5*MIN?.25:1);};return candidates.map(q=>({q,key:mode==='review'?(map.get(q.id).due-now)/DAY+(rng()*.02):(-Math.log(Math.max(1e-12,rng()))/weight(q))})).sort((a,b)=>a.key-b.key).slice(0,length).map(x=>x.q);}
function grade(q,selected){if(!q.correct||!Array.isArray(selected))throw Error('Оценка недоступна');const a=new Set(selected),b=new Set(q.correct);let hits=0,wrong=0;for(const i of a)b.has(i)?hits++:wrong++;const exact=hits===b.size&&wrong===0;return {exact,rating:exact?3:format(q)==='multiple_select'&&hits>0&&hits>wrong?1:0,hits,wrong,missed:b.size-hits};}
function metrics(course,attempts,now=Date.now()){const ids=new Set(course.questions.map(q=>q.id));const relevant=attempts.filter(a=>ids.has(a.qid));const map=summarize(relevant);const group=qs=>{const tried=qs.filter(q=>map.has(q.id));return {total:qs.length,seen:tried.length,stable:tried.filter(q=>map.get(q.id).rating>=2).length,due:tried.filter(q=>map.get(q.id).due<=now).length,weak:tried.filter(q=>map.get(q.id).rating<2).length};};return {...group(course.questions),attempts:relevant.length,seconds:relevant.reduce((s,a)=>s+a.seconds,0),success:relevant.filter(a=>a.rating>=2).length,topics:course.topics.map(t=>({...t,...group(course.questions.filter(q=>q.topic===t.id))})),types:Object.keys(courseTypes(course)).map(t=>({id:t,title:CONTENT_TYPES[t],...group(course.questions.filter(q=>q.type===t))})),map};}
function mergeMarks(left,right){
  const marks=Object.create(null);
  for(const [key,value] of [...Object.entries(left||{}),...Object.entries(right||{})]){
    if(typeof value?.checked!=='boolean'||!Number.isFinite(value.at)) continue;
    if(!marks[key]||value.at>=marks[key].at) marks[key]=value;
  }
  return marks;
}
function collection(course,id){
  if(!course.collections?.length)return course;
  const selected=course.collections.find(c=>c.id===id)||course.collections[0];
  const questions=course.questions.filter(q=>q.collections.includes(selected.id));
  const topics=new Set(questions.map(q=>q.topic));
  return {...course,questions,topics:course.topics.filter(t=>topics.has(t.id))};
}
function mastery(course,attempts,id){
  const questions=course.questions.filter(q=>q.conceptIds?.includes(id));
  const weights=new Map(questions.map(q=>[q.id,q.weight??1]));
  const history=attempts.filter(a=>a.course===course.id&&weights.has(a.qid)&&Number.isInteger(a.rating)&&a.rating>=0&&a.rating<=3)
    .sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id)).slice(0,20);
  let total=0, weighted=0;
  for(const a of history){
    const w=weights.get(a.qid);
    total+=w;
    weighted+=w*(a.k??[-1,0,1,1][a.rating]);
  }
  return {questions,history,score:total?weighted/total:null};
}
function graphLevels(graph){
  const ranks=new Map(), incoming=new Map(graph.nodes.map(n=>[n.id,[]]));
  const visiting=new Set();
  for(const edge of graph.edges) incoming.get(edge.to).push(edge.from);
  function visit(id){
    if(visiting.has(id))throw Error('Цикл учебных зависимостей');
    if(ranks.has(id))return ranks.get(id);
    visiting.add(id);
    const rank=Math.max(-1,...incoming.get(id).map(visit))+1;
    visiting.delete(id);
    ranks.set(id,rank);
    return rank;
  }
  for(const node of graph.nodes)visit(node.id);
  return ranks;
}
function validateCourse(c){
  function check(condition,message){if(!condition)throw Error(message);}
  const string=x=>typeof x==='string'&&x.trim().length>0;
  const unique=ids=>ids.every(string)&&new Set(ids).size===ids.length;
  check(isObj(c)&&string(c.id)&&string(c.title)&&Array.isArray(c.topics)&&Array.isArray(c.questions)&&c.questions.length,'Некорректный курс');
  check(unique(c.topics.map(t=>t.id))&&c.topics.every(t=>string(t.title)),'Некорректные темы');
  check(unique(c.questions.map(q=>q.id)),'Дубли идентификаторов вопросов');
  const topics=new Set(c.topics.map(t=>t.id));
  let nodes=new Set();
  if(c.graph){
    const {nodes:ns,edges}=c.graph;
    check(Array.isArray(ns)&&Array.isArray(edges)&&unique(ns.map(n=>n.id))&&ns.every(n=>[n.title,n.description,n.theory].every(string)&&(n.aliases===undefined||Array.isArray(n.aliases)&&n.aliases.every(string))),'Некорректные понятия');
    nodes=new Set(ns.map(n=>n.id));
    const pairs=new Set();
    for(const e of edges){
      const key=JSON.stringify([e.from,e.to]);
      check(e.type==='learning'&&nodes.has(e.from)&&nodes.has(e.to)&&!pairs.has(key),'Некорректная связь');
      pairs.add(key);
    }
    graphLevels(c.graph);
  }
  const sets=c.collections||[];
  check(Array.isArray(sets)&&unique(sets.map(t=>t.id))&&sets.every(t=>string(t.title)),'Некорректные подборки');
  for(const q of c.questions){
    const message='Некорректный вопрос: '+q.id;
    check(topics.has(q.topic)&&Object.hasOwn(CONTENT_TYPES,q.type)&&Object.hasOwn(DIFFICULTY,q.difficulty)&&[q.prompt,q.answer,q.concept,q.source?.ref].every(string),message);
    check(q.weight===undefined||Number.isFinite(q.weight)&&q.weight>0,message);
    if(q.conceptIds!==undefined)check(Array.isArray(q.conceptIds)&&unique(q.conceptIds)&&q.conceptIds.every(id=>nodes.has(id)),message);
    if(sets.length)check(Array.isArray(q.collections)&&q.collections.every(id=>sets.some(t=>t.id===id)),message);
    if(q.criteria!==undefined)check(Array.isArray(q.criteria)&&q.criteria.every(string),message);
    const f=format(q);
    check(['open','true_false','multiple_select'].includes(f),message);
    if(f==='open'){check(q.options===undefined&&q.correct===undefined,message);continue;}
    check(Array.isArray(q.options)&&unique(q.options.map(o=>o.id))&&q.options.every(o=>string(o.text))&&Array.isArray(q.correct)&&unique(q.correct)&&q.correct.length>0&&q.correct.every(id=>q.options.some(o=>o.id===id)),message);
    check(f==='true_false'?q.options.length===2&&q.correct.length===1:q.options.length>=2,message);
  }
  return c;
}
return {VERSION,CONTENT_TYPES,format,courseTypes,collection,mastery,graphLevels,DAY,MIN,TYPES,DIFFICULTY,RATINGS,MODES,fresh,normalize,mergeProgress,nextInterval,summarize,questionState,filterQuestions,getQueue,grade,metrics,validateCourse};});
