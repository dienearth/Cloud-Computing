import { request } from './api.js'
import { dynamo } from './dynamo.js'

type Event = {
  rawPath: string; rawQueryString?: string; body?: string; isBase64Encoded?: boolean
  requestContext: { requestId: string; http: { method: string }; authorizer?: { jwt?: { claims?: Record<string, string> } } }
}

export async function handler(event: Event) {
  const context = event.requestContext
  const claims = context.authorizer?.jwt?.claims
  let result
  try {
    result = await request(dynamo, {
      userId: claims?.token_use === 'access' ? claims.sub : undefined,
      url: event.rawPath + (event.rawQueryString ? '?' + event.rawQueryString : ''),
      method: context.http.method,
      rawBody: event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body,
    })
  } catch (error) {
    console.error(JSON.stringify({ requestId: context.requestId, errorType: error instanceof Error ? error.name : 'Unknown' }))
    result = { status: 500, data: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp lỗi. Hãy thử lại.' } }
  }
  console.info(JSON.stringify({ requestId: context.requestId, method: context.http.method, status: result.status }))
  return { statusCode: result.status, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(result.data) }
}
