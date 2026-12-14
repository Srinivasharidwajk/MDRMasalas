// Run from an authorized admin workstation with Google Application Default Credentials.
// Usage: node scripts/set-role.cjs person@example.com admin
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const [email, role] = process.argv.slice(2);
if (!email || !['admin', 'deliveryPartner', 'customer'].includes(role)) {
  console.error('Usage: node scripts/set-role.cjs <email> <admin|deliveryPartner|customer>');
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), projectId: process.env.GCLOUD_PROJECT || 'mdrmasala-83860' });
async function run() {
  const user = await getAuth().getUserByEmail(email);
  await getFirestore().collection('users').doc(user.uid).set({ uid: user.uid, email: user.email, role, updatedAt: new Date().toISOString() }, { merge: true });
  console.log(`Assigned ${role} role to ${email}.`);
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
