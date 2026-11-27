import { randomUUID } from 'node:crypto'
import type { Key, Member, Page, Project, Status, Store, Task } from './model.js'

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

const missing = () => new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.')
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.')
const bad = (message: string) => new ApiError(400, 'BAD_REQUEST', message)
const conflict = (message: string) => new ApiError(409, 'CONFLICT', message)
const now = () => new Date().toISOString()
const transitions: Record<Status, Status[]> = { TODO: ['IN_PROGRESS'], IN_PROGRESS: ['TODO', 'DONE'], DONE: ['IN_PROGRESS'] }

function field(body: Record<string, unknown>, name: string, limit: number, required = false) {
  const value = body[name]
  if (value === undefined && !required) return undefined
  if (typeof value !== 'string' || value.trim().length > limit || (required && !value.trim())) {
    throw bad(`Giá trị ${name} không hợp lệ.`)
  }
  return value.trim()
}

function cursor(value: string | null, keys: string[], partition: string, id: string): Key | undefined {
  if (value === null) return undefined
  try {
    if (value.length > 2048 || !/^[\w-]+$/.test(value)) throw Error()
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString()) as Key
    if (Object.keys(decoded).length !== keys.length || decoded[partition] !== id ||
        !keys.every(key => typeof decoded[key] === 'string' && decoded[key].length)) throw Error()
    return decoded
  } catch { throw bad('Mã phân trang không hợp lệ.') }
}

async function all<T>(load: (next?: Key) => Promise<Page<T>>) {
  const items: T[] = []
  let next: Key | undefined
  do {
    const page = await load(next)
    items.push(...page.items)
    next = page.next
  } while (next)
  return items
}

function list<T>(page: Page<T>) {
  return { items: page.items, nextCursor: page.next ? Buffer.from(JSON.stringify(page.next)).toString('base64url') : null }
}

function publicTask({ revision: _revision, dueSortKey: _sortKey, ...item }: Task) { return item }

