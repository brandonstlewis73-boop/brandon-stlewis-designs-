const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const script=fs.readFileSync('script.js','utf8');
const section=script.slice(script.indexOf('function markInvalidFields('),script.indexOf('let paymentsPrepared'));
const original={name:'Fictional Test',email:'fixture@example.invalid',business:'Synthetic business',service:'Website Development',budget:'Growth: $150 - $500',timeline:'Within 2 weeks',message:'Mock project',website_url:''};
async function scenario(mock, values={}, valid=true){
  const entries={...original,...values}, requests=[], events=[], attributes={}, callbacks={};
  const status={className:'',textContent:''};
  const button={disabled:true};
  let resets=0, nativeSubmits=0, validationReports=0;
  class Input { constructor(name){this.name=name;this.type='text';} checkValidity(){return valid;} setAttribute(k,v){attributes[this.name+':'+k]=v;} removeAttribute(k){delete attributes[this.name+':'+k];} }
  const elements=Object.keys(entries).map(name=>new Input(name));
  const form={
    dataset:{api:'/api/contact'}, action:'/api/contact', elements,
    querySelector:()=>button, querySelectorAll:()=>elements,
    addEventListener:(name,fn)=>{callbacks[name]=fn},
    checkValidity:()=>valid, reportValidity:()=>{validationReports++},
    reset:()=>{resets++;Object.keys(entries).forEach(k=>entries[k]='');}
  };
  const sandbox={
    HTMLInputElement:Input,HTMLSelectElement:class{},HTMLTextAreaElement:class{},
    HTMLFormElement:class{submit(){nativeSubmits++}},
    FormData:class{entries(){return Object.entries(entries)}},
    document:{getElementById:id=>id==='lead-form'?form:id==='form-status'?status:null},
    track:name=>events.push(name),
    fetch:async(url,options)=>{requests.push({url,options});return mock(url,options)}
  };
  vm.runInNewContext(section+'\ninitAsyncForm("lead-form","form-status","Project request received.","quote_submission");',sandbox);
  assert.equal(button.disabled,false,'contact only enabled after JS handler is registered');
  let prevented=false;
  await callbacks.submit({preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(button.disabled,false,'button recovered after completion');
  assert.equal(nativeSubmits,0,'no silent native fallback');
  return {requests,events,status,entries,resets,validationReports};
}
const response=(status,data)=>async()=>({status,ok:status>=200&&status<300,json:async()=>{if(data===undefined)throw Error('not JSON');return data;}});
const cases=[
  [403,{error:'Request not allowed'},'Delivery could not be confirmed'],
  [400,{error:'Missing required fields'},'Please check'],
  [413,{error:'Request too large'},'Please check'],
  [429,{error:'Too many requests'},'Too many requests'],
  [503,{error:'Mail unavailable'},'Email delivery is unavailable'],
  [500,{error:'Submission failed'},'Delivery could not be confirmed'],
  [200,undefined,'Delivery could not be confirmed'],
  [200,{},'Delivery could not be confirmed'],
  [202,{ok:true,local:true},'Email delivery is unavailable'],
  [200,{ok:true,emailConfigured:false},'Email delivery is unavailable'],
  [200,{ok:false,emailConfigured:true},'Delivery could not be confirmed'],
];
for(const [status,data,message] of cases){
  test('contact '+status+' '+JSON.stringify(data)+' preserves fields and never forwards externally',async()=>{
    const r=await scenario(response(status,data));
    assert.equal(r.requests.length,1);
    assert.equal(r.requests[0].url,'/api/contact');
    assert.deepEqual(JSON.parse(r.requests[0].options.body),original);
    assert.deepEqual(r.entries,original);
    assert.equal(r.resets,0);
    assert.deepEqual(r.events,[]);
    assert.equal(r.status.className,'form-status is-error');
    assert.ok(r.status.textContent.includes(message));
  });
}
test('network error leaves fields in place and sends no fallback',async()=>{
  const r=await scenario(async()=>{throw Error('offline')});
  assert.deepEqual(r.entries,original);
  assert.equal(r.requests.length,1);
  assert.equal(r.resets,0);
  assert.equal(r.status.className,'form-status is-error');
});
test('only confirmed contact payload clears fields and fires success event',async()=>{
  const r=await scenario(response(200,{ok:true,emailConfigured:true}));
  assert.equal(r.requests.length,1);
  assert.equal(r.resets,1);
  assert.deepEqual(r.events,['quote_submission']);
  assert.equal(r.status.className,'form-status is-success');
});
test('invalid form and honeypot never send requests',async()=>{
  const mock=async()=>{throw Error('unexpected call')};
  const invalid=await scenario(mock,{},false);
  assert.equal(invalid.requests.length,0);
  assert.equal(invalid.validationReports,1);
  const spam=await scenario(mock,{website_url:'bot'});
  assert.equal(spam.requests.length,0);
});
test('generated contact form is first-party and disabled until script, with explicit no-JS email option',()=>{
  const html=fs.readFileSync('dist/contact.html','utf8');
  const form=html.match(/<form[^>]*id="lead-form"[\s\S]*?<\/form>/)?.[0];
  assert.ok(form);
  assert.match(form,/action="\/api\/contact"/);
  assert.doesNotMatch(form,/formsubmit\.co|name="_captcha"/i);
  assert.match(form,/<button[^>]*type="submit"[^>]*disabled/);
  assert.match(form,/href="mailto:brandonstlewis73@gmail\.com"/);
  assert.match(html,/<noscript>[\s\S]*?The project form needs JavaScript\.[\s\S]*?<\/noscript>/);
});
