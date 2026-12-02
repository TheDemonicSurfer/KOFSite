// Run against a disposable PostgreSQL database after `npm run build`:
// STORE_TEST_DATABASE_URL=... node tests/store-flow.mjs
// The real Stripe SDK serializes requests and verifies signatures. Only its
// remote HTTP transport is replaced; no Stripe credentials or charges are used.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import Stripe from 'stripe';
const dbUrl = process.env.STORE_TEST_DATABASE_URL;
if (!dbUrl) throw new Error('Use an isolated database: set STORE_TEST_DATABASE_URL before running this test.');
const key = `sk_test_${randomBytes(24).toString('hex')}`;
const secret = `whsec_${randomBytes(24).toString('hex')}`;
const stripe = new Stripe(key);
const sku = 'KOF-ER-001';
const sessions = new Map();
let price, priceCreates = 0, sessionCreates = 0, firstParams;
const failures = [];
const mock = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    let raw = ''; for await (const chunk of req) raw += chunk;
    const params = new URLSearchParams(raw); const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/v1/prices' && req.method === 'GET') {
      assert.equal(u.searchParams.get('lookup_keys[0]'), 'kof_archive_eternal_rivals_usd_800_v1');
      return res.end(JSON.stringify({object:'list',data:price?[price]:[],has_more:false}));
    }
    if (u.pathname === '/v1/prices' && req.method === 'POST') {
      assert.equal(params.get('unit_amount'),'800');assert.equal(params.get('currency'),'usd');
      assert.equal(params.get('product_data[name]'),'Eternal Rivals — Digital Art Print');assert.equal(params.get('product_data[metadata][sku]'),sku);
      assert.ok(req.headers['idempotency-key']);priceCreates++;
      price={id:'price_test_edition',object:'price',active:true,livemode:false,type:'one_time',unit_amount:800,currency:'usd',metadata:{sku}};
      return res.end(JSON.stringify(price));
    }
    if (u.pathname === '/v1/checkout/sessions' && req.method==='POST') {
      assert.equal(params.get('mode'),'payment');assert.equal(params.get('line_items[0][price]'),price.id);assert.equal(params.get('line_items[0][quantity]'),'1');
      assert.equal(params.get('allowed_payment_method_types[0]'),'card');assert.ok(req.headers['idempotency-key']);
      const id=`cs_test_${randomBytes(18).toString('hex')}`,orderId=params.get('client_reference_id');
      assert.equal(params.get('metadata[order_id]'),orderId);assert.equal(params.get('metadata[sku]'),sku);
      assert.ok(params.get('success_url').endsWith(`/store/receipt/${orderId}?session_id={CHECKOUT_SESSION_ID}`));assert.ok(params.get('cancel_url').endsWith('/store?checkout=cancelled'));
      const session={id,object:'checkout.session',livemode:false,url:`https://checkout.stripe.com/c/pay/${id}`,status:'open',payment_status:'unpaid',mode:'payment',currency:'usd',amount_total:800,client_reference_id:orderId,metadata:{order_id:orderId,sku,store:'kof-archive'},line_items:{data:[{quantity:1,price}],has_more:false}};
      sessions.set(id,session);sessionCreates++;firstParams??=params;return res.end(JSON.stringify(session));
    }
    const id=u.pathname.split('/').at(-1);
    if (req.method==='GET' && sessions.has(id)) return res.end(JSON.stringify(sessions.get(id)));
    throw new Error(`Unexpected Stripe operation: ${req.method} ${u.pathname}`);
  } catch(e) {failures.push(e.message);res.statusCode=400;res.end(JSON.stringify({error:{message:e.message}}));}
});
await new Promise(r=>mock.listen(0,'127.0.0.1',r));
const server = createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
const origin=`http://127.0.0.1:${port}`;
const app = spawn(process.execPath,['--require',resolve('tests/helpers/store-mock-transport.cjs'),'.next/standalone/server.js'],{env:{...process.env,NODE_ENV:'production',PORT:String(port),HOSTNAME:'127.0.0.1',DATABASE_URL:dbUrl,STORE_BASE_URL:origin,STRIPE_SECRET_KEY:key,STRIPE_WEBHOOK_SECRET:secret,KOF_TEST_STRIPE_PORT:String(mock.address().port)},stdio:['ignore','pipe','pipe']});
let output='';app.stdout.on('data',chunk=>{output=(output+chunk).slice(-6000)});app.stderr.on('data',chunk=>{output=(output+chunk).slice(-6000)});
const stop=()=>{app.kill('SIGTERM');mock.closeAllConnections();mock.close();};
const payload = id=>({sku,quantity:1,mode:'stripe',requestId:id});
const post=(value,cookie)=>fetch(origin+'/api/store/checkout',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{cookie}:{})},body:JSON.stringify(value)});
const get=(path,cookie)=>fetch(origin+path,{headers:cookie?{cookie}:{}});
async function webhook(session,valid=true,type='checkout.session.completed') {
  const body=JSON.stringify({id:`evt_${randomUUID()}`,object:'event',type,livemode:false,data:{object:session}});
  const sig=stripe.webhooks.generateTestHeaderString({payload:body,secret:valid?secret:'not-the-test-secret'});
  return fetch(origin+'/api/store/webhook',{method:'POST',headers:{'stripe-signature':sig,'Content-Type':'application/json'},body});
}
try {
  for(let i=0;i<70;i++){try{if((await get('/api/store/catalog')).ok) break;}catch{} await delay(200);}
  assert.equal((await (await get('/api/store/catalog')).json()).mode,'stripe');
  const id=randomUUID();const body=payload(id);
  assert.equal((await post({...body,unitAmount:1})).status,400);assert.equal((await post({...body,quantity:3})).status,400);assert.equal((await post({...body,mode:'demo'})).status,409);
  const started=await post(body);const result=await started.json();assert.equal(started.status,201,JSON.stringify(result));
  assert.ok(result.url.startsWith('https://checkout.stripe.com/'));const cookie=started.headers.get('set-cookie').split(';')[0];
  const session=[...sessions.values()][0];assert.equal((await (await post(body,cookie)).json()).url,result.url);assert.equal(sessionCreates,1);assert.equal(priceCreates,1);
  const download=`/api/store/download/${id}`;
  assert.equal((await get(download,cookie)).status,404);assert.equal((await webhook(session,false)).status,400);
  assert.equal((await webhook(session)).status,200);assert.equal((await get(download,cookie)).status,404);
  session.status='complete';session.payment_status='paid';session.amount_total=1;
  await webhook(session);assert.equal((await get(download,cookie)).status,404);
  session.amount_total=800;const wrongLine=session.line_items.data[0].price;session.line_items.data[0].price={id:'price_different'};
  await webhook(session);assert.equal((await get(download,cookie)).status,404);session.line_items.data[0].price=wrongLine;
  assert.deepEqual(await Promise.all([webhook(session),webhook(session)].map(async r=>(await r).status)),[200,200]);
  const delivered=await get(download,cookie);assert.equal(delivered.status,200);assert.deepEqual(Buffer.from(await delivered.arrayBuffer()),await readFile('store-assets/eternal-rivals-300dpi.jpg'));
  assert.equal((await get(download)).status,404);const receipt=await get(`/store/receipt/${id}`,cookie);assert.match(await receipt.text(),/PRINT UNLOCKED/);
  // A second order exercises return-page fulfillment even if the webhook is delayed.
  const id2=randomUUID();assert.equal((await post(payload(id2),cookie)).status,201);assert.equal(priceCreates,1);const second=[...sessions.values()][1];
  await get(`/store/receipt/${id2}?session_id=${session.id}`,cookie);assert.equal((await get(`/api/store/download/${id2}`,cookie)).status,404);
  second.status='complete';second.payment_status='paid';await get(`/store/receipt/${id2}?session_id=${second.id}`,cookie);assert.equal((await get(`/api/store/download/${id2}`,cookie)).status,200);
  const id3=randomUUID();await post(payload(id3),cookie);const third=[...sessions.values()][2];third.status='expired';await webhook(third,true,'checkout.session.expired');assert.equal((await post(payload(id3),cookie)).status,409);assert.equal((await get(`/api/store/download/${id3}`,cookie)).status,404);
  assert.equal((await get('/store?checkout=cancelled')).status,200);assert.deepEqual(failures,[]);
  console.log('PASS: Stripe SDK product/price provisioning, hosted checkout, return URLs, authoritative pricing, idempotent retries, signed webhooks, payment/line-item checks, return-page reconciliation, expired sessions, private downloads.');
  console.log('Stripe network calls were simulated. No real Stripe account, payment or card information was used.');
} catch(e) {console.error(output);console.error(failures);throw e;} finally {const closed=once(app,'exit').catch(()=>{});stop();await Promise.race([closed,delay(2000)]);}
