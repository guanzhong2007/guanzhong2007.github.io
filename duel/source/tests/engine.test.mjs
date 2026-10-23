import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Game } from '../engine.mjs';
const history=JSON.parse(fs.readFileSync(new URL('../data/history.json',import.meta.url))).stocks;
function setup() { const g=new Game(history);const p=g.addPlayer(0),q=g.addPlayer(1);g.start(100000,false);return {g,p,q}; }
function give(g,p,type) {const c=g.card(type);p.hand.push(c);return c.id;}
test('historical source yields valid OHLC for all 1500 candles',()=>{assert.equal(history.length,3);for(const s of history){assert.equal(s.candles.length,500);for(const c of s.candles){assert.ok(c.low<=Math.min(c.open,c.close));assert.ok(c.high>=Math.max(c.open,c.close));assert.ok(c.low>0);}}});
test('buy and sell conserve marked net assets and reject overspending',()=>{const {g,p}=setup();const price=g.stocks[0].price;g.action(p.id,{type:'trade',side:'buy',stock:0,quantity:100,quote:price});assert.equal(p.holdings[0],100);assert.ok(Math.abs(g.value(p)-60000)<.02);assert.throws(()=>g.action(p.id,{type:'trade',side:'buy',stock:0,quantity:1000000,quote:price}),/现金不足/);g.action(p.id,{type:'trade',side:'sell',stock:0,quantity:100,quote:price});assert.equal(p.cash,60000);assert.throws(()=>g.action(p.id,{type:'trade',side:'sell',stock:0,quantity:1,quote:price}),/持仓不足/);});
test('invalid quantities rejected; omitted or stale quotes trade at current price',()=>{const {g,p}=setup();for(const quantity of [-1,1.5,0,NaN])assert.throws(()=>g.action(p.id,{type:'trade',side:'buy',stock:0,quantity,quote:g.stocks[0].price}));const price=g.stocks[0].price;g.action(p.id,{type:'trade',side:'buy',stock:0,quantity:1,quote:1});assert.equal(p.cash,Math.round((60000-price)*100)/100);g.action(p.id,{type:'trade',side:'sell',stock:0,quantity:1});assert.equal(p.cash,60000);});
test('automatically appends one random card every 40s, retaining existing hand order',()=>{const {g,p,q}=setup();const initial=p.hand.map(c=>c.id);assert.equal(p.hand.length,3);assert.equal(p.draft.length,0);g.tick(139999);assert.equal(p.hand.length,3);g.tick(140000);assert.equal(p.hand.length,4);assert.equal(q.hand.length,4);assert.deepEqual(p.hand.slice(0,3).map(c=>c.id),initial);assert.equal(p.draft.length,0);assert.ok(g.view(p.id).cardDefs[p.hand[3].type]);g.tick(140001);assert.equal(p.hand.length,4);g.tick(180000);assert.equal(p.hand.length,5);});
test('full hand skips draws without replacing cards or banking missed draws',()=>{const {g,p}=setup();g.tick(140000);g.tick(180000);g.tick(220000);assert.equal(p.hand.length,6);const full=p.hand.map(c=>c.id);g.tick(260000);assert.deepEqual(p.hand.map(c=>c.id),full);const card=p.hand.find(c=>c.type==='lift');g.action(p.id,{type:'play',cardId:card.id,stock:0});g.tick(260001);assert.equal(p.hand.length,5);g.tick(300000);assert.equal(p.hand.length,6);assert.deepEqual(p.hand.slice(0,5).map(c=>c.id),full.filter(id=>id!==card.id));});
test('forced buy has two-second warning and can be exempted',()=>{const {g,p,q}=setup();const buy=p.hand.find(c=>c.type==='buy');g.action(p.id,{type:'play',cardId:buy.id,stock:0,target:q.id});assert.equal(q.cash,60000);assert.equal(g.attacks[0].due,102000);g.tick(101000);g.action(q.id,{type:'resist',attackId:g.attacks[0].id});g.tick(102100);assert.equal(q.cash,60000);assert.equal(q.hand.some(c=>c.type==='exempt'),false);assert.equal(g.attacks.length,0);});
test('unresisted forced buy executes at live quote without debt',()=>{const {g,p,q}=setup();g.action(p.id,{type:'play',cardId:p.hand.find(c=>c.type==='buy').id,stock:0,target:q.id});g.tick(102000);assert.ok(q.holdings[0]>0);assert.equal(q.holdings[0],Math.floor(30000/g.stocks[0].price));assert.ok(q.cash>=30000&&q.cash<30000+g.stocks[0].price+.01);assert.ok(Math.abs(g.value(q)-60000)<.02);});
test('freeze restricts purchases, sale remains possible, cleanse restores',()=>{const {g,p,q}=setup();q.holdings[0]=10;g.action(p.id,{type:'play',cardId:give(g,p,'freeze'),stock:0,target:q.id});g.tick(102000);assert.equal(g.available(q),30000);assert.throws(()=>g.trade(q,0,'buy',Math.ceil(40000/g.stocks[0].price),g.stocks[0].price),/现金不足/);g.trade(q,0,'sell',5,g.stocks[0].price);assert.equal(q.holdings[0],5);g.action(q.id,{type:'play',cardId:give(g,q,'cleanse'),stock:0});assert.equal(g.available(q),q.cash);});
test('fake quote affects only target, true quote used to trade',()=>{const {g,p,q}=setup();g.action(p.id,{type:'play',cardId:give(g,p,'illusion'),stock:0,target:q.id});g.tick(102000);assert.ok(g.view(q.id).stocks[0].price>g.view(p.id).stocks[0].price);const trueQuote=g.view(q.id).stocks[0].actualPrice;g.trade(q,0,'buy',1,trueQuote);assert.equal(q.cash,Math.round((60000-trueQuote)*100)/100);});
test('scans do not reveal opponents through default state and use cooldown',()=>{const {g,p,q}=setup();assert.equal(g.view(p.id).players[1].cash,undefined);assert.equal(g.view(p.id).players[1].holdings,undefined);g.action(p.id,{type:'scan',target:q.id});assert.equal(p.scan.cash,60000);q.cash=50000;assert.equal(p.scan.cash,60000);assert.throws(()=>g.action(p.id,{type:'scan',target:q.id}),/冷却/);});
test('shield is single use',()=>{const {g,p,q}=setup();g.action(q.id,{type:'play',cardId:q.hand.find(c=>c.type==='exempt').id,stock:0});g.action(p.id,{type:'play',cardId:give(g,p,'freeze'),stock:0,target:q.id});g.tick(102000);assert.equal(q.freezeUntil,0);assert.equal(q.shieldUntil,0);});
test('no card lost on invalid target and lock prevents unavailable shares',()=>{const {g,p,q}=setup();const card=g.card('sell');p.hand.push(card);assert.throws(()=>g.action(p.id,{type:'play',cardId:card.id,stock:0,target:q.id}));assert.ok(p.hand.some(c=>c.id===card.id));q.holdings[0]=10;g.action(p.id,{type:'play',cardId:give(g,p,'lock'),stock:0,target:q.id});g.tick(102000);assert.throws(()=>g.trade(q,0,'sell',6,g.stocks[0].price),/持仓不足/);g.trade(q,0,'sell',5,g.stocks[0].price);});
test('end stops trades and pending attacks',()=>{const {g,p}=setup();g.tick(580000);assert.equal(g.state,'ended');assert.throws(()=>g.action(p.id,{type:'trade',side:'buy',stock:0,quantity:1,quote:g.stocks[0].price}),/交易时间/);});
test('eight minute bot match stays finite and obeys holdings and hand bounds',()=>{const g=new Game(history);g.addPlayer(0);g.start(100000,true);for(let t=100250;t<=580000;t+=250)g.tick(t);assert.equal(g.state,'ended');for(const p of g.players){assert.ok(p.cash>=0&&Number.isFinite(p.cash));assert.ok(p.hand.length<=6);assert.ok(p.holdings.every(n=>Number.isInteger(n)&&n>=0));}for(const s of g.stocks)for(const c of s.candles){assert.ok(c.high>=c.open&&c.high>=c.close&&c.low<=c.open&&c.low<=c.close);}});

