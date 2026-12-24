import { firebaseDb, clean } from '../server/firebaseStore';
import { getBootstrapAdminEmails, isBootstrapAdmin } from '../server/bootstrapAdmin';
import { vnDate } from '../utils/streak';
import { applyPurchase, applyEquip, type PayWith } from '../data/shop';
import { migrateWallet, mergeExp } from '../server/progressGuard';
import { randomInt } from 'crypto';
export { getBootstrapAdminEmails } from '../server/bootstrapAdmin';
export const ADMIN_EMAILS=getBootstrapAdminEmails();
const collection=()=>firebaseDb().collection('app_users');
export const MAX_NAME_LENGTH=40;
export const normalizeUsername=(v:unknown)=>typeof v==='string'?v.toLowerCase().trim().replace(/[^a-z0-9_]/g,'').slice(0,32):'';
// Emoji / short text, an https image URL, or an inlined image data URL (profile photos are kept under ~300 KB).
export function isAllowedAvatar(v:string){return v===''||(v.length<=16&&!/[<>"']/.test(v))||(/^https:\/\/[^\s"'<>]+$/.test(v)&&v.length<=2048)||(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<=450_000);}
const jsonFields=['studyDays','completedLessons','vocabStatus','grammarStatus','kanjiStatus','dailyTestResults','lastPosition','notificationSettings','myWords','sentenceSrs'];
export function profilePatch(fields:any,allowRoleChange=false) {
  const out:any={};
  for(const key of ['targetLevel','lastActiveDate'])if(typeof fields[key]==='string')out[key]=fields[key].slice(0,32);
  if(typeof fields.name==='string'){const name=fields.name.trim().slice(0,MAX_NAME_LENGTH);if(name)out.name=name;}
  if(typeof fields.avatar==='string'&&isAllowedAvatar(fields.avatar))out.avatar=fields.avatar;
  if(fields.studyTrack==='business'||fields.studyTrack==='jlpt')out.studyTrack=fields.studyTrack;
  if(fields.xpToday&&typeof fields.xpToday.d==='string'&&Number.isFinite(fields.xpToday.n))out.xpToday={d:fields.xpToday.d,n:fields.xpToday.n};
  if(typeof fields.username==='string'){const username=normalizeUsername(fields.username);if(username)out.username=username;}
  if(Number.isFinite(fields.dailyReviewCount))out.dailyReviewCount=Math.min(50,Math.max(5,Math.round(fields.dailyReviewCount)));
  for(const key of ['xp','streak','coins','streakFreezes','xpPoints','hints'])if(Number.isFinite(fields[key]))out[key]=Math.min(10000000,Math.max(0,fields[key]));
  if(Number.isInteger(fields.yenLevel))out.yenLevel=fields.yenLevel;
  if(fields.walletV2===true)out.walletV2=true;
  if(Array.isArray(fields.recentSaves))out.recentSaves=fields.recentSaves.filter((x:any)=>typeof x==='string').slice(-60); // mã các lần lưu gần nhất, xem freshSaves
  // EXP tuần/tháng của bảng xếp hạng (chỉ máy chủ tính, xem periodXp) và tuỳ chọn ẩn khỏi bảng.
  for(const key of ['wxp','mxp'])if(fields[key]&&typeof fields[key]==='object'){const m:any={};for(const [k,v] of Object.entries(fields[key]))if(/^\d{4}-(W\d{2}|\d{2})$/.test(k)&&Number.isFinite(v))m[k]=Math.max(0,Number(v));out[key]=m;}
  // EXP học trong lúc thử thách EXP chạy (chỉ máy chủ tính, xem addChallengeXp).
  if(fields.cxp&&typeof fields.cxp==='object'){const m:any={};for(const [k,v] of Object.entries(fields.cxp))if(/^[\w-]{1,40}$/.test(k)&&Number.isFinite(v))m[k]=Math.max(0,Math.round(Number(v)));out.cxp=m;}
  if(typeof fields.lastStudyDay==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(fields.lastStudyDay))out.lastStudyDay=fields.lastStudyDay;
  if(typeof fields.hideFromLeaderboard==='boolean')out.hideFromLeaderboard=fields.hideFromLeaderboard;
  if(typeof fields.yenRoadmapDay==='string')out.yenRoadmapDay=fields.yenRoadmapDay.slice(0,10);
  for(const key of jsonFields)if(fields[key]!==undefined){const value=typeof fields[key]==='string'?JSON.parse(fields[key]):fields[key];out[key]=JSON.stringify(value);}
  if(allowRoleChange){if(fields.role==='admin'||fields.role==='user')out.role=fields.role;if(typeof fields.isVip==='boolean')out.isVip=fields.isVip;}
  return clean(out);
}
// Mã học viên hiển thị: 12 chữ số ngẫu nhiên (không bắt đầu bằng 0). UID Firebase vẫn là khoá thật của dữ liệu.
export const newMemberCode=()=>String(randomInt(1,10))+String(randomInt(0,1e11)).padStart(11,'0');
const memberCodes=()=>firebaseDb().collection('member_codes');
const deletedUsers=()=>firebaseDb().collection('deleted_users');
// Reads inside a transaction: a code is reserved in member_codes/{code}, so two users never share one.
async function freeMemberCode(tx:any){for(;;){const code=newMemberCode();if(!(await tx.get(memberCodes().doc(code))).exists)return code;}}
export async function ensureMemberCode(uid:string){
  const ref=collection().doc(uid);
  return firebaseDb().runTransaction(async tx=>{const existing=(await tx.get(ref)).data();if(!existing||existing.memberCode)return existing?.memberCode;
    const code=await freeMemberCode(tx);tx.set(memberCodes().doc(code),{uid});tx.update(ref,{memberCode:code});return code;});
}
export async function getOrCreateUser(uid:string,email:string,emailVerified=false) {
  const ref=collection().doc(uid);const normalized=(email||'').trim().toLowerCase();
  // Called by requireAuth on every signed-in request: a plain read covers the usual case (profile exists,
  // nothing to change). Only creation and admin promotion need the transaction.
  const current=(await ref.get()).data();
  if(current&&!current.memberCode)current.memberCode=await ensureMemberCode(uid);
  if(current&&!current.walletV2)Object.assign(current,await migrateUserWallet(uid).catch(()=>({})));
  if(current&&!current.expMerged)Object.assign(current,await mergeUserExp(uid).catch(()=>({})));
  if(current&&!(isBootstrapAdmin(normalized,emailVerified)&&current.role!=='admin'))return current;
  // Hai email cùng phần trước @ không được chung tên đăng nhập: trùng thì cả hai không đăng nhập bằng tên được nữa.
  // Admin vừa xoá tài khoản này: token cũ còn hạn tới 1 giờ, không được để nó dựng lại hồ sơ.
  if(!current&&(await deletedUsers().doc(uid).get()).exists)throw new Error('ACCOUNT_DELETED');
  const base=normalizeUsername(normalized.split('@')[0]);const taken=!current&&await isUsernameTaken(base,uid);
  return firebaseDb().runTransaction(async tx=>{
    const snapshot=await tx.get(ref);const existing=snapshot.data();
    if(existing){if(isBootstrapAdmin(normalized,emailVerified)&&existing.role!=='admin'){tx.update(ref,{role:'admin'});return {...existing,role:'admin'};}return existing;}
    const today=vnDate();const memberCode=await freeMemberCode(tx);tx.set(memberCodes().doc(memberCode),{uid});
    const value={id:uid,uid,memberCode,email:normalized,username:taken?`${base.slice(0,27)}_${memberCode.slice(-4)}`:base,name:normalized.split('@')[0]||'Học viên JLPT',avatar:'',targetLevel:'N4',xp:0,streak:0,coins:0,walletV2:true,expMerged:true,lastActiveDate:today,studyDays:JSON.stringify([today]),completedLessons:'[]',vocabStatus:'{}',grammarStatus:'{}',kanjiStatus:'{}',dailyTestResults:'[]',role:isBootstrapAdmin(normalized,emailVerified)?'admin':'user',isVip:false,createdAt:new Date().toISOString(),profileMigrationVersion:0};
    tx.create(ref,value);return value;
  });
}
// fields may be a function of the stored profile, so values derived from it (XP caps, Yên rewards) are computed inside the transaction.
export async function updateUserProfile(uid:string,fields:any|((current:any)=>any),allowRoleChange=false) {
  const ref=collection().doc(uid);
  return firebaseDb().runTransaction(async tx=>{const snapshot=await tx.get(ref);if(!snapshot.exists)throw new Error('USER_NOT_FOUND');
    const patch=profilePatch(typeof fields==='function'?fields(snapshot.data()):fields,allowRoleChange);tx.update(ref,patch);return {...snapshot.data(),...patch};});
}
/** Mua (hoặc mặc/tháo, khi có equipSlot) món trong cửa hàng Yên: kiểm tra số dư và trừ tiền trong cùng một giao dịch. */
/** Mua bằng EXP (pay='xp', trừ thẳng vào xp) hoặc Yên nạp (pay='yen', giá ₫ quy ra Yên theo tỉ giá rate). Mua bằng Yên được ghi vào sổ ví. */
/** requestId (nút Gợi ý): bấm lại / gửi lại cùng một mã thì không trừ lần hai, chỉ trả về số dư hiện tại. */
export async function buyShopItem(uid:string,itemId:string,equipSlot?:string,pay:PayWith='xp',rate=170,requestId?:string){
  const ref=collection().doc(uid);
  return firebaseDb().runTransaction(async tx=>{const snapshot=await tx.get(ref);if(!snapshot.exists)throw new Error('USER_NOT_FOUND');
    if(requestId&&snapshot.data()!.lastShopRequest===requestId)return {user:snapshot.data()!,repeated:true};
    const result=equipSlot!==undefined?applyEquip(snapshot.data()!,equipSlot,itemId):applyPurchase(snapshot.data()!,itemId,pay,rate);if('error' in result)return result;
    tx.update(ref,requestId?{...result.patch,lastShopRequest:requestId}:result.patch);
    const spentYen=(Number(snapshot.data()!.coins)||0)-(result.patch.coins??(Number(snapshot.data()!.coins)||0));
    if(spentYen>0)tx.set(firebaseDb().collection('wallet_tx').doc(),{uid,type:'shop',item:itemId,amountYen:-spentYen,rate,at:new Date().toISOString()});
    return {user:{...snapshot.data(),...result.patch}};});
}
/**
 * Chuyển một lần sang ví mới: Yên chỉ giữ phần đã nạp (tổng sổ ví wallet_tx), Yên thưởng cũ đổi sang EXP.
 * Chạy trong transaction nên hai yêu cầu cùng lúc không đổi hai lần.
 */
export async function migrateUserWallet(uid:string){
  const ref=collection().doc(uid);
  return firebaseDb().runTransaction(async tx=>{const snapshot=await tx.get(ref);const u=snapshot.data();if(!u||u.walletV2)return u||{};
    const rows=await tx.get(firebaseDb().collection('wallet_tx').where('uid','==',uid));
    const sum=rows.docs.reduce((a,d)=>a+(Number(d.data().amountYen)||0),0);
    const patch=migrateWallet(u,sum);tx.update(ref,patch);return {...u,...patch};});
}
/** Gộp EXP khả dụng cũ vào xp một lần (xem mergeExp), trong transaction nên không cộng hai lần. */
export async function mergeUserExp(uid:string){
  const ref=collection().doc(uid);
  return firebaseDb().runTransaction(async tx=>{const u=(await tx.get(ref)).data();if(!u||u.expMerged)return u||{};
    const patch=mergeExp(u);tx.update(ref,patch);return {...u,...patch};});
}
// Học viên cũ chưa có mã được cấp ngay khi admin mở danh sách.
// Danh sách cho trang Quản trị: chỉ các trường màn hình dùng. Tiến độ gửi dạng mảng cùng độ dài (hai app chỉ đếm số mục):
// gửi nguyên hồ sơ thì vài chục học viên học nhiều là vượt 4,5MB một phản hồi của Vercel và trang không tải được.
const ADMIN_FIELDS=['uid','memberCode','name','email','username','avatar','role','isVip','vipUntil','coins','xp','streak','targetLevel','createdAt','lastLoginAt','lastLoginDevice','lastSeenAt','lastActiveDate'];
const COUNT_FIELDS=['vocabStatus','kanjiStatus','grammarStatus','studyDays','completedLessons'];
const MAX_LIST_AVATAR=30_000;
export function adminUserRow(u:any){
  const row={...u};
  for(const key of COUNT_FIELDS){let v=u[key];try{if(typeof v==='string')v=JSON.parse(v);}catch{v=null;}row[key]=Array(v&&typeof v==='object'?Object.keys(v).length:0).fill(0);}
  if(typeof u.avatar==='string'&&u.avatar.startsWith('data:')&&u.avatar.length>MAX_LIST_AVATAR)row.avatar=`/api/leaderboard/avatar/${encodeURIComponent(u.uid)}`;
  return row;
}
export async function getAllUsers(){const users=(await collection().select(...ADMIN_FIELDS,...COUNT_FIELDS).get()).docs.map(d=>adminUserRow(d.data()));
  for(const u of users)if(!u.memberCode&&u.uid)u.memberCode=await ensureMemberCode(u.uid).catch(()=>undefined);return users;}
// Dữ liệu riêng của học viên nằm ngoài app_users/{uid}. Sổ tiền (wallet_tx, topup_requests, affiliate_*) giữ lại để đối soát.
const PERSONAL_COLLECTIONS=['learning_profiles','shadowing_users','support_chats','user_notifications','user_alerts','announcement_reactions'];
/** Xoá hồ sơ và mọi dữ liệu học. blockReturn: tài khoản đăng nhập đã xoá, phiên cũ không được tạo lại hồ sơ. */
export async function deleteUserByUid(uid:string,blockReturn=false){
  const ref=collection().doc(uid);const previous=(await ref.get()).data();
  if(blockReturn)await deletedUsers().doc(uid).set({at:new Date().toISOString()});
  for(const name of PERSONAL_COLLECTIONS)await firebaseDb().recursiveDelete(firebaseDb().collection(name).doc(uid));
  await firebaseDb().recursiveDelete(ref);
  if(previous?.memberCode)await memberCodes().doc(previous.memberCode).delete().catch(()=>{});
  if(previous?.refCode)await firebaseDb().collection('ref_codes').doc(previous.refCode).delete().catch(()=>{});
  return previous?[previous]:[];
}
// Login by username: only the username field is matched (never the display name, which anyone can set),
// with an indexed query instead of reading every profile. Ambiguous legacy duplicates resolve to nobody.
export async function findUserByUsername(identifier:string){const key=normalizeUsername(identifier);if(!key)return null;
  const docs=(await collection().where('username','==',key).limit(2).get()).docs;return docs.length===1?docs[0].data():null;}
export async function isUsernameTaken(username:string,uid:string){const key=normalizeUsername(username);if(!key)return false;
  return (await collection().where('username','==',key).limit(2).get()).docs.some(d=>d.id!==uid);}
export const IMPORT_MAX_XP=20_000,IMPORT_MAX_DAYS=60;
export async function importBrowserProfile(uid:string,fields:any){
  const ref=collection().doc(uid);const patch=profilePatch(fields);delete patch.username;
  // One-time migration of guest progress kept in the browser. Values come from the client, so they are
  // capped: XP/coins to what a guest can plausibly earn, study days to real recent dates, streak to those days.
  // Study days are Vietnam calendar dates (same as guardProgress), not UTC dates.
  const today=vnDate();const oldest=vnDate(new Date(Date.now()-IMPORT_MAX_DAYS*86_400_000));
  if(patch.studyDays!==undefined){let days:any[]=[];try{days=JSON.parse(patch.studyDays);}catch{}patch.studyDays=JSON.stringify((Array.isArray(days)?days:[]).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=oldest&&d<=today));}
  const importedDays=(()=>{try{return JSON.parse(patch.studyDays||'[]').length;}catch{return 0;}})();
  if(patch.xp!==undefined)patch.xp=Math.min(patch.xp,IMPORT_MAX_XP);
  // Yên là tiền nạp thật: hồ sơ khách trong trình duyệt không được mang Yên, lượt đóng băng hay mốc thưởng vào tài khoản.
  delete patch.coins;delete patch.streakFreezes;delete patch.yenLevel;delete patch.yenRoadmapDay;delete patch.xpPoints;delete patch.hints;delete patch.walletV2;delete patch.wxp;delete patch.mxp;delete patch.cxp;delete patch.lastStudyDay;
  if(patch.streak!==undefined)patch.streak=Math.min(patch.streak,importedDays);
  delete patch.xpToday;
  return firebaseDb().runTransaction(async tx=>{const snapshot=await tx.get(ref);const previous=snapshot.data();if(!previous)throw new Error('USER_NOT_FOUND');if(previous.profileMigrationVersion>=1)return previous;
    const incoming=Number(patch.xp)||0;const existing=Number(previous.xp)||0;
    // Preserve a server profile that has already accumulated more progress.
    const merged={...previous,...(incoming>=existing?patch:{}),xp:Math.max(existing,incoming),role:previous.role,isVip:previous.isVip||false,profileMigrationVersion:1};
    for(const key of ['studyDays','completedLessons']){const parse=(v:any)=>{try{return JSON.parse(v||'[]');}catch{return [];}};merged[key]=JSON.stringify([...new Set([...parse(previous[key]),...parse(patch[key])])]);}
    for(const key of ['vocabStatus','grammarStatus','kanjiStatus']){const parse=(v:any)=>{try{return JSON.parse(v||'{}');}catch{return {};}};merged[key]=JSON.stringify({...parse(patch[key]),...parse(previous[key])});}
    merged.streak=Math.max(Number(previous.streak)||0,Number(patch.streak)||0);
    tx.set(ref,clean(merged));return merged;
  });
}
