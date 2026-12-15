import { collection, doc, onSnapshot, query, where, writeBatch, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import type { DeliveryArea, Product, SiteSettings, StoreOrder } from '../data';

export function watchProducts(includeHidden: boolean, callback: (items: Product[]) => void, failed: () => void): Unsubscribe | undefined {
 if(!db)return;
 const ref=collection(db,'products');
 return onSnapshot(includeHidden?ref:query(ref,where('isActive','==',true)),snap=>callback(snap.docs.map(d=>({id:d.id,...d.data()} as Product))),failed);
}
export function watchDeliveryAreas(callback:(items:DeliveryArea[])=>void,failed:()=>void):Unsubscribe|undefined{
 if(!db)return;
 return onSnapshot(collection(db,'deliveryAreas'),snap=>callback(snap.docs.map(d=>({id:d.id,...d.data()} as DeliveryArea))),failed);
}
export function watchPublicSettings(callback:(settings:Partial<SiteSettings>)=>void,failed:()=>void):Unsubscribe|undefined{if(!db)return;return onSnapshot(doc(db,'siteSettings','public'),snap=>callback(snap.exists()?snap.data() as Partial<SiteSettings>:{}),failed);}
export function watchOrders(userId:string|null,isAdmin:boolean,callback:(items:StoreOrder[])=>void,failed:()=>void):Unsubscribe|undefined{
 if(!db||!userId)return;
 const ref=collection(db,'orders');
 return onSnapshot(isAdmin?ref:query(ref,where('userId','==',userId)),snap=>callback(snap.docs.map(d=>{const x=d.data();const address=x.deliveryAddress||{};return{id:d.id,userId:x.userId,deliveryPartnerId:x.deliveryPartnerId||undefined,name:x.customerDetails?.name||x.name||'',mobile:x.customerDetails?.mobile||x.mobile||'',email:x.customerDetails?.email||x.email||'',pincode:address.pincode||x.pincode||'',address:typeof address==='string'?address:[address.house,address.street,address.area,address.city].filter(Boolean).join(', ')||x.address||'',items:(x.products||x.items||[]).map((it:Record<string,unknown>)=>({productId:String(it.productId||''),name:String(it.name||''),qty:Number(it.qty||0),price:Number(it.price||0)})),subtotal:Number(x.subtotal||0),deliveryCharge:Number(x.deliveryCharge||0),total:Number(x.totalAmount||x.total||0),paymentMethod:String(x.paymentMethod||''),paymentStatus:String(x.paymentStatus||'pending') as StoreOrder['paymentStatus'],status:String(x.orderStatus||x.status||'placed') as StoreOrder['status'],createdAt:x.createdAt?.toDate?x.createdAt.toDate().toISOString():String(x.createdAt||'')};})),failed);
}
function cleanDoc<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
 return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
export async function writeCatalog(next:Product[],previous:Product[]){if(!db)return;const batch=writeBatch(db);const current=new Map(next.map(p=>[p.id,p]));for(const p of next)batch.set(doc(db,'products',p.id),cleanDoc(p));for(const p of previous)if(!current.has(p.id))batch.delete(doc(db,'products',p.id));await batch.commit();}
export async function writeAreas(next:DeliveryArea[],previous:DeliveryArea[]){if(!db)return;const batch=writeBatch(db);const current=new Map(next.map(a=>[a.id,a]));for(const a of next)batch.set(doc(db,'deliveryAreas',a.id),cleanDoc(a));for(const a of previous)if(!current.has(a.id))batch.delete(doc(db,'deliveryAreas',a.id));await batch.commit();}
export async function writePublicSettings(settings:SiteSettings){if(!db)return;const {setDoc}=await import('firebase/firestore');await setDoc(doc(db,'siteSettings','public'),cleanDoc(settings),{merge:true});}
export async function writeOrder(order:StoreOrder,previous:StoreOrder){if(!db)return;if(order.status!==previous.status){if(order.status==='cancelled')await cancelRemoteOrder(order.id);else await updateRemoteOrderStatus(order.id,order.status);}if(order.deliveryPartnerId!==previous.deliveryPartnerId&&order.deliveryPartnerId)await assignRemotePartner(order.id,order.deliveryPartnerId);}
export async function createRemoteOrder(payload:{address:Record<string,string>;items:{productId:string;qty:number}[];paymentMethod:'cod'}){if(!functions)throw new Error('Firebase Functions is unavailable.');const call=httpsCallable<typeof payload,Record<string,unknown>>(functions,'createOrder');return (await call(payload)).data;}
export async function updateRemoteOrderStatus(orderId:string,status:StoreOrder['status']){if(!functions)throw new Error('Firebase Functions is unavailable.');const call=httpsCallable<{orderId:string;status:string},{ok:boolean}>(functions,'updateOrderStatus');return (await call({orderId,status})).data;}
export async function assignRemotePartner(orderId:string,partnerId:string){if(!functions)throw new Error('Firebase Functions is unavailable.');const call=httpsCallable<{orderId:string;partnerId:string},{ok:boolean}>(functions,'assignDeliveryPartner');return (await call({orderId,partnerId})).data;}
export async function cancelRemoteOrder(orderId:string){if(!functions)throw new Error('Firebase Functions is unavailable.');const call=httpsCallable<{orderId:string},{ok:boolean}>(functions,'cancelOrder');return (await call({orderId})).data;}
