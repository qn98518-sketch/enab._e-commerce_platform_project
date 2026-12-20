// Guest-only release smoke checks. No auth-session import and no business writes.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
const base='https://enab-e-commerce-platform.vercel.app',invite='1922e3f9-fefc-449d-93af-c989670627b8',quote='05933786-73e7-4bfd-aab2-87c745133f57';
const checks=[],cases=[],errors=[],assets=new Set(),scans=[];
for(const [path,expected] of [['/shared',200],['/checkout?shared='+invite,200],['/api/backend/health',200],['/api/backend/products',200],['/api/backend/commerce/shared',401],['/api/backend/commerce/shared/'+invite,401],['/api/backend/commerce/cart',401],['/api/backend/commerce/checkouts/'+quote,401]]){
 const r=await fetch(base+path,{redirect:'manual'});const c={path,status:r.status,expected};if(path==='/api/backend/products'){const p=await r.json();c.publicProducts=p.length;c.uatVisible=p.some(v=>v.skuId==='47ab1406-4f53-4b9d-911d-144536d8a2b4');assert.equal(c.publicProducts,6);assert.equal(c.uatVisible,false);}else await r.body?.cancel();checks.push(c);
}
for(const [origin,expected] of [['https://outside.example.invalid',403],[base,401]]){const r=await fetch(base+'/api/backend/commerce/shared',{method:'POST',redirect:'manual',headers:{Origin:origin,Authorization:'Bearer invalid-shared-uat-only','Content-Type':'application/json'},body:'{}'});checks.push({path:origin===base?'same-origin invalid bearer':'cross-origin write',status:r.status,expected});await r.body?.cancel();}
assert.ok(checks.every(v=>v.status===v.expected));
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.name));
 page.on('response',r=>{const u=new URL(r.url());if(u.origin!==base||!u.pathname.startsWith('/_next/static/')||!/[.](js|css)$/.test(u.pathname)||assets.has(u.pathname))return;assets.add(u.pathname);scans.push((async()=>{const body=await r.text().catch(()=>null);if(body!==null)assert.equal(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{16,}|postgres(?:ql)?:\/\/[^\s/:]+:[^\s/]+@|VERCEL_AUTOMATION_BYPASS_SECRET/.test(body),false,'Credential marker in browser asset; contents withheld');})());});
 for(const route of ['/shared?invite='+invite,'/checkout?shared='+invite]){await page.goto(base+route,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Đăng nhập để tiếp tục mua sắm',exact:true}).waitFor({timeout:25000});assert.equal(await page.getByLabel('Họ và tên',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Chấp nhận lời mời',exact:true}).count(),0);assert.ok((await page.getByRole('link',{name:'Đăng nhập để tiếp tục',exact:true}).getAttribute('href')).includes(encodeURIComponent(invite)));cases.push('guest '+route.split('?')[0]+' requires enab sign-in and preserves return link');}
 await page.setViewportSize({width:390,height:844});await page.locator('html').evaluate(e=>e.style.fontSize='200%');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));cases.push('guest shared checkout mobile390/200% without horizontal overflow');await Promise.all(scans);assert.deepEqual(errors,[]);assert.ok(assets.size>0);
 const result={deployment:'dpl_HqHjTpBoJcKp17LeHD1pFP8om2xP',origin:base,checks,cases,assetsScanned:assets.size,credentialMarkersFound:false,pageErrors:errors,businessWrites:0,passed:true};writeFileSync(new URL('../reviews/2026-12-20-shared-cart-production-smoke.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await browser.close();}