test('K-line adds one candle every ten seconds',()=>{const {g}=setup();g.tick(100250);const count=g.stocks[0].candles.length;g.tick(109999);assert.equal(g.stocks[0].candles.length,count);g.tick(110000);assert.equal(g.stocks[0].candles.length,count+1);});

test('quick buy uses live available cash; quick sell uses unlocked current stock only',()=>{
 const {g,p}=setup();g.stocks[0].price=100;p.frozen=20000;p.freezeUntil=g.now+8000;
 g.action(p.id,{type:'trade',side:'buy',stock:0,fraction:.5});assert.equal(p.holdings[0],200);assert.equal(p.cash,40000);
 g.stocks[0].price=125;g.action(p.id,{type:'trade',side:'buy',stock:0,fraction:1});assert.equal(p.holdings[0],360);assert.equal(p.cash,20000);
 p.holdings[1]=7;p.locks[0]=101;p.lockUntil=g.now+6000;
 g.action(p.id,{type:'trade',side:'sell',stock:0,fraction:.5});assert.equal(p.holdings[0],231);
 g.action(p.id,{type:'trade',side:'sell',stock:0,fraction:1});assert.equal(p.holdings[0],101);assert.equal(p.holdings[1],7);
 assert.throws(()=>g.action(p.id,{type:'trade',side:'sell',stock:0,fraction:1}),/可卖持仓/);
 assert.throws(()=>g.action(p.id,{type:'trade',side:'buy',stock:0,fraction:.75}),/参数无效/);
});

