const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const base='https://www.brandonstlewisdesign.shop';
const events=[];
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
async function mockOutbound(req){
 const u=new URL(req.url), body=req.method==='GET'?null:await req.text();
 if(u.hostname==='api.resend.com'&&u.pathname==='/emails'&&req.method==='POST'){
  assert.equal(req.headers.get('authorization'),'Bearer fixture-mail');
  const payload=JSON.parse(body); assert.equal(payload.reply_to,'fixture@example.invalid');
  assert.ok(payload.html.includes('Synthetic project')); events.push('mail');
  return response({id:'mock-mail'});
 }
 if(u.hostname==='mpyxxnkcynoljmgfdmur.supabase.co'&&u.pathname==='/functions/v1/bsd-reviews'){
  const action=u.searchParams.get('action');events.push('review:'+req.method+':'+(action||'public'));
  if(req.method==='GET')return response({reviews:[{id:'fixture',review:'Synthetic review'}]});
  if(action==='login')return response({ok:true,token:'mock-owner-token'});
  if(action==='logout')return response({ok:true});
  if(req.method==='DELETE'){assert.equal(req.headers.get('x-bsd-session'),'mock-owner-token');return response({ok:true});}
  return response({ok:true});
 }
 if(u.hostname==='api-m.sandbox.paypal.com'){
  if(u.pathname==='/v1/oauth2/token'){events.push('paypal-token');return response({access_token:'fixture-token'});}
  if(u.pathname==='/v2/checkout/orders'){
   const parsed=JSON.parse(body);assert.equal(parsed.purchase_units[0].amount.value,'95.00');events.push('paypal-create');
   return response({id:'MOCK-ORDER-123'});
  }
  if(u.pathname==='/v2/checkout/orders/MOCK-ORDER-123/capture'){events.push('paypal-capture');return response({id:'MOCK-ORDER-123',status:'COMPLETED'});}
 }
 throw Error('Unexpected outgoing URL blocked: '+u.hostname+u.pathname);
}
const options={
 name:'bsd-proof',modules:true,scriptPath:resolve('workers-proof/bundle.mjs'),
 compatibilityDate:'2026-12-24',compatibilityFlags:['nodejs_compat'],
 assets:{directory:resolve('dist'),binding:'ASSETS',routerConfig:{has_user_worker:true},run_worker_first:['/api/*','/home'],assetConfig:{html_handling:'auto-trailing-slash',not_found_handling:'404-page'}},
 outboundService:mockOutbound,
 bindings:{RESEND_API_KEY:'fixture-mail',BSD_EMAIL_TO:'sink@example.invalid',BSD_EMAIL_FROM:'BSD fixture <sender@example.invalid>'},
};
async function run(enablePayments){
 const cfg=convertV4MiniflareOptions({...options,bindings:{...options.bindings,...(enablePayments?{PAYPAL_CLIENT_ID:'fixture-client',PAYPAL_CLIENT_SECRET:'fixture-secret',PAYPAL_ENV:'sandbox'}:{})}});
 cfg.telemetry={enabled:false};cfg.cf=false;
 const mf=new Miniflare(cfg);
 try {
 const request=(path,init={})=>mf.dispatchFetch(base+path,init);
 if(!enablePayments){
  const pages=(await import(resolve('site-pages.mjs'))).pages;
  for(const {path,title} of Object.values(pages)){
    const r=await request(path);assert.equal(r.status,200,path);
    const html=await r.text(); assert.ok(html.includes(title.replaceAll('&','&amp;'))||html.includes(title),title);
    assert.ok(html.includes('rel="canonical" href="'+base+path+'"'),path+' canonical');
    assert.equal(r.headers.get('x-content-type-options'),'nosniff',path);
    assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  }
  {const h=await request('/home');if(h.status!==200)console.log((await h.text()).slice(0,1500));assert.equal(h.status,200);}
  assert.equal((await request('/robots.txt')).status,200);
  const sitemap=await request('/sitemap.xml');assert.equal(sitemap.status,200);assert.match(await sitemap.text(),/brandonstlewisdesign.shop\/contact/);
  const missing=await request('/not-a-real-bsd-route');assert.equal(missing.status,404);assert.match(await missing.text(),/404|not found/i);
  const unknown=await request('/api/does-not-exist');assert.equal(unknown.status,404);
  const asset=await request('/assets/bsd-premium-logo.png');assert.equal(asset.status,200);assert.match(asset.headers.get('cache-control'),/immutable/);
  console.log('PASS: eight static routes, /home, sitemap, 404, API 404 and static headers');
  const quote={name:'Mock customer',email:'fixture@example.invalid',business:'Synthetic business',service:'Website Development',budget:'100',timeline:'Soon',message:'Synthetic project'};
  const post=(path,data,origin=base)=>request(path,{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.12'},body:JSON.stringify(data)});
  let r=await post('/api/contact',quote,'https://outside.invalid');assert.equal(r.status,403);
  r=await post('/api/contact',{});assert.equal(r.status,400);
  r=await post('/api/contact',quote);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,emailConfigured:true});assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(events.filter(e=>e==='mail').length,1);
  r=await request('/api/review');assert.equal(r.status,200);assert.equal((await r.json()).reviews.length,1);
  r=await post('/api/review?action=login',{email:'fixture@example.invalid',password:'fixture'});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
  const cookie=r.headers.get('set-cookie');assert.match(cookie,/Secure; SameSite=Strict/);assert.match(cookie,/HttpOnly/);
  r=await request('/api/review',{method:'DELETE',headers:{origin:base,'content-type':'application/json',cookie:'bsd_review_session=mock-owner-token'},body:'{"id":"fixture"}'});assert.equal(r.status,200);
  r=await post('/api/review?action=logout',{});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Max-Age=0/);
  r=await request('/api/paypal-config');assert.equal(r.status,200);assert.equal((await r.json()).enabled,false);
  console.log('PASS: real contact validation and mocked mail, review read and cookie workflow, PayPal disabled');
 }else{
  const post=(path,body)=>request(path,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(body)});
  let r=await request('/api/paypal-config');assert.equal(r.status,200);assert.equal((await r.json()).enabled,true);
  r=await post('/api/create-paypal-order',{packageId:'starter'});assert.equal(r.status,200);assert.equal((await r.json()).id,'MOCK-ORDER-123');
  r=await post('/api/capture-paypal-order',{orderId:'MOCK-ORDER-123'});assert.equal(r.status,200);assert.equal((await r.json()).ok,true);
  assert.equal(events.filter(e=>e==='paypal-create').length,1);assert.equal(events.filter(e=>e==='paypal-capture').length,1);
  console.log('PASS: mock sandbox PayPal create and capture (no real transaction)');
 }
 }finally{await mf.dispose();}
}
(async()=>{await run(false);await run(true);console.log('PASS: all outgoing requests intercepted; no deployment, DNS or real provider activity');})().catch(e=>{console.error(e);process.exitCode=1});
