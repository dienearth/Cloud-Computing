import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Firestore } from '@google-cloud/firestore'

initializeApp({ credential: applicationDefault() })
const db = new Firestore()
const emails = process.argv.slice(2)
if (emails.length !== 3) throw new Error('Usage: npm run seed:users -w backend -- owner@email member@email outsider@email')
for (const email of emails) {
  const normalized = email.trim().toLowerCase()
  const user = await getAuth().getUserByEmail(normalized)
  await db.collection('users').doc(user.uid).set({ userId: user.uid, emailNormalized: normalized, fullName: user.displayName ?? normalized.split('@')[0] })
  console.info(`Created StudyFlow profile for ${normalized}`)
}
