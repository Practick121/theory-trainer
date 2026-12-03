/* The scroll container supplies touch panning. Mouse drag uses the same scroll position. */
function showKnowledgeGraph({course,attempts,render,esc,math,report}){
  const graph=course.graph, byId=new Map(graph.nodes.map(n=>[n.id,n]));
  const layout=new dagre.graphlib.Graph().setGraph({rankdir:'TB',ranksep:50,nodesep:24,marginx:16,marginy:12}).setDefaultEdgeLabel(()=>({}));
  for(const node of graph.nodes)layout.setNode(node.id,{width:188,height:56});
  for(const edge of graph.edges)layout.setEdge(edge.from,edge.to);
  dagre.layout(layout);
  const {width,height}=layout.graph();
  const stat=new Map(graph.nodes.map(n=>[n.id,TrainerCore.mastery(course,attempts,n.id)]));
  render(`<h1>Граф знаний</h1><p class="muted">Стрелка ведёт от знакомого понятия к тому, которое оно помогает понять.</p>
    <div class="graph-tools"><label>Найти понятие <input type="search" id="concept-search" autocomplete="off"></label>
    <button id="zoom-out" aria-label="Уменьшить">−</button><button id="zoom-in" aria-label="Увеличить">+</button><button id="graph-reset">Общий вид</button></div>
    <div id="matches"></div><div class="graph-view" tabindex="0" aria-label="Карта понятий"><div class="graph-plane"></div></div>
    <p class="footnote">Серый — пока нет ответов. Шкала от красного через жёлтый к зелёному показывает качество последних ответов. Чем больше попыток из 20, тем насыщеннее цвет.</p><section id="node-card"></section>`,{focus:true});
  const view=document.querySelector('.graph-view'), plane=view.firstElementChild, card=document.querySelector('#node-card');
  let chosen=null, zoom=1;
  const related=id=>graph.edges.filter(e=>e.from===id||e.to===id);
  function paint(){
    const neighbors=new Set(related(chosen).flatMap(e=>[e.from,e.to]));
    const lines=graph.edges.map(e=>{
      const path=layout.edge(e.from,e.to).points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
      return `<path class="${chosen?(e.from===chosen||e.to===chosen?'linked':'dim'):''}" d="${path}" marker-end="url(#arrow)"/>`;
    }).join('');
    const buttons=graph.nodes.map(n=>{
      const {x,y}=layout.node(n.id),{score,history}=stat.get(n.id);
      const color=score===null?'var(--border)':`hsl(${(score+1)*60} 74% var(--node-lightness) / ${0.18+0.69*history.length/20})`;
      return `<button data-node="${esc(n.id)}" aria-pressed="${n.id===chosen}" class="graph-node ${chosen&&!neighbors.has(n.id)&&n.id!==chosen?'dim':''}" style="left:${x-94}px;top:${y-28}px;--node-color:${color}">${esc(n.title)}</button>`;
    }).join('');
    plane.style.width=width*zoom+'px';plane.style.height=height*zoom+'px';
    plane.innerHTML=`<div class="graph-world" style="width:${width}px;height:${height}px;transform:scale(${zoom})"><svg aria-hidden="true" width="${width}" height="${height}"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><polygon points="0,0 6,3 0,6" fill="var(--muted)"/></marker></defs>${lines}</svg>${buttons}</div>`;
  }
  function center(x,y){view.scrollTo(x*zoom-view.clientWidth/2,y*zoom-view.clientHeight/2);}
  function scale(next){
    const x=(view.scrollLeft+view.clientWidth/2)/zoom,y=(view.scrollTop+view.clientHeight/2)/zoom;
    zoom=Math.max(0.12,Math.min(2,next));paint();center(x,y);
  }
  function select(id){
    const node=byId.get(id);if(!node)return;
    chosen=id;zoom=Math.max(zoom,0.83);paint();const p=layout.node(id);center(p.x,p.y);
    const {questions,history,score}=stat.get(id);
    const links=(dir,title)=>{
      const edges=related(id).filter(e=>e[dir]===id);
      return edges.length?`<h3>${title}</h3>${edges.map(e=>{
        const target=byId.get(e.from===id?e.to:e.from);
        return `<div class="relation"><button data-node="${esc(target.id)}">${esc(target.title)}</button> ${report('edge',{from:e.from,to:e.to})}</div>`;
      }).join('')}`:'';
    };
    window.MathJax?.typesetClear?.([card]);
    card.innerHTML=`<article class="panel section"><div class="row"><h2>${esc(node.title)}</h2>${report('concept',{concept:id})}</div>
      <p>${math(node.description)}</p><h3>Теоретический минимум</h3><p>${math(node.theory)}</p>
      ${links('to','Предшествующие понятия')}${links('from','Зависимые понятия')}
      <h3>Вопросы · ${questions.length}</h3>${questions.map(q=>`<details><summary>${math(q.prompt)}</summary><p>${math(q.answer)}</p></details>`).join('')||'Это понятие пока не проверяется тренажёром.'}
      <h3>Последние ответы · ${history.length}/20</h3>${score===null?'Статистика пока отсутствует.':`Показатель освоенности S = ${score.toLocaleString('ru-RU',{maximumFractionDigits:2})}<ol>${history.map(a=>`<li>${esc(new Date(a.at).toLocaleString('ru-RU'))} · ${TrainerCore.RATINGS[a.rating].label}<br>${math(questions.find(q=>q.id===a.qid).prompt)}</li>`).join('')}</ol>`}</article>`;
    window.MathJax?.typesetPromise?.([card]).catch(()=>{});
    document.querySelector('#matches').replaceChildren();
    card.scrollIntoView({block:'nearest'});
  }
  const main=view.closest('main');
  main.querySelector('#zoom-in').onclick=()=>scale(zoom*1.25);
  main.querySelector('#zoom-out').onclick=()=>scale(zoom/1.25);
  function reset(){chosen=null;zoom=Math.min(1,view.clientWidth/width,view.clientHeight/height);window.MathJax?.typesetClear?.([card]);card.replaceChildren();paint();view.scrollTo(0,0);}
  main.querySelector('#graph-reset').onclick=()=>{main.querySelector('#concept-search').value='';main.querySelector('#matches').replaceChildren();reset();};
  const search=main.querySelector('#concept-search');
  search.oninput=()=>{
    const query=search.value.trim().toLocaleLowerCase();
    const matches=graph.nodes.filter(n=>[n.title,...(n.aliases||[])].some(s=>s.toLocaleLowerCase().includes(query)));
    main.querySelector('#matches').innerHTML=query?(matches.map(n=>`<button data-node="${esc(n.id)}">${esc(n.title)}</button>`).join(' ')||'Понятие не найдено.'):'';
  };
  for(const el of [plane,card,main.querySelector('#matches')])el.onclick=e=>{const b=e.target.closest('[data-node]');if(b)select(b.dataset.node);};
  let drag;
  view.onpointerdown=e=>{if(e.pointerType==='mouse'&&e.button===0&&!e.target.closest('button')){drag=[e.clientX,e.clientY,view.scrollLeft,view.scrollTop];view.setPointerCapture(e.pointerId);}};
  view.onpointermove=e=>{if(drag)view.scrollTo(drag[2]+drag[0]-e.clientX,drag[3]+drag[1]-e.clientY);};
  view.onlostpointercapture=()=>{drag=null;};
  paint();center(width/2,0);
}
