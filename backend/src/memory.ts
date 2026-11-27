import type { Key, Member, Page, Project, Store, Task, User } from './model.js'

export const demoUsers: User[] = [
  { userId: 'a', emailNormalized: 'an@studyflow.example', fullName: 'Nguyễn Minh An' },
  { userId: 'b', emailNormalized: 'binh@studyflow.example', fullName: 'Trần Gia Bình' },
  { userId: 'c', emailNormalized: 'chi@studyflow.example', fullName: 'Lê Minh Chi' },
]

function page<T extends object>(items: T[], keyOf: (item: T) => Key, next?: Key): Page<T> {
  const start = next ? items.findIndex(item => {
    const key = keyOf(item)
    return Object.entries(next).every(([name, value]) => key[name] === value)
  }) + 1 : 0
  const slice = items.slice(start, start + 30)
  return { items: slice, next: start + 30 < items.length ? keyOf(slice.at(-1)!) : undefined }
}

export function memory(seed = false): Store {
  const projects = new Map<string, Project>()
  const members = new Map<string, Member>()
  const tasks = new Map<string, Task>()
  const key = (projectId: string, id: string) => JSON.stringify([projectId, id])
  if (seed) {
    const createdAt = new Date().toISOString()
    const projectId = 'cloud-study'
    projects.set(projectId, { projectId, name: 'Đồ án Điện toán đám mây',
      description: 'Thiết kế và triển khai ứng dụng quản lý công việc học tập trên Google Cloud.',
      ownerId: 'a', createdAt, updatedAt: createdAt })
    for (const userId of ['a', 'b']) members.set(key(projectId, userId), {
      projectId, userId, role: userId === 'a' ? 'OWNER' : 'MEMBER', joinedAt: createdAt,
    })
    const titles = ['Thiết kế kiến trúc Google Cloud', 'Xây dựng luồng đăng nhập', 'Chuẩn bị nội dung thuyết trình']
    titles.forEach((title, index) => {
      const taskId = 'task-' + (index + 1)
      const dueAt = new Date(Date.now() + [24, -2, 72][index] * 3600_000).toISOString()
      const assigneeId = index === 2 ? 'b' : 'a'
      tasks.set(key(projectId, taskId), { taskId, projectId, title, description: '',
        assigneeId, dueAt, dueSortKey: dueAt + '#' + taskId,
        status: index === 2 ? 'DONE' : index === 0 ? 'IN_PROGRESS' : 'TODO', priority: index === 1 ? 'HIGH' : 'MEDIUM',
        createdBy: 'a', createdAt, updatedAt: createdAt, revision: taskId,
        completedAt: index === 2 ? createdAt : undefined,
      })
    })
  }
  return {
    user: async id => demoUsers.find(user => user.userId === id),
    userByEmail: async email => demoUsers.find(user => user.emailNormalized === email),
    createUser: async user => { demoUsers.push(user) },
    project: async id => projects.get(id),
    member: async (id, user) => members.get(key(id, user)),
    task: async (id, task) => tasks.get(key(id, task)),
    projects: async (userId, next) => page([...members.values()].filter(m => m.userId === userId), m => ({ userId, projectId: m.projectId }), next),
    members: async (projectId, next) => page([...members.values()].filter(m => m.projectId === projectId), m => ({ projectId, userId: m.userId }), next),
    tasks: async (projectId, next) => page([...tasks.values()].filter(t => t.projectId === projectId), t => ({ projectId, taskId: t.taskId }), next),
    assigned: async (assigneeId, next) => page([...tasks.values()].filter(t => t.assigneeId === assigneeId)
      .sort((a, b) => a.dueSortKey!.localeCompare(b.dueSortKey!)),
      t => ({ assigneeId, projectId: t.projectId, taskId: t.taskId, dueSortKey: t.dueSortKey! }), next),
    async createProject(project, owner) {
      projects.set(project.projectId, project)
      members.set(key(owner.projectId, owner.userId), owner)
    },
    async updateProject(project) { projects.set(project.projectId, project) },
    async deleteProject(projectId) {
      projects.delete(projectId)
      for (const [k, m] of members) if (m.projectId === projectId) members.delete(k)
      for (const [k, t] of tasks) if (t.projectId === projectId) tasks.delete(k)
    },
    async addMember(member) {
      const id = key(member.projectId, member.userId)
      if (members.has(id)) return false
      members.set(id, member)
      return true
    },
    async saveTask(task, revision) {
      const id = key(task.projectId, task.taskId)
      if (tasks.get(id)?.revision !== revision) return false
      tasks.set(id, task)
      return true
    },
  }
}
