// Loopback production bundle only. Synthetic Auth/API across separate owner/helper/third contexts.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
const require=createRequire(new URL("../apps/api/package.json",import.meta.url));
const env=require("dotenv").parse(readFileSync(new URL("../apps/web/.env.local",import.meta.url)));
const ref=new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0],base=process.env.SHARED_UI_BASE??'http://127.0.0.1:3023';
assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const now=()=>new Date().toISOString(),actors={owner:id(11),helper:id(12),third:id(13)};
const emails={owner:'owner-shared@example.invalid',helper:'helper-shared@example.invalid',third:'third-shared@example.invalid'};
const sample=JSON.parse(readFileSync(new URL('../apps/web/features/catalog/data/catalog.json',import.meta.url)))[0];
const catalog=[{...sample,id:'shared-a',skuId:id(101),shopId:id(201),shop:'Shop A fixture',name:'Sản phẩm A fixture',price:28000,stock:20,made:false,verificationClaims:[]},{...sample,id:'shared-b',skuId:id(102),shopId:id(202),shop:'Shop B fixture',name:'Sản phẩm B fixture',price:10000,stock:20,made:false,verificationClaims:[]}];
const shares=new Map(),keys=new Map(),quotes=new Map(),placed=new Map(),requests=[],errors=[],cases=[];
let createPosts=0,placePosts=0,dropInvite=true,losePlace=true,privateHelperRequests=0,catalogDelivered=0,releaseCatalog;
const catalogBarrier=new Promise(resolve=>{releaseCatalog=resolve;});
function session(role){const sub=id(role==='owner'?1:role==='helper'?2:3),user={id:sub,email:emails[role],aud:'authenticated',role:'authenticated',email_confirmed_at:now(),created_at:now(),app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[]};const token=[{alg:'HS256',typ:'JWT'},{sub,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.synthetic-only';return {access_token:token,refresh_token:'synthetic-only',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};}
const status=s=>s.status==='completed'?'completed':s.status==='revoked'?'revoked':Date.parse(s.expiresAt)<=Date.now()||!s.accepted&&Date.parse(s.inviteUntil)<=Date.now()?'expired':s.status;
function snapshot(s,role){const r=role==='owner'?'owner':s.accepted?'helper':'invitee',state=status(s);return {id:s.id,cartId:s.cartId,role:r,ownerName:'Chủ giỏ fixture',email:emails.helper,status:state,invitedAt:s.invitedAt,inviteUntil:s.inviteUntil,expiresAt:s.expiresAt,revision:s.revision,submittedRevision:s.submittedRevision,approvedRevision:s.approvedRevision,serverNow:now(),lines:r==='owner'||r==='helper'&&['active','review','approved'].includes(state)?s.lines:[],subtotal:s.lines.reduce((n,l)=>n+l.unitPrice*l.quantity,0),completion:r==='owner'?s.completion:null};}
function pricing(s,body){const groups=[];for(const l of s.lines){let g=groups.find(g=>g.shopId===l.shopId);if(!g){g={shopId:l.shopId,shopName:l.shopName,lines:[],subtotal:0,shipping:25000,discount:0,extraFees:0,total:0};groups.push(g);}g.lines.push({...l,lineTotal:l.unitPrice*l.quantity,discount:0});g.subtotal+=l.unitPrice*l.quantity;g.total=g.subtotal+g.shipping;}
 return {id:crypto.randomUUID(),createdAt:now(),expiresAt:new Date(Date.now()+600000).toISOString(),source:'shared',cartId:s.cartId,revision:s.revision,input:body,groups,subtotal:groups.reduce((n,g)=>n+g.subtotal,0),shipping:groups.length*25000,discount:0,extraFees:0,total:groups.reduce((n,g)=>n+g.total,0),voucherId:null,canConfirm:!!s.lines.length,issues:[]};}
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const clients={};
 for(const role of ['owner','helper','third']){
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1100}});
  await context.addInitScript(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:`sb-${ref}-auth-token`,value:session(role)});
  await context.route('**/*.supabase.co/**',r=>r.abort());
  await context.route('**/api/backend/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname.slice('/api/backend'.length),body=req.postData()?req.postDataJSON():{};
   requests.push({role,path,method:req.method()});
   const json=(v,code=200)=>route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(v)}).catch(()=>{});
   const conflict=(code,message)=>json({code,message},409);
   if(path==='/products'){await catalogBarrier;catalogDelivered++;return json(catalog);}
   if(path==='/auth/me')return json({id:actors[role],email:emails[role],displayName:'Fixture '+role,shops:[],preferences:{},expiresAt:new Date(Date.now()+86400000).toISOString()});
   if(path==='/commerce/cart')return json({ownerId:actors[role],id:id(role==='owner'?301:302),revision:0,lines:[],selectedSubtotal:0});
   if(path==='/account'){if(role!=='owner')privateHelperRequests++;return json({addresses:[],paymentMethods:[],availablePayments:['cod'],paymentChoice:'cod'});}
   if(path==='/commerce/shared'&&req.method()==='GET')return json({items:role==='third'?[]:[...shares.values()].map(s=>snapshot(s,role)),serverNow:now(),hasMore:false});
   if(path==='/commerce/shared'&&req.method()==='POST'){
    assert.equal(role,'owner');createPosts++;let s=shares.get(keys.get(body.requestKey));
    if(!s){const key=crypto.randomUUID();s={id:key,cartId:crypto.randomUUID(),invitedAt:now(),inviteUntil:new Date(Date.now()+86400000).toISOString(),expiresAt:new Date(Date.now()+30*86400000).toISOString(),status:'pending',accepted:false,revision:0,submittedRevision:null,approvedRevision:null,lines:[],completion:null};shares.set(key,s);keys.set(body.requestKey,key);}
    if(dropInvite){dropInvite=false;return route.abort();}return json({...snapshot(s,role),noticeFailed:true},201);
   }
   const match=/^\/commerce\/shared\/([^/]+)(?:\/(.*))?$/.exec(path);
   if(match){const s=shares.get(match[1]),action=match[2]??'';if(!s||role==='third')return json({message:'Không có quyền truy cập giỏ này.'},404);
    if(!action)return json(snapshot(s,role));
    if(action==='notify')return json({ok:true});
    if(['revoked','expired','completed'].includes(status(s)))return conflict('SHARED_CLOSED','Quyền hỗ trợ đã đóng hoặc hết hạn.');
    if(action==='accept'){if(role!=='helper')return json({message:'Chỉ đúng người nhận.'},403);s.accepted=true;s.status='active';return json(snapshot(s,role));}
    if(['approve','resume','revoke'].includes(action)&&role!=='owner')return json({message:'Chỉ chủ giỏ.'},403);
    if(action==='revoke'){s.status='revoked';s.approvedRevision=null;return json(snapshot(s,role));}
    if(body.revision!==s.revision)return conflict('SHARED_CHANGED','Giỏ đã đổi ở phiên khác. Tải phiên bản mới.');
    if(action==='handoff'){if(!s.lines.length)return conflict('CART_EMPTY','Chỉ bàn giao giỏ có hàng.');s.status='review';s.submittedRevision=s.revision;return json(snapshot(s,role));}
    if(action==='approve'){if(s.status!=='review')return conflict('SHARED_REVIEW_REQUIRED','Cần bàn giao trước.');s.status='approved';s.approvedRevision=s.revision;return json(snapshot(s,role));}
    if(action==='resume'){s.status='active';s.approvedRevision=null;return json(snapshot(s,role));}
    if(action.startsWith('items')){
     if(s.status!=='active')return conflict('SHARED_CLOSED','Giỏ đã khóa chỉnh sửa.');
     const sku=action==='items'?body.skuId:action.split('/')[1],p=catalog.find(p=>p.skuId===sku),old=s.lines.find(l=>l.skuId===sku);
     if(req.method()==='DELETE')s.lines=s.lines.filter(l=>l.skuId!==sku);
     else if(old)old.quantity=req.method()==='POST'?old.quantity+body.quantity:body.quantity;
     else s.lines.push({skuId:sku,productId:p.id,shopId:p.shopId,shopName:p.shop,name:p.name,variant:null,image:null,quantity:body.quantity,selected:true,unitPrice:p.price,available:p.stock,purchasable:true});
     s.revision++;return json(snapshot(s,role));
    }
   }
   if(path==='/commerce/quotes'){
    const s=shares.get(body.sharedInviteId);if(role!=='owner')return json({message:'Chỉ chủ giỏ nhập địa chỉ và đặt hàng.'},403);
    if(!s||status(s)!=='approved'||body.sharedRevision!==s.revision)return conflict('SHARED_REVIEW_REQUIRED','Cần duyệt lại giỏ.');
    assert.equal(body.source,'shared');assert.equal(body.items,undefined);const q=pricing(s,body);quotes.set(q.id,q);return json(q,201);
   }
   if(path==='/commerce/checkouts'){
    const q=quotes.get(body.quoteId),s=shares.get(q?.input.sharedInviteId);if(role!=='owner')return json({message:'Chỉ chủ giỏ.'},403);
    if(placed.has(q?.id))return json(placed.get(q.id));
    if(!s||status(s)!=='approved'||s.revision!==q.revision)return conflict('SHARED_CLOSED','Quyền hỗ trợ đã bị thu hồi hoặc cần duyệt lại.');
    placePosts++;const orders=q.groups.map((g,i)=>({id:crypto.randomUUID(),number:String(900+i),checkoutId:q.id,shopId:g.shopId,shopName:g.shopName,status:'pending',paymentStatus:'unpaid',method:'cod',createdAt:now(),recipient:q.input.recipient,invoice:null,delivery:q.input.delivery,...g,lines:g.lines.map(l=>({...l,discount:l.discount}))}));
    const result={status:'placed',checkoutId:q.id,orders};placed.set(q.id,result);s.status='completed';s.completion={checkoutId:q.id,confirmedBy:actors.owner,orderNumbers:orders.map(o=>o.number)};
    if(losePlace){losePlace=false;return route.abort();}return json(result,201);
   }
   if(path.startsWith('/commerce/checkouts/')){if(role!=='owner')return json({message:'Không tìm thấy.'},404);const key=path.split('/').at(-1);return json(placed.get(key)??{status:'ready',quote:quotes.get(key)});}
   if(path==='/commerce/orders')return json(role==='owner'?[...placed.values()].flatMap(v=>v.orders):[]);
   return json({message:'Undefined fixture route '+path},404);
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push({role,message:e.message}));clients[role]={context,page};
 }
 const owner=clients.owner.page,helper=clients.helper.page,third=clients.third.page;
 const open=async(page,s)=>{await page.goto(base+'/shared?invite='+s.id,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Giỏ hàng chia sẻ',exact:true}).waitFor();};
 await owner.goto(base+'/shared',{waitUntil:'domcontentloaded'});await owner.getByRole('heading',{name:'Mời người hỗ trợ',exact:true}).waitFor();assert.equal(catalogDelivered,0);releaseCatalog();cases.push('shared landing renders while catalog is blocked');
 await owner.getByLabel('Email người hỗ trợ',{exact:true}).fill(emails.helper);await owner.getByRole('button',{name:'Tạo lời mời',exact:true}).click();await owner.getByRole('alert').filter({hasText:'Chưa nhận được kết quả'}).waitFor();await owner.getByRole('button',{name:'Tạo lời mời',exact:true}).click();await owner.getByRole('heading',{name:'Bạn là chủ giỏ',exact:true}).waitFor();assert.equal(shares.size,1);assert.equal(createPosts,2);let s=[...shares.values()][0];
 const originalDeadline=s.expiresAt;await owner.getByRole('button',{name:'Thử lại thông báo',exact:true}).click();await owner.getByRole('status').filter({hasText:'Đã xử lý lại'}).waitFor();assert.equal(s.expiresAt,originalDeadline);assert.equal(await owner.getByText('Lời mời đã được tạo nhưng chưa xác nhận được thông báo.',{exact:false}).count(),0);await owner.reload({waitUntil:'domcontentloaded'});await owner.getByRole('status').filter({hasText:'Đã xử lý lại'}).waitFor();assert.equal(await owner.getByText('Lời mời đã được tạo nhưng chưa xác nhận được thông báo.',{exact:false}).count(),0);cases.push('lost invite response reuses request key and notification retry preserves deadline');
 await open(third,s);await third.getByRole('alert').filter({hasText:'Không có quyền'}).waitFor();assert.equal(await third.getByRole('button',{name:'Chấp nhận lời mời',exact:true}).count(),0);cases.push('third account cannot see or accept invitation');
 await open(helper,s);await helper.getByRole('button',{name:'Chấp nhận lời mời',exact:true}).click();await helper.getByRole('heading',{name:'Thêm sản phẩm',exact:true}).waitFor();
 await helper.evaluate(()=>localStorage.setItem('enab.shared-cart',JSON.stringify({role:'owner',status:'review',cart:{fake:999}})));
 const add=async(page,sku)=>{await page.getByLabel('Sản phẩm thêm vào giỏ chia sẻ',{exact:true}).selectOption(sku);await page.getByRole('button',{name:'Thêm vào giỏ chia sẻ',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã cập nhật giỏ chia sẻ.'}).waitFor();};
 await add(helper,id(101));await add(helper,id(102));assert.equal(s.lines.length,2);assert.equal(privateHelperRequests,0);assert.equal(await helper.getByRole('button',{name:/Duyệt phiên bản/}).count(),0);cases.push('verified helper edits only assigned shared cart; local demo role ignored');
 await helper.setViewportSize({width:390,height:844});await helper.evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await helper.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await helper.screenshot({path:fileURLToPath(new URL('../../tools/shared-cart-ui-390.png',import.meta.url)),fullPage:true});await helper.evaluate(()=>document.documentElement.style.fontSize='');await helper.setViewportSize({width:1440,height:1100});cases.push('shared helper layout at 390px and 200 percent');
 await helper.getByRole('button',{name:'Bàn giao cho chủ giỏ',exact:true}).click();await helper.getByRole('status').filter({hasText:'Đã bàn giao.'}).waitFor();assert.equal(await helper.getByLabel('Sản phẩm thêm vào giỏ chia sẻ',{exact:true}).count(),0);cases.push('handoff freezes helper editing');
 await open(owner,s);const oldRevision=s.revision;await owner.getByRole('button',{name:'Duyệt phiên bản '+oldRevision,exact:true}).waitFor();s.revision++;s.lines[0].quantity++;s.submittedRevision=s.revision;
 await owner.getByRole('button',{name:'Duyệt phiên bản '+oldRevision,exact:true}).click();await owner.getByRole('alert').filter({hasText:'Giỏ đã đổi'}).waitFor();await owner.getByRole('button',{name:'Duyệt phiên bản '+s.revision,exact:true}).click();await owner.getByRole('button',{name:'Tiếp tục đặt hàng',exact:true}).waitFor();cases.push('stale owner approval rejected until current revision explicitly approved');
 await helper.goto(base+'/checkout?shared='+s.id,{waitUntil:'domcontentloaded'});await helper.getByRole('alert').filter({hasText:'Chỉ chủ giỏ'}).waitFor();assert.equal(privateHelperRequests,0);assert.equal(await helper.getByLabel('Họ và tên',{exact:true}).count(),0);cases.push('helper cannot enter private shared checkout or request account addresses');
 const fill=async()=>{await owner.getByLabel('Họ và tên',{exact:true}).fill('Owner fixture');await owner.getByLabel('Số điện thoại',{exact:true}).fill('0900000000');await owner.getByLabel('Tỉnh/thành phố',{exact:true}).fill('Hà Nội');await owner.getByLabel('Địa chỉ chi tiết',{exact:true}).fill('Fixture không giao hàng');};
 await owner.getByRole('button',{name:'Tiếp tục đặt hàng',exact:true}).click();await owner.getByRole('heading',{name:'Thông tin đặt hàng',exact:true}).waitFor();await fill();await owner.getByRole('button',{name:'Rà soát đơn hàng',exact:true}).click();await owner.getByRole('button',{name:'Xác nhận đặt 2 đơn COD',exact:true}).waitFor();
 const ownerOther=await clients.owner.context.newPage();await open(ownerOther,s);await ownerOther.getByRole('button',{name:'Thu hồi quyền hỗ trợ',exact:true}).click();await ownerOther.getByRole('status').filter({hasText:'Đã thu hồi quyền'}).waitFor();await owner.getByRole('button',{name:'Xác nhận đặt 2 đơn COD',exact:true}).click();await owner.getByRole('alert').filter({hasText:'Quyền hỗ trợ đã bị thu hồi'}).waitFor();assert.equal(placePosts,0);await open(helper,s);await helper.getByRole('heading',{name:'Quyền hỗ trợ đã được thu hồi',exact:true}).waitFor();assert.equal(await helper.locator('.sc-line').count(),0);await ownerOther.close();cases.push('revoke blocks already-open owner quote and removes former helper lines');
 await owner.goto(base+'/shared',{waitUntil:'domcontentloaded'});await owner.getByLabel('Email người hỗ trợ',{exact:true}).fill(emails.helper);await owner.getByRole('button',{name:'Tạo lời mời',exact:true}).click();await owner.getByRole('heading',{name:'Bạn là chủ giỏ',exact:true}).waitFor();s=[...shares.values()].at(-1);
 await open(helper,s);await helper.getByRole('button',{name:'Chấp nhận lời mời',exact:true}).click();await add(helper,id(101));await add(helper,id(102));await helper.getByRole('button',{name:'Bàn giao cho chủ giỏ',exact:true}).click();await helper.getByRole('status').filter({hasText:'Đã bàn giao.'}).waitFor();await open(owner,s);await owner.getByRole('button',{name:'Duyệt phiên bản '+s.revision,exact:true}).click();await owner.getByRole('button',{name:'Tiếp tục đặt hàng',exact:true}).click();await fill();await owner.getByRole('button',{name:'Rà soát đơn hàng',exact:true}).click();await owner.getByRole('button',{name:'Xác nhận đặt 2 đơn COD',exact:true}).click();await owner.getByRole('alert').filter({hasText:'Chưa nhận được kết quả'}).waitFor();assert.equal(placePosts,1);await owner.reload({waitUntil:'domcontentloaded'});await owner.getByRole('heading',{name:'Đã tạo 2 đơn hàng',exact:true}).waitFor();assert.equal(placePosts,1);assert.equal([...placed.values()][0].orders.length,2);await owner.reload();await owner.getByRole('heading',{name:'Đã tạo 2 đơn hàng',exact:true}).waitFor();assert.equal(placePosts,1);cases.push('lost checkout response recovers two COD orders without repeating placement');
 await open(helper,s);await helper.getByRole('heading',{name:'Đã kết thúc lượt hỗ trợ',exact:true}).waitFor();assert.equal(await helper.getByRole('link',{name:'Xem đơn đã tạo',exact:true}).count(),0);assert.equal(await helper.locator('.sc-line').count(),0);cases.push('completed helper has no private order link or remaining write access');
 assert.equal(privateHelperRequests,0);assert.deepEqual(errors,[]);assert.ok(requests.filter(r=>r.role==='helper'&&r.path.startsWith('/commerce/shared')).length);assert.equal(requests.some(r=>r.path.startsWith('/commerce/cart/items')),false);
 const result={kind:'synthetic-loopback-two-users',cases,createPosts,placePosts,privateHelperRequests,pageErrors:errors,cloudWrites:0,passed:true};writeFileSync(new URL('../reviews/2026-12-20-shared-cart-ui.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{releaseCatalog();await browser.close();}
