import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();
const db=getFirestore();
type RequestItem={productId:string;qty:number};
type Address={name:string;mobile:string;email?:string;pincode:string;house:string;street:string;area:string;landmark?:string;state?:string;instructions?:string};

export const createOrder=onCall({region:'asia-south1',enforceAppCheck:true},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in before ordering.');
 const input=request.data as {address:Address;items:RequestItem[];paymentMethod?:string};
 if(!input?.address||!Array.isArray(input.items)||input.items.length<1||input.items.length>25)throw new HttpsError('invalid-argument','Order details are incomplete.');
 const a=input.address;
 if(!/^\d{6}$/.test(a.pincode)||!a.name||!/^\+?[0-9 -]{10,15}$/.test(a.mobile)||!a.house||!a.street||!a.area)throw new HttpsError('invalid-argument','Please provide a valid contact and delivery address.');
 if(input.paymentMethod!=='cod')throw new HttpsError('failed-precondition','Online payments are not configured.');
 const orderRef=db.collection('orders').doc();
 const result=await db.runTransaction(async tx=>{
  const areaQuery=db.collection('deliveryAreas').where('pincode','==',a.pincode).where('isServiceable','==',true).limit(1);
  const areaSnap=await tx.get(areaQuery);
  const area=areaSnap.empty?{city:a.state||'',minimumOrderValue:0,deliveryCharge:0,freeDeliveryThreshold:null}:areaSnap.docs[0].data();
  const publicSettings=await tx.get(db.collection('siteSettings').doc('public'));
  if(publicSettings.data()?.cashOnDeliveryEnabled!==true)throw new HttpsError('failed-precondition','Cash on Delivery is not enabled by MDR yet.');
  const quantities=new Map<string,number>();for(const item of input.items){if(!item.productId||!Number.isInteger(item.qty)||item.qty<1)throw new HttpsError('invalid-argument','Invalid product quantity.');const qty=(quantities.get(item.productId)||0)+item.qty;if(qty>50)throw new HttpsError('invalid-argument','Maximum quantity per product is 50.');quantities.set(item.productId,qty);}
  const normalizedItems=[...quantities].map(([productId,qty])=>({productId,qty}));
  const productRefs=normalizedItems.map(item=>db.collection('products').doc(item.productId));
  const productSnaps=await Promise.all(productRefs.map(ref=>tx.get(ref)));
  let subtotal=0;const orderItems:Record<string,unknown>[]=[];
  for(let i=0;i<productSnaps.length;i++){
   const snap=productSnaps[i];const item=normalizedItems[i];if(!snap.exists)throw new HttpsError('not-found','A selected product is unavailable.');const p=snap.data()!;
   if(p.isActive!==true||typeof p.price!=='number'||p.price<=0)throw new HttpsError('failed-precondition','A selected product is not currently available to order.');
   if(typeof p.stockQuantity==='number'){if(p.stockQuantity<item.qty)throw new HttpsError('failed-precondition',`${p.name} is out of stock.`);tx.update(snap.ref,{stockQuantity:p.stockQuantity-item.qty});}
   subtotal+=p.price*item.qty;orderItems.push({productId:snap.id,name:p.name,qty:item.qty,price:p.price,weight:p.weight||''});
  }
  const minimum=Number(area.minimumOrderValue)||0;if(subtotal<minimum)throw new HttpsError('failed-precondition',`Minimum order value is ${minimum}.`);
  const freeThreshold=typeof area.freeDeliveryThreshold==='number'?area.freeDeliveryThreshold:null;const deliveryCharge=freeThreshold!==null&&subtotal>=freeThreshold?0:Number(area.deliveryCharge)||0;
  const order={orderId:orderRef.id,userId:request.auth!.uid,customerDetails:{name:a.name,mobile:a.mobile,email:a.email||''},deliveryAddress:{...a,city:area.city},products:orderItems,subtotal,deliveryCharge,discount:0,totalAmount:subtotal+deliveryCharge,paymentMethod:'Cash on Delivery',paymentStatus:'pending',orderStatus:'placed',deliveryPartnerId:null,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()};
  tx.create(orderRef,order);return {id:orderRef.id,...order,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 });
 return result;
});