export async function request(store: Store, input: { userId?: string; userEmail?: string; userName?: string; method: string; url: string; rawBody?: string }) {
  try {
    const { userId, method } = input
    if (!userId) throw new ApiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập.')
    const url = new URL(input.url, 'http://localhost')
    const path = url.pathname.split('/').filter(Boolean)
    const next = url.searchParams.get('cursor')
    let body: Record<string, unknown> = {}
    if (method === 'POST' || method === 'PATCH') {
      if ((input.rawBody?.length ?? 0) > 16000) throw bad('Dữ liệu quá dài.')
      try { body = JSON.parse(input.rawBody ?? '') } catch { throw bad('Cần gửi JSON hợp lệ.') }
      if (!body || Array.isArray(body) || typeof body !== 'object') throw bad('Cần gửi một đối tượng JSON.')
    }

    const ok = (data: unknown, status = 200) => ({ status, data })
    if (method === 'POST' && url.pathname === '/register') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
      if (!fullName) throw bad('Vui lòng nhập họ và tên.')
      const existing = await store.user(userId)
      if (existing) return ok(existing)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const newUser = { userId, emailNormalized: email, fullName }
      await store.createUser(newUser)
      return ok(newUser, 201)
    }

    let user = await store.user(userId)
    if (!user) {
      const email = (input.userEmail ?? (typeof body.email === 'string' ? body.email : '')).trim().toLowerCase()
      const name = (input.userName ?? (typeof body.fullName === 'string' ? body.fullName : '')).trim() || email.split('@')[0] || 'Thành viên'
      if (email || name) {
        user = { userId, emailNormalized: email, fullName: name }
        await store.createUser(user)
      } else {
        throw new ApiError(403, 'PROFILE_REQUIRED', 'Tài khoản chưa có hồ sơ StudyFlow.')
      }
    }
    if (method === 'GET' && url.pathname === '/me') return ok(user)
    if (method === 'GET' && url.pathname === '/dashboard/summary') {
      const assigned = await all(key => store.assigned(userId, key))
      const projects = await all(key => store.projects(userId, key))
      const clock = Date.now()
      const pending = assigned.filter(task => task.status !== 'DONE' && task.dueAt)
      return ok({
        projectCount: projects.length, assignedCount: assigned.length,
        doneCount: assigned.filter(task => task.status === 'DONE').length,
        assigned: assigned.map(publicTask),
        overdue: pending.filter(task => Date.parse(task.dueAt!) < clock).map(publicTask),
        dueSoon: pending.filter(task => {
          const delta = Date.parse(task.dueAt!) - clock
          return delta >= 0 && delta <= 48 * 3600_000
        }).map(publicTask),
      })
    }
    if (path[0] !== 'projects') throw missing()
    const [, projectId, collection, taskId, action] = path
    if (path.length === 1 && method === 'POST') {
      const time = now()
      const project: Project = {
        projectId: randomUUID(), name: field(body, 'name', 120, true)!,
        description: field(body, 'description', 2000) ?? '', ownerId: userId, createdAt: time, updatedAt: time,
      }
      await store.createProject(project, { projectId: project.projectId, userId, role: 'OWNER', joinedAt: time })
      return ok(project, 201)
    }
    if (path.length === 1 && method === 'GET') {
      const page = await store.projects(userId, cursor(next, ['userId', 'projectId'], 'userId', userId))
      const items = await Promise.all(page.items.map(row => store.project(row.projectId)))
      return ok(list({ items: items.filter(Boolean), next: page.next }))
    }
    const membership = projectId && await store.member(projectId, userId)
    if (!membership) throw missing()
    const project = await store.project(projectId)
    if (!project) throw missing()
    const owner = () => { if (membership.role !== 'OWNER') throw forbidden() }
    if (path.length === 2 && method === 'GET') return ok(project)
    if (path.length === 2 && method === 'PATCH') {
      owner()
      const updated = { ...project, name: body.name === undefined ? project.name : field(body, 'name', 120, true)!,
        description: field(body, 'description', 2000) ?? project.description, updatedAt: now() }
      await store.updateProject(updated)
      return ok(updated)
    }
    if (path.length === 2 && method === 'DELETE') {
      owner()
      await store.deleteProject(projectId)
      return ok({ message: 'Đã xóa dự án thành công.' })
    }
    if (path.length === 3 && collection === 'progress' && method === 'GET') {
      const tasks = await all(key => store.tasks(projectId, key))
      const doneTasks = tasks.filter(task => task.status === 'DONE').length
      return ok({ totalTasks: tasks.length, doneTasks, completionPercent: tasks.length ? Math.round(doneTasks / tasks.length * 100) : 0 })
    }
    if (path.length === 3 && collection === 'members') {
      if (method === 'GET') {
        const page = await store.members(projectId, cursor(next, ['projectId', 'userId'], 'projectId', projectId))
        const items = await Promise.all(page.items.map(async row => ({ ...row, profile: await store.user(row.userId) })))
        return ok(list({ items, next: page.next }))
      }
      if (method === 'POST') {
        owner()
        const email = field(body, 'email', 254, true)!.toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email không hợp lệ.')
        const profile = await store.userByEmail(email)
        if (!profile) throw missing()
        const member: Member = { projectId, userId: profile.userId, role: 'MEMBER', joinedAt: now() }
        if (!await store.addMember(member)) throw conflict('Tài khoản đã là thành viên.')
        return ok({ ...member, profile }, 201)
      }
    }
    if (collection !== 'tasks') throw missing()
    if (path.length === 3 && method === 'GET') {
      const page = await store.tasks(projectId, cursor(next, ['projectId', 'taskId'], 'projectId', projectId))
      return ok(list({ ...page, items: page.items.map(publicTask) }))
    }
    if (path.length === 3 && method === 'POST') {
      owner()
      const time = now()
      const task = await taskFields(store, {
        projectId, taskId: randomUUID(), title: '', description: '', status: 'TODO', priority: 'MEDIUM',
        createdBy: userId, createdAt: time, updatedAt: time, revision: randomUUID(),
      }, body, true)
      if (!await store.saveTask(task)) throw conflict('Nhiệm vụ đã tồn tại.')
      return ok(publicTask(task), 201)
    }
    if (!taskId || path.length > 5) throw missing()
    const task = await store.task(projectId, taskId)
    if (!task) throw missing()
    if (path.length === 4 && method === 'GET') return ok(publicTask(task))
    if (method !== 'PATCH') throw missing()
    let updated: Task = { ...task, updatedAt: now(), revision: randomUUID() }
    if (path.length === 4) {
      owner()
      updated = await taskFields(store, updated, body)
    } else if (action === 'status') {
      if (membership.role !== 'OWNER' && task.assigneeId !== userId) throw forbidden()
      const status = body.status
      if (status !== 'TODO' && status !== 'IN_PROGRESS' && status !== 'DONE') throw bad('Trạng thái không hợp lệ.')
      if (status === task.status) return ok(publicTask(task))
      if (!transitions[task.status].includes(status)) throw conflict('Không thể chuyển sang trạng thái đã chọn.')
      updated.status = status
      if (status === 'DONE') updated.completedAt = now()
      else delete updated.completedAt
    } else throw missing()
    if (!await store.saveTask(updated, task.revision)) throw conflict('Nhiệm vụ vừa thay đổi. Hãy tải lại.')
    return ok(publicTask(updated))
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    return { status: error.status, data: { code: error.code, message: error.message } }
  }
}

async function taskFields(store: Store, task: Task, body: Record<string, unknown>, creating = false) {
  if (creating || body.title !== undefined) task.title = field(body, 'title', 160, true)!
  task.description = field(body, 'description', 2000) ?? task.description
  if (body.priority !== undefined) {
    if (body.priority !== 'LOW' && body.priority !== 'MEDIUM' && body.priority !== 'HIGH') throw bad('Mức ưu tiên không hợp lệ.')
    task.priority = body.priority
  }
  if (body.assigneeId === null) delete task.assigneeId
  else if (body.assigneeId !== undefined) {
    const id = field(body, 'assigneeId', 100, true)!
    if (!await store.member(task.projectId, id)) throw bad('Người phụ trách phải thuộc dự án.')
    task.assigneeId = id
  }
  if (body.dueAt === null) delete task.dueAt
  else if (body.dueAt !== undefined) {
    const value = field(body, 'dueAt', 40, true)!
    const date = new Date(value)
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) || !Number.isFinite(+date) || date.toISOString() !== value) {
      throw bad('Thời hạn phải ở định dạng ISO UTC.')
    }
    task.dueAt = date.toISOString()
  }
  if (task.assigneeId) task.dueSortKey = `${task.dueAt ?? 'NO_DUE'}#${task.taskId}`
  else delete task.dueSortKey
  return task
}
