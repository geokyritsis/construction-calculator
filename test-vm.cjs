const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/index.html','utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class El{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.style={};this.value='';this.hidden=false;this._text='';this.id=''}
 set textContent(v){this._text=String(v);this.children=[]}
 get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join('')}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this._text='';this.children=args}
 add(v){this.append(v)}
}
const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new El()]));
function find(el,id){if(el.id===id)return el;for(const child of el.children||[]){const f=find(child,id);if(f)return f}}
const document={getElementById:id=>ids.get(id)||[...ids.values()].map(e=>find(e,id)).find(Boolean),createElement:t=>new El(t),createTextNode:t=>String(t)};
class Option extends El{constructor(t,v){super('option');this.textContent=t;this.value=v}}
const q=[],ctx=vm.createContext({document,Option,URLSearchParams,AbortController,setTimeout,clearTimeout,location:{protocol:'file:'},navigator:{},confirm:()=>true,console,fetch:async url=>{q.push(url);const id=Number(url.match(/MapServer\/(\d+)\/query/)[1]);const row=[28,29].includes(id)?(id===28?{aa:'30156',ArithmosFek:'464',Etos:1988,Teuxos:'Δ'}:null):url.includes('terra.gr')?(id===77?{APOFASH:'30156'}:{FEK:'old'}):({20:{SD_TIMH:.8,SD_KLIMAKOTOS:'ΟΧΙ'},18:{SYNT_KALYPSIS:40},16:{MAX_HEIGHT_M:14,NUM_OROFON:4},17:{ELAX_EMBADO_M2:250,OROS_TYPE:'ΚΑΤΑ ΚΑΝΟΝΑ',FEK:'test'},6:{OT_NUM:'47'}})[id];return {ok:true,json:async()=>({features:row?[{attributes:row}]:[]})}}});
const run=x=>vm.runInContext(x,ctx);
run(js);
(async()=>{
 assert.equal(ids.get('qr').value,'2000');
 assert.equal(ids.get('legalBonus').textContent,'Εκκρεμεί');
 run("p.area=500;p.sd=.8;p.cover=40;calc()");
 assert.equal(ids.get('allowed').textContent,'400 τ.μ.');
 const base=ids.get('qresult').textContent;
 assert.equal(ids.get('scenarioPercent').textContent,'0%');
 assert.equal(ids.get('bonusArea').textContent,'0 τ.μ.');
 assert.equal(ids.get('topBonus').textContent,'0%');
 assert.equal(ids.get('topTotal').textContent,'400 τ.μ.');
 assert.equal(ids.get('bonusBudget').textContent,base);
 assert.match(ids.get('bonusBudget').textContent,/Κέρδος/);
 assert.equal(run("automaticScenario(500,.8,120,'top',250).percent"),7.5);
 run("$('demolishArea').value='120';$('bonusScenario').value='demolition';calc()");
 assert.match(ids.get('demoPotential').textContent,/7,5%.*30 τ.μ./);assert.equal(ids.get('bonusArea').textContent,'30 τ.μ.');
 assert.equal(ids.get('bonusTotal').textContent,'430 τ.μ.');assert.notEqual(ids.get('qresult').textContent,base);assert.equal(ids.get('bonusBudget').textContent,base);
 run("$('energyGoal').value='low';$('bonusScenario').value='energy';calc()");
 assert.equal(ids.get('bonusArea').textContent,'40 τ.μ.');assert.notEqual(ids.get('qresult').textContent,base);assert.equal(ids.get('bonusBudget').textContent,base);
 const metric=(index)=>ids.get('qresult').children[index].children[0].textContent;
 for(const pct of [5,10,15,20,25]){
  assert.ok(html.includes('<option value="'+pct+'">+'+pct+'%</option>'));
  run("$('bonusScenario').value='"+pct+"';$('bonusScenario').onchange()");
  const total=400*(1+pct/100), own=total*.7, cost=(total*2000+200*1100)*1.15*1.1, revenue=own*5500;
  assert.equal(ids.get('topBonus').textContent,pct+'%');
  assert.equal(ids.get('topTotal').textContent,run("fmt("+total+")")+' τ.μ.');
  assert.equal(metric(0),run("fmt("+total+")"));
  assert.equal(metric(1),run("fmt("+total*.3+")"));
  assert.equal(metric(2),run("fmt("+own+")"));
  assert.equal(metric(5),run("euro("+cost+")"));
  assert.equal(metric(6),run("euro("+revenue+")"));
  assert.equal(metric(7),run("euro("+(revenue-cost)+")"));
  assert.equal(metric(8),run("fmt("+((revenue-cost)/cost*100)+")"));
  assert.equal(metric(9),run("euro("+cost/own+")"));
  assert.equal(ids.get('bonusBudget').textContent,base);
  assert.equal(ids.get('legalBonus').textContent,'Εκκρεμεί');
 }
 run("$('qm').value='350';$('bonusScenario').value='25';calc()");
 assert.equal(metric(0),'450');
 run("$('qm').value='';$('bonusScenario').value='auto';calc()");
 assert.equal(ids.get('qresult').textContent,base);
 assert.equal(ids.get('topBonus').textContent,'0%');
 assert.equal(run("parseFek('42Δ/2004')"),'4/2004/42');
 assert.equal(run("parseFek('ΦΕΚ Δ΄ 464/1988')"),'4/1988/464');
 assert.equal(run("parseFek('ΠΡΑΞΗ ΕΦΑΡΜΟΓΗΣ 2004')"),null);
 assert.equal(run("fekIndex.documents['4/2004/42'].status"),'ocr');
 assert.ok(run("fekIndex.documents['4/2024/196'].hits.length")>0);
 assert.equal(run('validRemoteIndex(fekIndex)'),true);
 assert.equal(run('validRemoteIndex({schema:1,generated:new Date().toISOString(),documents:{broken:{status:"text",hits:[]}}})'),false);
 assert.equal(run("bonusDecision({status:'done',layers:[{ok:true,rows:[{FEK:'196Δ/2024'}]}]}).budgetPercent"),0);
 assert.equal(run("bonusDecision({status:'done',layers:[{id:73,ok:true,rows:[]},{id:79,ok:true,rows:[]}]}).label"),'Δεν εντοπίστηκε');
 assert.equal(run("bonusDecision({status:'done',layers:[{id:73,ok:false,rows:[]},{id:79,ok:true,rows:[]}]}).label"),'Μη πλήρης έλεγχος');
 assert.equal(run('coveragePercent(500,250)'),5);assert.equal(run('coveragePercent(501,250)'),8);
 run("p.lat='37.9';p.lon='23.7';$('bonusScenario').value='15';calc()");
 await run("$('lookup').onclick()");
 await new Promise(r=>setImmediate(r));
 assert.equal(q.length,16);assert.equal(ids.get('fekCount').textContent,'1 ΦΕΚ');assert.match(ids.get('fekEvidence').textContent,/464\/Δ\/1988/);assert.equal(ids.get('legalBonus').textContent,'Βρέθηκαν εγγραφές');
 assert.match(ids.get('bonusStatus').textContent,/Ελέγχθηκαν/);
 assert.equal(ids.get('topBonus').textContent,'15%');
 run("$('bonusScenario').value='auto';calc()");
 assert.equal(ids.get('height').value,14);assert.equal(ids.get('floors').value,4);assert.equal(ids.get('minPlot').value,250);assert.equal(ids.get('allowed').textContent,'400 τ.μ.');
 run("p.mode='buy';p.land=200000;calc()");assert.equal(ids.get('landwrap').hidden,false);
 run("p.mode='exchange';calc()");assert.equal(ids.get('landwrap').hidden,true);assert.equal(ids.get('qresult').textContent,base);
 run("$('address').value='Άλλη διεύθυνση';$('address').oninput()");
 assert.equal(ids.get('allowed').textContent,'—');assert.match(ids.get('bonusStatus').textContent,/Αναζήτησε/);
 console.log('PASS: all 5 manual percentages, complete financial metrics, baseline comparison, automatic lookup independence, and mocked GIS + TEE.');
})().catch(e=>{console.error(e);process.exit(1)});
