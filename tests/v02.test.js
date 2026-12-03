const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core');
const alg=require('../courses/algebra.json'),cpp=require('../courses/cpp20.json');
const q=alg.questions.find(q=>q.id==='alg-maps-01');
function attempt(i,rating,question=q){
  return {id:String(i).padStart(3,'0'),qid:question.id,course:alg.id,topic:question.topic,type:question.type,mode:'topic',at:i,seconds:4,rating};
}
test('direct links and last 20 scored attempts from v1',()=>{
  const score=(xs,id=q.conceptIds[0])=>C.mastery(alg,xs,id);
  assert.equal(score([]).score,null);
  assert.equal(score([{...attempt(1,0),rating:null}]).score,null);
  for(const [rating,expected] of [[0,-1],[1,0],[2,1],[3,1]]){
    const xs=Array.from({length:20},(_,i)=>attempt(i,rating));
    assert.equal(score(xs.slice(0,1)).history.length,1);
    assert.equal(score(xs).history.length,20);
    assert.equal(score(xs).score,expected);
    assert.equal(score(xs,q.conceptIds[1]).score,expected);
    assert.equal(score(xs,'alg-map').score,null);
  }
  const xs=Array.from({length:21},(_,i)=>attempt(i,i%2?0:3)).reverse();
  assert.equal(score(xs).score,0);
  assert.deepEqual(score(xs).history.map(a=>a.at),xs.slice(0,20).map(a=>a.at));
  const tied=xs.map(a=>({...a,at:1})).reverse();
  assert.deepEqual(score(tied).history.map(a=>a.id),xs.slice(0,20).map(a=>a.id));
  const second=alg.questions.find(x=>x.id!==q.id&&x.conceptIds.includes(q.conceptIds[0]));
  const weighted={...alg,questions:[{...q,weight:3},{...second,weight:undefined}]};
  assert.equal(C.mastery(weighted,[{...attempt(1,1),k:0.5},attempt(2,0,second)],q.conceptIds[0]).score,0.125);
});
test('old backups, studied marks and scheduling remain independent',()=>{
  const old={version:1,attempts:[attempt(0,3)],settings:{length:15,theme:'dark',course:'algebra'}};
  const key=JSON.stringify(['algebra','maps']);
  const marked={...old,studied:{[key]:{at:4,checked:true}}};
  const removed={...old,studied:{[key]:{at:5,checked:false}}};
  const merged=C.mergeProgress(C.mergeProgress(C.normalize(old),removed),marked);
  assert.equal(merged.studied[key].checked,false);
  assert.deepEqual(merged.settings,old.settings);
  assert.deepEqual(merged.attempts,old.attempts);
  assert.equal(C.summarize(merged.attempts).get(q.id).interval,7*C.DAY);
});
test('graph references, cycles and direct assignment of all original questions',()=>{
  C.validateCourse(alg);
  assert.ok(alg.questions.every(q=>q.weight===1&&q.conceptIds.length));
  assert.ok(alg.graph.nodes.some(n=>!alg.questions.some(q=>q.conceptIds.includes(n.id))));
  for(const edge of [alg.graph.edges[0],{...alg.graph.edges[0],to:'absent'},{...alg.graph.edges[0],to:alg.graph.edges[0].from}]){
    assert.throws(()=>C.validateCourse({...alg,graph:{...alg.graph,edges:[...alg.graph.edges,edge]}}));
  }
});
test('C++ collections, grading and shared history',()=>{
  C.validateCourse(cpp);
  assert.equal(cpp.questions.length,392);
  assert.deepEqual(cpp.collections.map(t=>C.collection(cpp,t.id).questions.length),[357,195,322,15,20]);
  assert.deepEqual(['open','true_false','multiple_select'].map(f=>cpp.questions.filter(q=>q.format===f).length),[340,38,14]);
  const string=C.collection(cpp,'String'),big=C.collection(cpp,'BigInteger');
  assert.ok(string.questions.every(q=>big.questions.includes(q)));
  const question=string.questions[0];
  const a={...attempt(0,0,question),course:cpp.id};
  assert.equal(C.getQueue(big,[a],'review',{},10,C.DAY)[0].id,question.id);
  for(const q of cpp.questions.filter(q=>q.options)){
    for(let mask=0;mask<2**q.options.length;mask++){
      const selected=q.options.filter((_,i)=>mask&(1<<i)).map(o=>o.id);
      const exact=selected.length===q.correct.length&&q.correct.every(id=>selected.includes(id));
      assert.equal(C.grade(q,selected).rating===3,exact,q.id);
    }
  }
});
