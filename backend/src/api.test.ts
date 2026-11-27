import assert from 'node:assert/strict'
import { test } from 'node:test'
import { request } from './api.js'
import { memory } from './memory.js'

test('MVP project membership, task transitions, deadlines and authorization', async () => {
  const store = memory()
  const call = (userId: string | undefined, method: string, url: string, body?: object) =>
    request(store, { userId, method, url, rawBody: JSON.stringify(body) })
  assert.equal((await call(undefined, 'GET', '/me')).status, 401)
  const profile = await call('a', 'GET', '/me')
  assert.match(JSON.stringify(profile.data), /Nguyễn Minh An/)
  const project = await call('a', 'POST', '/projects', { name: 'Đồ án mới' })
  assert.equal(project.status, 201)
  const path = '/projects/' + (project.data as { projectId: string }).projectId
  assert.equal((await call('c', 'GET', path)).status, 404)
  assert.equal((await call('a', 'POST', path + '/members', { email: ' BINH@studyflow.example ' })).status, 201)
  assert.equal((await call('a', 'POST', path + '/members', { email: 'binh@studyflow.example' })).status, 409)
  assert.equal((await call('a', 'POST', path + '/tasks', { title: 'Việc không hợp lệ', assigneeId: 'c' })).status, 400)

  const first = await call('a', 'POST', path + '/tasks', {
    title: 'Thiết kế API', assigneeId: 'b', dueAt: new Date(Date.now() + 86400_000).toISOString(),
  })
  assert.equal(first.status, 201)
  const taskPath = path + '/tasks/' + (first.data as { taskId: string }).taskId
  const second = await call('a', 'POST', path + '/tasks', {
    title: 'Chuẩn bị demo', assigneeId: 'b', dueAt: new Date(Date.now() - 60000).toISOString(),
  })
  assert.equal(second.status, 201)
  const summary = (await call('b', 'GET', '/dashboard/summary')).data as { dueSoon: unknown[]; overdue: unknown[] }
  assert.equal(summary.dueSoon.length, 1)
  assert.equal(summary.overdue.length, 1)
  assert.equal((await call('c', 'GET', taskPath)).status, 404)
  assert.equal((await call('b', 'PATCH', taskPath, { title: 'Không cho sửa' })).status, 403)
  assert.equal((await call('b', 'PATCH', taskPath + '/status', { status: 'DONE' })).status, 409)
  assert.equal((await call('b', 'PATCH', taskPath + '/status', { status: 'IN_PROGRESS' })).status, 200)
  const concurrent = await Promise.all([
    call('b', 'PATCH', taskPath + '/status', { status: 'DONE' }),
    call('b', 'PATCH', taskPath + '/status', { status: 'TODO' }),
  ])
  assert.deepEqual(concurrent.map(result => result.status).sort(), [200, 409])
  const current = (await call('b', 'GET', taskPath)).data as { status: string }
  if (current.status === 'TODO') await call('b', 'PATCH', taskPath + '/status', { status: 'IN_PROGRESS' })
  await call('b', 'PATCH', taskPath + '/status', { status: 'DONE' })
  assert.deepEqual((await call('a', 'GET', path + '/progress')).data, { totalTasks: 2, doneTasks: 1, completionPercent: 50 })
  const reopened = await call('b', 'PATCH', taskPath + '/status', { status: 'IN_PROGRESS' })
  assert.equal(reopened.status, 200)
  assert.equal('completedAt' in (reopened.data as object), false)
  assert.equal((await call('a', 'GET', path + '/tasks?cursor=invalid')).status, 400)
  assert.equal((await call('b', 'DELETE', path)).status, 403)
  assert.equal((await call('a', 'DELETE', path)).status, 200)
  assert.equal((await call('a', 'GET', path)).status, 404)
})

test('project listing paginates without repeating items', async () => {
  const store = memory()
  for (let i = 0; i < 31; i++) {
    assert.equal((await request(store, { method: 'POST', url: '/projects', userId: 'a',
      rawBody: JSON.stringify({ name: 'Dự án ' + i }) })).status, 201)
  }
  type Result = { items: { projectId: string }[]; nextCursor: string | null }
  const first = (await request(store, { method: 'GET', url: '/projects', userId: 'a' })).data as Result
  const second = (await request(store, { method: 'GET', url: '/projects?cursor=' + first.nextCursor, userId: 'a' })).data as Result
  assert.equal(first.items.length, 30)
  assert.equal(second.items.length, 1)
  assert.equal(second.nextCursor, null)
  assert.equal(new Set([...first.items, ...second.items].map(item => item.projectId)).size, 31)
})
