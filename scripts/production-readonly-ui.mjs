// Guest-only Production QA. No Auth-session import, token export or business writes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {chromium} from "playwright";
const require=createRequire(new URL("../apps/api/package.json",import.meta.url));
const {parse}=require("dotenv");
const base="https://enab-e-commerce-platform.vercel.app",origin=new URL(base).origin;
const env=parse(readFileSync(new URL("../apps/api/.env",import.meta.url)));
const sensitive=/(?:PRIVATE_KEY|SECRET|PASSWORD|SERVICE_ROLE_KEY|DATABASE_URL|ACCESS_TOKEN|OIDC_TOKEN)$/;
const secrets=Object.entries(env).filter(([k,v])=>sensitive.test(k)&&v.length>=12).map(([,v])=>v);
const marker=/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{16,}|postgres(?:ql)?:\/\/[^\s/:]+:[^\s/]+@|x-vercel-trusted-oidc-idp-token|VERCEL_AUTOMATION_BYPASS_SECRET/;
const browser=await chromium.launch({headless:true,channel:"chrome"});const screens=[],errors=[],scans=[],assets=new Set();
try{
 const c=await browser.newContext({serviceWorkers:"block",viewport:{width:1440,height:1000}});const page=await c.newPage();page.on("pageerror",e=>errors.push(e.name));
 page.on("response",r=>{const u=new URL(r.url());if(u.origin!==origin||!u.pathname.startsWith("/_next/static/")||!/[.](js|css)(?:$|\?)/.test(u.pathname)||assets.has(u.pathname))return;scans.push((async()=>{let source;try{source=await r.text();}catch{return;}assert.equal(marker.test(source)||secrets.some(v=>source.includes(v)),false,"Possible private browser credential; values withheld");assets.add(u.pathname);})());});
 await page.goto(base+"/seller?section=orders");await page.getByRole("heading",{name:"Seller Hub",exact:true}).waitFor();await page.getByRole("link",{name:"Đăng nhập",exact:true}).waitFor();assert.equal(new URL(page.url()).origin,origin);assert.equal(await page.locator("main").count(),1);screens.push("guest Seller requires enab login");
 await page.goto(base+"/admin?section=fulfilment");await page.getByText("Đăng nhập để sử dụng nghiệp vụ này.",{exact:true}).waitFor();assert.equal(await page.locator("main").count(),1);assert.equal(new URL(page.url()).origin,origin);screens.push("guest independent review blocked; one main");
 await page.setViewportSize({width:390,height:844});await page.locator("html").evaluate(e=>e.style.fontSize="200%");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"mobile200% horizontal overflow");screens.push("review guest mobile390/200%");
 await page.goto(base+"/account?view=signin");await page.locator('input[type="password"]').first().waitFor();await page.locator('input[type="email"]').first().waitFor();assert.equal(new URL(page.url()).origin,origin);screens.push("enab sign-in form loads without Vercel sign-in");
 await Promise.all(scans);assert.ok(assets.size>0);assert.deepEqual(errors,[]);const result={origin,screens,assetsScanned:assets.size,privateMarkersFound:false,pageErrors:errors,authenticatedManualBrowserUat:false};writeFileSync(new URL("../reviews/2026-12-20-production-readonly-ui.json",import.meta.url),JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result));
}finally{await browser.close();}
