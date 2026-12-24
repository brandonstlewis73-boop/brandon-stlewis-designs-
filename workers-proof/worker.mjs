// Local compatibility rehearsal only. Never deploy or bind real credentials from this directory.
import {createServer} from "node:http";
import {handleAsNodeRequest} from "cloudflare:node";
import contact from "../api/contact.js";
import review from "../api/review.js";
import paypalConfig from "../api/paypal-config.js";
import paypalCreate from "../api/create-paypal-order.js";
import paypalCapture from "../api/capture-paypal-order.js";
const handlers = new Map([
  ["/api/contact",contact],["/api/review",review],["/api/paypal-config",paypalConfig],
  ["/api/create-paypal-order",paypalCreate],["/api/capture-paypal-order",paypalCapture]
]);
const server=createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy",'camera=(), microphone=(), geolocation=(), payment=(self "https://www.paypal.com")');
  res.setHeader("Content-Type","application/json; charset=utf-8");
  const url=new URL(req.url,"https://bsd.local");
  const handler=handlers.get(url.pathname);
  if(!handler){res.statusCode=404;res.end(JSON.stringify({error:"Not found"}));return;}
  try {await handler(req,res);}
  catch{if(!res.headersSent)res.statusCode=500;res.end(JSON.stringify({error:"Request failed"}));}
});
server.listen(8788);
export default {
  fetch(request, env){
    const url=new URL(request.url);
    if(url.pathname==="/home") {
      url.pathname="/";
      return env.ASSETS.fetch(new Request(url, request));
    }
    if(!url.pathname.startsWith("/api/"))return env.ASSETS.fetch(request);
    // Cloudflare supplies peer address; don't trust arbitrary forwarded headers.
    const headers=new Headers(request.headers);
    headers.delete("x-forwarded-for");
    headers.set("x-forwarded-for",request.headers.get("CF-Connecting-IP")||"unknown");
    return handleAsNodeRequest(8788,new Request(request,{headers}));
  }
};
