// Local compatibility rehearsal, no account interaction.
const {readFileSync,writeFileSync}=require('node:fs');
const {buildSync}=require('esbuild');
const config=JSON.parse(readFileSync('vercel.json','utf8'));
const headers=config.headers.map(rule=>[(rule.source.startsWith('/assets/')?'/assets/*':'/*'),...rule.headers.map(h=>'  '+h.key+': '+h.value)].join('\n')).join('\n')+'\n';
writeFileSync('dist/_headers',headers);
buildSync({entryPoints:['workers-proof/worker.mjs'],bundle:true,platform:'node',format:'esm',external:['cloudflare:node'],outfile:'workers-proof/bundle.mjs'});