export const cancelOrder=onCall({region:'asia-south1',enforceAppCheck:true},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in to manage orders.');const orderId=String(request.data?.orderId||'');if(!orderId)throw new HttpsError('invalid-argument','Order ID is required.');
 const ref=db.collection('orders').doc(orderId);const user=await db.collection('users').doc(request.auth.uid).get();const isAdmin=user.data()?.role==='admin';await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(!snap.exists)throw new HttpsError('not-found','Order not found.');const order=snap.data()!;const isOwner=order.userId===request.auth?.uid;if(!isAdmin&&!isOwner)throw new HttpsError('permission-denied','This order belongs to another account.');if(!['placed','confirmed'].includes(String(order.orderStatus)))throw new HttpsError('failed-precondition','This order can no longer be cancelled.');const items=Array.isArray(order.products)?order.products as {productId:string;qty:number}[]:[];const refs=items.map(item=>db.collection('products').doc(item.productId));const products=await Promise.all(refs.map(productRef=>tx.get(productRef)));for(let i=0;i<products.length;i++){const product=products[i];const quantity=Number(items[i].qty)||0;if(product.exists&&typeof product.data()?.stockQuantity==='number')tx.update(product.ref,{stockQuantity:product.data()!.stockQuantity+quantity});}tx.update(ref,{orderStatus:'cancelled',updatedAt:FieldValue.serverTimestamp()});});return {ok:true};
});

export const updateOrderStatus=onCall({region:'asia-south1',enforceAppCheck:true},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in to manage deliveries.');const user=await db.collection('users').doc(request.auth.uid).get();const role=user.data()?.role;const {orderId,status}=request.data||{};const valid=['confirmed','processing','packed','shipped','delivered'];if(!valid.includes(status))throw new HttpsError('invalid-argument','Invalid order status.');
 const ref=db.collection('orders').doc(String(orderId||''));const snap=await ref.get();if(!snap.exists)throw new HttpsError('not-found','Order not found.');const order=snap.data()!;if(role!=='admin'&&!(role==='deliveryPartner'&&order.deliveryPartnerId===request.auth.uid))throw new HttpsError('permission-denied','You are not assigned to this order.');const transitions:Record<string,string[]>={placed:['confirmed'],confirmed:['processing'],processing:['packed'],packed:['shipped'],shipped:['delivered']};if(!transitions[String(order.orderStatus)]?.includes(status))throw new HttpsError('failed-precondition','That order status transition is not allowed.');if(role==='deliveryPartner'&&!['shipped','delivered'].includes(status))throw new HttpsError('permission-denied','Delivery partners can only update pickup and delivery progress.');await ref.update({orderStatus:status,updatedAt:FieldValue.serverTimestamp()});return {ok:true};
});

export const assignDeliveryPartner=onCall({region:'asia-south1',enforceAppCheck:true},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in to assign deliveries.');const admin=await db.collection('users').doc(request.auth.uid).get();if(admin.data()?.role!=='admin')throw new HttpsError('permission-denied','Only an admin may assign delivery partners.');const orderId=String(request.data?.orderId||'');const partnerId=String(request.data?.partnerId||'');if(!orderId||!partnerId)throw new HttpsError('invalid-argument','Order and delivery partner are required.');const partner=await db.collection('users').doc(partnerId).get();if(!partner.exists||partner.data()?.role!=='deliveryPartner')throw new HttpsError('failed-precondition','The selected user is not an authorized delivery partner.');const ref=db.collection('orders').doc(orderId);if(!(await ref.get()).exists)throw new HttpsError('not-found','Order not found.');await ref.update({deliveryPartnerId:partnerId,updatedAt:FieldValue.serverTimestamp()});return {ok:true};
});
