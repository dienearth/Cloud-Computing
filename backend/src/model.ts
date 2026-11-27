export type Status = 'TODO' | 'IN_PROGRESS' | 'DONE'
export type User = { userId: string; emailNormalized: string; fullName: string }
export type Project = { projectId: string; name: string; description: string; ownerId: string; createdAt: string; updatedAt: string }
export type Member = { projectId: string; userId: string; role: 'OWNER' | 'MEMBER'; joinedAt: string }
export type Task = {
  projectId: string; taskId: string; title: string; description: string
  status: Status; priority: 'LOW' | 'MEDIUM' | 'HIGH'; assigneeId?: string
  dueAt?: string; dueSortKey?: string; completedAt?: string
  createdBy: string; createdAt: string; updatedAt: string; revision: string
}
export type Key = Record<string, string>
export type Page<T> = { items: T[]; next?: Key }
export interface Store {
  user(id: string): Promise<User | undefined>
  userByEmail(email: string): Promise<User | undefined>
  createUser(user: User): Promise<void>
  project(id: string): Promise<Project | undefined>
  member(projectId: string, userId: string): Promise<Member | undefined>
  task(projectId: string, taskId: string): Promise<Task | undefined>
  projects(userId: string, next?: Key): Promise<Page<Member>>
  members(projectId: string, next?: Key): Promise<Page<Member>>
  tasks(projectId: string, next?: Key): Promise<Page<Task>>
  assigned(userId: string, next?: Key): Promise<Page<Task>>
  createProject(project: Project, owner: Member): Promise<void>
  updateProject(project: Project): Promise<void>
  deleteProject(projectId: string): Promise<void>
  addMember(member: Member): Promise<boolean>
  saveTask(task: Task, revision?: string): Promise<boolean>
}
