import { Firestore } from '@google-cloud/firestore'
import type { Key, Member, Page, Project, Store, Task, User } from './model.js'

const db = new Firestore()
const users = db.collection('users')
const projects = db.collection('projects')
const members = db.collection('members')
const tasks = db.collection('tasks')
const memberId = (projectId: string, userId: string) => `${projectId}_${userId}`
const taskId = (projectId: string, id: string) => `${projectId}_${id}`
const value = <T>(snap: import("@google-cloud/firestore").DocumentSnapshot): T | undefined => snap.exists ? snap.data() as T : undefined
const PAGE_SIZE = 30

async function page<T>(collection: import("@google-cloud/firestore").CollectionReference, field: string, id: string, sort: string, next?: Key): Promise<Page<T>> {
  let query = collection.where(field, '==', id).orderBy(sort).limit(PAGE_SIZE + 1)
  if (next) query = query.startAfter(next[sort])
  const snap = await query.get()
  const docs = snap.docs.slice(0, PAGE_SIZE)
  const last = docs.at(-1)?.data()
  return { items: docs.map(d => d.data() as T), next: snap.size > PAGE_SIZE && last ? { [field]: id, [sort]: last[sort] } : undefined }
}

export const firestore: Store = {
  user: async id => value<User>(await users.doc(id).get()),
  userByEmail: async email => (await users.where('emailNormalized', '==', email).limit(1).get()).docs[0]?.data() as User | undefined,
  createUser: async user => { await users.doc(user.userId).set(user) },
  project: async id => value<Project>(await projects.doc(id).get()),
  member: async (projectId, userId) => value<Member>(await members.doc(memberId(projectId, userId)).get()),
  task: async (projectId, id) => value<Task>(await tasks.doc(taskId(projectId, id)).get()),
  projects: (userId, next) => page(members, 'userId', userId, 'projectId', next),
  members: (projectId, next) => page(members, 'projectId', projectId, 'userId', next),
  tasks: (projectId, next) => page(tasks, 'projectId', projectId, 'taskId', next),
  assigned: (userId, next) => page(tasks, 'assigneeId', userId, 'dueSortKey', next),
  async createProject(project, owner) {
    await db.runTransaction(async tx => {
      const ref = projects.doc(project.projectId)
      if ((await tx.get(ref)).exists) throw new Error('Project already exists')
      tx.create(ref, project)
      tx.create(members.doc(memberId(owner.projectId, owner.userId)), owner)
    })
  },
  async updateProject(project) { await projects.doc(project.projectId).set(Object.fromEntries(Object.entries(project).filter(([, v]) => v !== undefined))) },
  async deleteProject(projectId) {
    const memberDocs = await members.where('projectId', '==', projectId).get()
    const taskDocs = await tasks.where('projectId', '==', projectId).get()
    const batch = db.batch()
    batch.delete(projects.doc(projectId))
    memberDocs.docs.forEach(doc => batch.delete(doc.ref))
    taskDocs.docs.forEach(doc => batch.delete(doc.ref))
    await batch.commit()
  },
  async addMember(member) {
    return db.runTransaction(async tx => {
      const ref = members.doc(memberId(member.projectId, member.userId))
      if ((await tx.get(ref)).exists) return false
      tx.create(ref, member)
      return true
    })
  },
  async saveTask(task, revision) {
    return db.runTransaction(async tx => {
      const ref = tasks.doc(taskId(task.projectId, task.taskId))
      const existing = await tx.get(ref)
      if (revision ? !existing.exists || existing.data()?.revision !== revision : existing.exists) return false
      // Firestore rejects undefined values; optional properties are removed before writing.
      tx.set(ref, Object.fromEntries(Object.entries(task).filter(([, v]) => v !== undefined)))
      return true
    })
  },
}
