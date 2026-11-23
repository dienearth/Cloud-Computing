import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import type { Key, Member, Page, Project, Store, Task, User } from './model.js'

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
})
const table = { users: process.env.USERS_TABLE!, projects: process.env.PROJECTS_TABLE!,
  members: process.env.MEMBERS_TABLE!, tasks: process.env.TASKS_TABLE! }

async function get<T>(name: string, key: Key) {
  const result = await client.send(new GetCommand({ TableName: name, Key: key, ConsistentRead: true }))
  return result.Item as T | undefined
}

async function query<T>(name: string, key: string, value: string, next?: Key, index?: string): Promise<Page<T>> {
  const result = await client.send(new QueryCommand({
    TableName: name, IndexName: index, KeyConditionExpression: '#key = :value',
    ExpressionAttributeNames: { '#key': key }, ExpressionAttributeValues: { ':value': value },
    ExclusiveStartKey: next, Limit: 30, ConsistentRead: index ? undefined : true,
  }))
  return { items: (result.Items ?? []) as T[], next: result.LastEvaluatedKey as Key | undefined }
}

async function putIf(command: PutCommand) {
  try {
    await client.send(command)
    return true
  } catch (error) {
    if (error instanceof Error && error.name === 'ConditionalCheckFailedException') return false
    throw error
  }
}

export const dynamo: Store = {
  user: userId => get<User>(table.users, { userId }),
  userByEmail: async email => (await query<User>(table.users, 'emailNormalized', email, undefined, 'ByEmail')).items[0],
  project: projectId => get<Project>(table.projects, { projectId }),
  member: (projectId, userId) => get<Member>(table.members, { projectId, userId }),
  task: (projectId, taskId) => get<Task>(table.tasks, { projectId, taskId }),
  projects: (userId, next) => query(table.members, 'userId', userId, next, 'ByUser'),
  members: (projectId, next) => query(table.members, 'projectId', projectId, next),
  tasks: (projectId, next) => query(table.tasks, 'projectId', projectId, next),
  assigned: (userId, next) => query(table.tasks, 'assigneeId', userId, next, 'ByAssignee'),
  async createProject(project, owner) {
    await client.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: table.projects, Item: project, ConditionExpression: 'attribute_not_exists(projectId)' } },
      { Put: { TableName: table.members, Item: owner, ConditionExpression: 'attribute_not_exists(projectId)' } },
    ] }))
  },
  async updateProject(project) {
    await client.send(new PutCommand({ TableName: table.projects, Item: project }))
  },
  addMember: member => putIf(new PutCommand({
    TableName: table.members, Item: member, ConditionExpression: 'attribute_not_exists(projectId)',
  })),
  saveTask: (task, revision) => putIf(new PutCommand({
    TableName: table.tasks, Item: task,
    ConditionExpression: revision ? 'revision = :revision' : 'attribute_not_exists(projectId)',
    ExpressionAttributeValues: revision ? { ':revision': revision } : undefined,
  })),
}