test('stronger lift and drop show six percent intervention with slower decay',()=>{
 const {g,p,q}=setup();const control=setup().g;g.tick(100250);control.tick(100250);
 g.action(p.id,{type:'play',cardId:p.hand.find(c=>c.type==='lift').id,stock:0});
 g.action(q.id,{type:'play',cardId:give(g,q,'drop'),stock:1});
 g.tick(101000);control.tick(101000);
 assert.ok(g.stocks[0].price/control.stocks[0].price>1.055);assert.ok(g.stocks[1].price/control.stocks[1].price<.945);
 g.tick(108250);assert.ok(g.stocks[0].pressure>.035);assert.ok(g.stocks[1].pressure<-.035);
});
test('stock holdings in player state update after forced buys and sells',()=>{
 const {g,p,q}=setup();g.action(p.id,{type:'play',cardId:p.hand.find(c=>c.type==='buy').id,stock:2,target:q.id});g.tick(102000);
 const bought=g.view(q.id).me.holdings[2];assert.ok(bought>0);assert.equal(g.view(q.id).me.holdings[0],0);
 g.action(p.id,{type:'play',cardId:give(g,p,'sell'),stock:2,target:q.id});g.tick(104000);
 assert.equal(g.view(q.id).me.holdings[2],bought-Math.max(1,Math.floor(bought*.2)));
});

test('market price and candle stay fixed between one-second boundaries',()=>{
 const {g}=setup();g.tick(100250);const price=g.stocks[0].price;const candle={...g.stocks[0].candles.at(-1)};
 for(const t of [100500,100750,100999]){g.tick(t);assert.equal(g.stocks[0].price,price);assert.deepEqual(g.stocks[0].candles.at(-1),candle);}
 g.tick(101000);assert.notEqual(g.stocks[0].price,price);const nextPrice=g.stocks[0].price;
 g.tick(101750);assert.equal(g.stocks[0].price,nextPrice);
 assert.equal(g.view(g.players[0].id).candleMs,10000);assert.equal(g.view(g.players[0].id).marketRefreshMs,1000);
});
test('bots wait fifteen to twenty-five seconds between active decisions',()=>{
 const g=new Game(history);g.addPlayer(0);g.start(100000,true);const bots=g.players.filter(p=>p.bot);
 for(const p of bots){assert.ok(p.nextBot>=115000&&p.nextBot<125000);}
 g.tick(114999);assert.ok(bots.every(p=>p.cash===60000&&p.holdings.every(n=>n===0)));
 for(const p of bots){g.now=p.nextBot;const at=g.now;g.bot(p);assert.ok(p.nextBot>=at+15000&&p.nextBot<at+25000);}
});

