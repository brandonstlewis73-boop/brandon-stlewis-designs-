const {test}=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/contact');
let ip=0;
async function call(body, headers={}, method='POST') {
  const res={headers:{},setHeader(k,v){this.headers[k]=v},end(raw){this.data=JSON.parse(raw)}};
  await handler({method,body,headers:{'x-forwarded-for':'192.0.2.'+(++ip),...headers}},res);
  return res;
}
test('cross-origin browser post is rejected before contacting mail', async()=>{
  const r=await call({},{origin:'https://untrusted.example'});
  assert.equal(r.statusCode,403);
  assert.equal(r.headers['Cache-Control'],'no-store');
});
test('pre-parsed oversized bodies, declared lengths, and invalid JSON are rejected',async()=>{
  assert.equal((await call({name:'a'.repeat(21000)})).statusCode,413);
  assert.equal((await call({}, {'content-length':'21000'})).statusCode,413);
  assert.equal((await call('{"bad":')).statusCode,400);
  assert.equal((await call([])).statusCode,400);
});
test('only intended methods and valid data progress',async()=>{
  assert.equal((await call({}, {}, 'GET')).statusCode,405);
  assert.equal((await call({}, {origin:'https://www.brandonstlewisdesign.shop'})).statusCode,400);
});
test('valid contact uses escaped HTML and only mocked mail send',async()=>{
  const save=global.fetch, key=process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY='test-not-a-real-key';
  try {
    global.fetch=async (url,opt)=>{
      assert.equal(url,'https://api.resend.com/emails');
      const sent=JSON.parse(opt.body);
      assert.ok(sent.html.includes('&lt;script&gt;'));
      assert.ok(!sent.html.includes('<script>'));
      return {ok:true};
    };
    const r=await call({name:'Test',email:'test@example.invalid',business:'Test',service:'Test',budget:'100',timeline:'Soon',message:'<script>'},{origin:'https://www.brandonstlewisdesign.shop'});
    assert.equal(r.statusCode,200);
    assert.deepEqual(r.data,{ok:true,emailConfigured:true});
  } finally {
    global.fetch=save;
    if(key===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=key;
  }
});
