import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { auth, db, firebaseConfigured } from './services/firebase';

type Session = { user: User | null; role: string | null; ready: boolean };
export function useFirebaseSession(): Session {
 const [session,setSession]=useState<Session>({user:null,role:null,ready:!firebaseConfigured});
 useEffect(()=>{const firebaseAuth=auth;const firestore=db;if(!firebaseAuth||!firestore){setSession({user:null,role:null,ready:true});return;}return onAuthStateChanged(firebaseAuth,async user=>{if(!user){setSession({user:null,role:null,ready:true});return;}try{const snap=await getDoc(doc(firestore,'users',user.uid));setSession({user,role:snap.exists()?String(snap.data().role||'customer'):'customer',ready:true});}catch{setSession({user,role:null,ready:true});}});},[]);
 return session;
}
export function AdminGate({ children }: { children: ReactNode }) {
 const session=useFirebaseSession();
 if(!firebaseConfigured)return <>{children}</>;
 if(!session.ready)return <main className="store-page"><p>Checking administrator access…</p></main>;
 if(session.user&&session.role==='admin')return <>{children}</>;
 return <main className="store-page auth-page"><div className="auth-card"><ShieldCheck/><span className="eyebrow">PROTECTED ADMIN AREA</span><h1>Administrator sign in</h1><p>Use an account assigned the admin role by an authorized Firebase Admin SDK process.</p><AuthForm onDone={()=>window.location.reload()}/><Link to="/">Return to storefront</Link></div></main>;
}
export function DeliveryPartnerGate({children}:{children:ReactNode}){
 const session=useFirebaseSession();if(!firebaseConfigured)return <>{children}</>;if(!session.ready)return <main className="store-page"><p>Checking delivery access…</p></main>;if(session.user&&session.role==='deliveryPartner')return <>{children}</>;
 return <main className="store-page auth-page"><div className="auth-card"><ShieldCheck/><span className="eyebrow">DELIVERY PARTNER ACCESS</span><h1>Sign in to your route.</h1><p>Only an account assigned the deliveryPartner role can access customer delivery details.</p><AuthForm onDone={()=>window.location.reload()}/><Link to="/">Return to storefront</Link></div></main>;
}
export function CustomerGate({children}:{children:ReactNode}){
 const session=useFirebaseSession();if(!firebaseConfigured)return <>{children}</>;if(!session.ready)return <main className="store-page"><p>Checking your account…</p></main>;if(session.user)return <>{children}</>;
 return <main className="store-page auth-page"><div className="auth-card"><span className="eyebrow">YOUR MDR ACCOUNT</span><h1>Sign in to continue.</h1><p>Order history and customer details are shown only to the signed-in account.</p><Link className="button button-dark" to="/account">Sign in or register <ArrowRight size={15}/></Link></div></main>;
}
export function AccountAccess() {
 const session=useFirebaseSession(); const [mode,setMode]=useState<'login'|'register'>('login'); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
 const firebaseAuth=auth; const firestore=db;
 if(!firebaseConfigured||!firebaseAuth||!firestore)return <main className="store-page checkout-page"><span className="eyebrow">LOCAL PREVIEW ACCOUNT</span><h1>Your MDR account</h1><p className="page-lede">Firebase Web App configuration is required to enable secure account sign-in. Local demo profile and order history are available in the account section.</p><Link className="button button-dark" to="/orders">View local orders <ArrowRight size={15}/></Link><p className="field-note">Add the registered Web App values in `.env.local`, then restart Vite to enable account authentication.</p></main>;
 if(!session.ready)return <main className="store-page"><p>Loading your account…</p></main>;
 if(session.user)return <main className="store-page checkout-page"><span className="eyebrow">SIGNED IN</span><h1>Welcome back.</h1><p className="page-lede">{session.user.displayName||session.user.email} · {session.role==='admin'?'Administrator':'Customer'}</p><div className="account-grid"><section className="form-panel"><h2>Your account</h2><p>Orders are visible only to your signed-in account.</p><Link to="/orders">Order history <ArrowRight size={15}/></Link><Link to="/">Continue shopping</Link><button className="button button-outline" onClick={()=>void signOut(firebaseAuth)}><LogOut size={15}/> Sign out</button></section></div></main>;
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setBusy(true);setError('');const data=new FormData(e.currentTarget);const email=String(data.get('email'));const password=String(data.get('password'));try{if(mode==='register'){const credential=await createUserWithEmailAndPassword(firebaseAuth,email,password);await setDoc(doc(firestore,'users',credential.user.uid),{uid:credential.user.uid,email,name:String(data.get('name')||''),role:'customer',createdAt:new Date().toISOString()});}else await signInWithEmailAndPassword(firebaseAuth,email,password);}catch(err){setError(err instanceof Error?err.message:'Unable to sign in. Check your details and Firebase Auth settings.');}finally{setBusy(false);}};
 return <main className="store-page checkout-page"><div className="auth-card"><span className="eyebrow">YOUR MDR ACCOUNT</span><h1>{mode==='login'?'Welcome back.':'Join the table.'}</h1><p>Sign in to keep track of your orders and delivery details.</p><form className="auth-form" onSubmit={submit}>{mode==='register'&&<label>Your name<input name="name" required autoComplete="name"/></label>}<label>Email<input name="email" type="email" required autoComplete="email"/></label><label>Password<input name="password" type="password" required minLength={6} autoComplete={mode==='login'?'current-password':'new-password'}/></label>{error&&<p className="form-error">{error}</p>}<button className="button button-dark full-btn" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':'Create customer account'} <ArrowRight size={15}/></button></form><button className="auth-toggle" onClick={()=>{setMode(mode==='login'?'register':'login');setError('')}}>{mode==='login'?"New to MDR? Create an account":"Already have an account? Sign in"}</button></div></main>;
}
function AuthForm({onDone}:{onDone:()=>void}){const [error,setError]=useState('');const [busy,setBusy]=useState(false);const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(!auth)return;const d=new FormData(e.currentTarget);setBusy(true);setError('');try{await signInWithEmailAndPassword(auth,String(d.get('email')),String(d.get('password')));onDone();}catch(err){setError(err instanceof Error?err.message:'Sign in failed.');}finally{setBusy(false);}};return <form className="auth-form" onSubmit={submit}><label>Email<input type="email" name="email" required/></label><label>Password<input type="password" name="password" required/></label>{error&&<p className="form-error">{error}</p>}<button className="button button-dark full-btn" disabled={busy}>{busy?'Checking…':'Sign in'}</button></form>;}