test('discard cannot free hand slots; playing a card can',()=>{
 const {g,p}=setup();p.hand.push(g.card('lift'),g.card('exempt'),g.card('cleanse'));const id=p.hand.find(c=>c.type==='lift').id;
 assert.throws(()=>g.action(p.id,{type:'discard',cardId:id}),/未知操作/);assert.equal(p.hand.length,6);
 g.tick(140000);assert.equal(p.hand.length,6);
 g.action(p.id,{type:'play',cardId:id,stock:0});assert.equal(p.hand.length,5);g.tick(180000);assert.equal(p.hand.length,6);
});

test('manual picking is unavailable and bots receive no opening bonus draw',()=>{const {g,p}=setup();assert.throws(()=>g.action(p.id,{type:'pick',cardId:'old-choice'}),/未知操作/);const h=new Game(history),human=h.addPlayer(0);h.start(100000,true);assert.ok(h.players.every(player=>player.hand.length===3));h.tick(100001);assert.ok(h.players.every(player=>player.hand.length===3));assert.equal(human.draft.length,0);});

test('forced buy uses half available cash and leaves bought shares freely sellable',()=>{
 const {g,p,q}=setup();q.cash=40000;q.frozen=10000;q.freezeUntil=110000;
 g.action(p.id,{type:'play',cardId:p.hand.find(c=>c.type==='buy').id,stock:0,target:q.id});g.tick(102000);
 const bought=Math.floor(15000/g.stocks[0].price);assert.equal(q.holdings[0],bought);assert.equal(q.locks[0],0);
 g.action(q.id,{type:'trade',side:'sell',stock:0,quantity:bought});assert.equal(q.holdings[0],0);assert.equal(q.cash,40000);
});


test('immediate full self freeze protects against a pending forced buy and rejects own forced trades',()=>{
 const {g,p,q}=setup();g.action(p.id,{type:'play',cardId:p.hand.find(c=>c.type==='buy').id,stock:0,target:q.id});
 g.tick(101000);g.action(q.id,{type:'play',cardId:give(g,q,'freeze'),stock:0,target:q.id});assert.equal(g.available(q),0);assert.equal(q.freezeUntil,109000);
 assert.equal(g.attacks.length,1);g.tick(102000);assert.equal(q.holdings[0],0);assert.equal(q.cash,60000);
 const buy=q.hand.find(c=>c.type==='buy');assert.throws(()=>g.action(q.id,{type:'play',cardId:buy.id,stock:0,target:q.id}),/对手/);assert.ok(q.hand.includes(buy));
 const sell=give(g,q,'sell');assert.throws(()=>g.action(q.id,{type:'play',cardId:sell,stock:0,target:q.id}),/对手/);
});
test('self freeze keeps sales and shields but freezes sale proceeds; expiry or cleanse releases cash',()=>{
 const {g,p,q}=setup();q.holdings[0]=100;g.action(q.id,{type:'play',cardId:q.hand.find(c=>c.type==='exempt').id,stock:0});
 g.action(q.id,{type:'play',cardId:give(g,q,'freeze'),stock:0,target:q.id});assert.equal(q.frozen,60000);assert.ok(q.shieldUntil>g.now);assert.equal(g.attacks.length,0);
 q.shieldUntil=0;g.action(p.id,{type:'play',cardId:give(g,p,'sell'),stock:0,target:q.id});g.tick(102000);assert.equal(q.holdings[0],80);assert.equal(g.available(q),0);
 assert.throws(()=>g.action(q.id,{type:'trade',side:'buy',stock:0,quantity:1}),/现金不足/);
 g.tick(108000);assert.equal(g.available(q),q.cash);
 g.action(q.id,{type:'play',cardId:give(g,q,'freeze'),stock:0,target:q.id});g.action(q.id,{type:'play',cardId:give(g,q,'cleanse'),stock:0});assert.equal(g.available(q),q.cash);
});
