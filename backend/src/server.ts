import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { request } from './api.js'
import { firestore } from './firestore.js'
import { memory } from './memory.js'

const isDemo = process.env.STUDYFLOW_DEMO === 'true'
if (!isDemo) initializeApp({ credential: applicationDefault() })
const store = isDemo ? memory(true) : firestore
const origins = (process.env.CORS_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)
const port = Number(process.env.PORT ?? 8080)

http.createServer(async (req, res) => {
  const requestId = randomUUID()
  const origin = req.headers.origin
  if (origin && origins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  }
  if (req.method === 'OPTIONS') { res.writeHead(origin && !origins.includes(origin) ? 403 : 204).end(); return }
  if (req.url === '/healthz') { res.writeHead(200).end('ok'); return }
  let status = 500
  try {
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of req) {
      length += chunk.length
      if (length > 16384) { status = 413; throw new Error('Body too large') }
      chunks.push(chunk)
    }
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
    let userId: string | undefined
    let userEmail: string | undefined
    let userName: string | undefined
    if (isDemo && bearer && /^demo-[abc]$/.test(bearer)) {
      userId = bearer.slice(5)
    } else if (!isDemo && bearer) {
      try {
        const decoded = await getAuth().verifyIdToken(bearer)
        userId = decoded.uid
        userEmail = decoded.email
        userName = (decoded as { name?: string }).name
      } catch (err) { console.warn('Token verification failed:', err) }
    }
    const result = await request(store, {
      userId, userEmail, userName,
      method: req.method ?? 'GET',
      url: req.url ?? '/',
      rawBody: Buffer.concat(chunks).toString('utf8')
    })
    status = result.status
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(result.data))
  } catch (error) {
    console.error(JSON.stringify({ requestId, errorType: error instanceof Error ? error.name : 'Unknown' }))
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ code: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR', message: status === 413 ? 'Dữ liệu quá dài.' : 'Máy chủ gặp lỗi.' }))
  }
  console.info(JSON.stringify({ requestId, method: req.method, status }))
}).listen(port, '0.0.0.0', () => console.info(`StudyFlow API listening on ${port}`))
