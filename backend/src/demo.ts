import { createServer } from 'node:http'
import { request } from './api.js'
import { demoUsers, memory } from './memory.js'

const store = memory(true)
const port = Number(process.env.DEMO_PORT ?? 8787)

createServer(async (req, res) => {
  try {
    const auth = req.headers.authorization?.match(/^Bearer demo-([abc])$/)
    const userId = demoUsers.find(user => user.userId === auth?.[1])?.userId
    const result = await request(store, {
      userId, method: req.method ?? 'GET', url: req.url ?? '/',
      rawBody: await readBody(req),
    })
    res.writeHead(result.status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(result.data))
  } catch {
    if (!res.destroyed) res.writeHead(500).end(JSON.stringify({ message: 'Máy chủ demo gặp lỗi.' }))
  }
}).listen(port, '127.0.0.1', () => console.info('StudyFlow demo API at http://127.0.0.1:' + port))

async function readBody(req: AsyncIterable<Buffer>) {
  let body = ''
  for await (const chunk of req) {
    body += chunk.toString()
    if (body.length > 16000) return body
  }
  return body
}
