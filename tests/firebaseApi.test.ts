import { unsubscribeToken } from '../src/server/mailer';
import { test } from 'node:test';import assert from 'node:assert/strict';import { build } from 'esbuild';import fs from 'node:fs';import { createRequire } from 'node:module';
const records=new Map<string,any>();const copy=(v:any)=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const snap=(path:string):any=>({ref:ref(path),exists:records.has(path),data:()=>copy(records.get(path))});
const ref=(path:string):any=>({path,collection:(name:string)=>collection(path+'/'+name),get:async()=>snap(path),set:async(v:any)=>records.set(path,copy(v)),update:async(v:any)=>records.set(path,{...records.get(path),...copy(v)})});
const collection=(path:string):any=>({select:()=>collection(path),doc:(id:string)=>ref(path+'/'+id),get:async()=>({docs:[...records.keys()].filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).map(snap)}),where:(field:string,_op:string,value:any)=>({limit:()=>({get:async()=>({docs:(await collection(path).get()).docs.filter((d:any)=>d.data()[field]===value).map((d:any)=>({...d,id:d.ref.path.split('/').pop()}))})})})});
const database:any={collection,getAll:async(...refs:any[])=>refs.map(r=>snap(r.path)),batch:()=>{const work:any[]=[];return {set:(r:any,v:any)=>work.push([r.path,copy(v)]),commit:async()=>{for(const [p,v]of work)records.set(p,v);}};},recursiveDelete:async(r:any)=>{for(const p of records.keys())if(p===r.path||p.startsWith(r.path+'/'))records.delete(p);},runTransaction:async(fn:any)=>{const writes:any[]=[];const tx={get:async(r:any)=>snap(r.path),getAll:async(...refs:any[])=>refs.map(r=>snap(r.path)),set:(r:any,v:any)=>writes.push([r.path,copy(v)]),create:(r:any,v:any)=>writes.push([r.path,copy(v)]),update:(r:any,v:any)=>writes.push([r.path,{...records.get(r.path),...copy(v)}])};const result=await fn(tx);for(const [p,v]of writes)records.set(p,v);return result;}};
(globalThis as any).__apiFirebase=database;
const shadowingSource=fs.readFileSync('src/server/shadowingStore.ts','utf8');const exports=[...shadowingSource.matchAll(/export (?:async )?function (\w+)/g)].map(m=>m[1]);
process.env.VERCEL='1';process.env.ADMIN_EMAILS='admin@example.com';
const out='node_modules/.cache/firebase-api-test.cjs';fs.mkdirSync('node_modules/.cache',{recursive:true});
await build({entryPoints:['server.ts'],outfile:out,bundle:true,platform:'node',format:'cjs',packages:'external',plugins:[{name:'external-services',setup(b){
 b.onResolve({filter:/shadowingStore(?:\.js)?$/},()=>({path:'firestore',namespace:'fixture'}));
 b.onResolve({filter:/lib\/firebase-admin$/},()=>({path:'auth',namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='auth'?`export const adminAuth={verifyIdToken:async token=>{if(!token.startsWith('fixture:'))throw Error('Invalid');return JSON.parse(token.slice(8));}};`:`export const shadowingDatabase=()=>globalThis.__apiFirebase;export const serviceAuth=()=>globalThis.__apiAuth;${exports.filter(n=>n!=='shadowingDatabase'&&n!=='serviceAuth').map(n=>`export const ${n}=()=>{};`).join('')}`}));
}}]});
const app=createRequire(import.meta.url)('../'+out).default;
test('authenticated API flow persists to Firebase and preserves response contracts',async()=>{
 const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));const base=`http://127.0.0.1:${server.address().port}`;
 const token='fixture:'+JSON.stringify({uid:'api-owner',email:'admin@example.com',email_verified:true});
 const request=async(path:string,body?:any,auth=token)=>fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 try{
  const sync=await request('/api/user/sync',{});assert.equal(sync.status,200);assert.equal((await sync.json()).user.role,'admin');
  assert.equal((await request('/api/admin/users/delete',{uid:'api-owner'})).status,400);
  const users=await request('/api/admin/users');assert.equal(users.status,200);assert.equal((await users.json()).users[0].uid,'api-owner');
  const catalog=await request('/api/vocabularies');assert.equal(catalog.headers.get('x-data-store'),'firestore');assert((await catalog.json()).length>3000);
  const imported=await request('/api/admin/vocabularies/import',{items:[{reading:'てすと',word:'テスト',meaning:'kiểm tra',lessonNumber:99,level:'N4'}]});assert.equal(imported.status,200);const item=(await imported.json()).items[0];assert.equal(item.hiragana,'てすと');
  const updated=await request('/api/user/profile',{xp:42,role:'user',userId:'another-user'});assert.equal(updated.status,200);assert.equal((await updated.json()).user.xp,42);assert(records.has('app_users/api-owner'));assert(!records.has('app_users/another-user'));
  await request('/api/grammar/progress/record',{userUid:'another-user',grammarId:'g-test',isCorrect:true});const progress=await request('/api/grammar/progress/user/api-owner');assert.equal((await progress.json()).progressMap['g-test'].attempts,1);assert(!records.has('app_users/another-user/grammar_progress/Zy10ZXN0'));
  const normal='fixture:'+JSON.stringify({uid:'normal',email:'normal@example.com',email_verified:true});assert.equal((await request('/api/admin/users',undefined,normal)).status,403);assert.equal((await request('/api/grammar/progress/user/api-owner',undefined,normal)).status,403);
  const learning=await request('/api/user/import-learning',{entries:[{key:'todaii_saved_words_v1',value:'[]',updatedAt:100}]});assert.equal(learning.status,200);const manifest=await request('/api/user/learning-state');assert.equal((await manifest.json()).entries[0].key,'todaii_saved_words_v1');
  const invalid=await request('/api/user/import-learning',{entries:[{key:'auth_token',value:'bad'}]});assert.equal(invalid.status,400);
  // Đề tự nhập: lưu đề, tải audio 2 phần, đọc lại bằng Range; người thường không được nhập.
  const exam={id:'custom_t',title:'T',level:'N4',questions:[{section:'choukai',question:'Q',options:['a','b'],correctIndex:1,audioUrl:'/api/exam-media/custom_t/a.mp3'}]};
  assert.equal((await request('/api/admin/custom-exams/import',{exam},normal)).status,403);assert.equal((await request('/api/admin/custom-exams/import',{exam:{...exam,level:'X'}})).status,400);
  assert.equal((await request('/api/admin/custom-exams/import',{exam})).status,200);assert.equal((await (await request('/api/custom-exams')).json())[0].questions[0].paperNo,1);
  const C=512*1024,bytes=Buffer.alloc(C+100,7);bytes[C]=9;const media=(index:number,part:Buffer,extra:any={})=>request('/api/admin/exam-media',{exam:'custom_t',name:'a.mp3',mime:'audio/mpeg',size:bytes.length,count:2,index,base64:part.toString('base64'),...extra});
  assert.equal((await media(0,bytes.subarray(0,C),{mime:'text/html'})).status,400);assert.equal((await media(0,bytes.subarray(0,10))).status,400);
  assert.equal((await media(0,bytes.subarray(0,C))).status,200);assert.equal((await fetch(base+'/api/exam-media/custom_t/a.mp3')).status,404);assert.equal((await media(1,bytes.subarray(C))).status,200);
  const first=await fetch(base+'/api/exam-media/custom_t/a.mp3',{headers:{Range:'bytes=0-'}});assert.equal(first.status,206);assert.equal(first.headers.get('content-range'),`bytes 0-${C-1}/${C+100}`);
  const rest=await fetch(base+'/api/exam-media/custom_t/a.mp3',{headers:{Range:`bytes=${C}-`}});assert.equal(rest.status,206);assert.deepEqual(Buffer.concat([Buffer.from(await first.arrayBuffer()),Buffer.from(await rest.arrayBuffer())]),bytes);
  assert.equal((await fetch(base+'/api/exam-media/custom_t/a.mp3',{headers:{Range:`bytes=${C+100}-`}})).status,416);
  // Admin đổi thông tin đăng nhập: chỉ admin, kiểm tra dữ liệu trước khi đụng Firebase Auth, mail tới cả địa chỉ cũ và mới.
  const authCalls:any[]=[];(globalThis as any).__apiAuth={updateUser:async(uid:string,v:any)=>{if(v.email==='taken@example.com')throw Object.assign(Error('x'),{code:'auth/email-already-exists'});authCalls.push([uid,v]);}};
  const account=(body:any,auth=token)=>request('/api/admin/users/account',{uid:'normal',...body},auth);
  assert.equal((await account({password:'matkhau1'},normal)).status,403);
  for(const bad of [{},{email:'NORMAL@example.com'},{email:'khong-phai-email'},{password:'12345'},{username:'ab'}])assert.equal((await account(bad)).status,400,JSON.stringify(bad));
  assert.equal((await account({username:records.get('app_users/api-owner').username})).status,409);assert.equal((await account({uid:'khong-co',password:'matkhau1'})).status,404);assert.equal(authCalls.length,0);
  assert.equal((await account({email:'taken@example.com'})).status,409);assert.equal(records.get('app_users/normal').email,'normal@example.com');
  const changed=await account({email:' New@Example.com ',password:'matkhau1',username:'hocvien_1'});assert.equal(changed.status,200);const result=await changed.json();
  assert.deepEqual(authCalls,[['normal',{email:'new@example.com',emailVerified:false,password:'matkhau1'}]]);
  assert.deepEqual(result.user,{uid:'normal',email:'new@example.com',username:'hocvien_1'});assert.deepEqual(result.mails.map((m:any)=>m.to),['normal@example.com','new@example.com']);
  assert.equal(records.get('app_users/normal').username,'hocvien_1');assert(!JSON.stringify([...records.values()]).includes('matkhau1'));
  // Cổng VIP không lách được bằng chữ hoa trong đường dẫn.
  for(const path of ['/api/kaiwa/chat','/api/KAIWA/chat'])assert.equal((await request(path,{messages:[]},normal)).status,403,path);
  // AI hỏng (test không có key): dù trả bản dự phòng 200 vẫn trả lại lượt miễn phí.
  assert.equal((await request('/api/sentence/analyze',{sentence:'私は学生です。'},normal)).status,200);assert.equal(records.get('app_users/normal').aiUsage.n,0);
  // Beacon thân text/plain: chủ sở hữu lấy từ token, khoá nguy hiểm bị bỏ.
  const beacon=(body:any)=>fetch(base+'/api/listening/progress/beacon',{method:'POST',headers:{Authorization:`Bearer ${normal}`,'Content-Type':'text/plain'},body:JSON.stringify(body)});
  await beacon({userId:'api-owner',videoId:'v1',currentTime:5,furthestTime:5,duration:10,updatedAt:1});await beacon({userId:'__proto__',videoId:'polluted',currentTime:5});await beacon({userId:'normal',videoId:'__proto__',currentTime:5});
  assert.equal(({} as any).polluted,undefined);
  const seen=async(auth:string)=>JSON.stringify(await (await request('/api/listening/progress',undefined,auth)).json());
  assert(!(await seen(token)).includes('v1'));assert((await seen(normal)).includes('v1'));
  // Hai email cùng phần trước @: người sau có tên đăng nhập riêng.
  for(const [uid,email]of [['dup1','trung@example.com'],['dup2','trung@example.org']])assert.equal((await request('/api/user/sync',{},'fixture:'+JSON.stringify({uid,email,email_verified:true}))).status,200);
  assert.equal(records.get('app_users/dup1').username,'trung');assert.match(records.get('app_users/dup2').username,/^trung_\d{4}$/);
  // Mở link huỷ mail (GET) chưa huỷ; bấm nút (POST) mới huỷ.
  const link=`/api/email/unsubscribe?u=dup1&t=${unsubscribeToken('dup1')}`;
  assert.equal((await fetch(base+link)).status,200);assert(!records.get('app_users/dup1').emailOptOut);
  assert.equal((await fetch(base+link,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'})).status,200);assert.equal(records.get('app_users/dup1').emailOptOut,true);
  assert.equal((await fetch(base+'/api/email/unsubscribe?u=dup1&t=sai',{method:'POST'})).status,400);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
