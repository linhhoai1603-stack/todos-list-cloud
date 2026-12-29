import { t as word, serverText } from './locale'
export interface Todo {
  id: string
  title: string
  description: string
  checklist: { title: string; done: boolean }[]
  completed: boolean
  created_at: string
  account_id: string
  status: Status
  priority: Priority
  category: string
  tags: string[]
  assignee: string | null
  due_at: string | null
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly'
  remind_minutes: number | null
  next_created: boolean
}

export type Status = 'todo' | 'doing' | 'done'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type Changes = Partial<
  Omit<Todo, 'account_id' | 'id' | 'created_at' | 'completed' | 'next_created'>
>
export type Role = 'admin' | 'manager' | 'member'
export type Team = { id: string; name: string; role: Role }
export type Person = Account & { role: Role }
export type Activity = { id: number; at: string; actor: string; action: string; detail: string }
export type Profile = { mfa: boolean; email: string | null; telegram: boolean; google: boolean }
export type Options = {
  push?: string | null
  ai?: boolean
  calendar?: string | null
  mfa: boolean
  turnstile: string | null
  google: boolean
  telegram: boolean
  mail: boolean
  mailpit_port?: number | null
}
export type Account = { id: string; username: string }
export type Credentials = { code?: string; challenge?: string; username: string; password: string }
export const endpoint = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export async function request<T>(path = '', method = 'GET', data?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(endpoint + path, {
      method,
      credentials: 'include',
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Daylist': '1' },
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error(
      word(
        'Mất kết nối. Hãy tải lại danh sách để kiểm tra.',
        'Connection lost. Reload the list to check.',
      ),
    )
  }
  if (response.status === 204) return undefined as T
  if (response.status === 401 && path === '/auth/me') return null as T
  if (response.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event('session-expired'))
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload === null) {
    throw new Error(
      (payload?.error && serverText(payload.error, 'Please check your input and try again.')) ||
        word('Không thể xử lý yêu cầu. Hãy thử lại.', 'Unable to process the request. Try again.'),
    )
  }
  return payload as T
}

export const api = {
  me: () => request<Account | null>('/auth/me'),
  auth: (mode: 'register' | 'login', data: Credentials) =>
    request<Account>('/auth/' + mode, 'POST', data),
  logout: () => request<void>('/auth/logout', 'POST'),
  options: () => request<Options>('/auth/options'),
  teams: () => request<Team[]>('/workspaces'),
  members: (id: string) => request<Person[]>('/workspaces/' + id + '/members'),
  profile: () => request<Profile>('/profile'),
}
export function tasks(team: string) {
  const scope = team ? '?workspace=' + encodeURIComponent(team) : ''
  return {
    restore: (id: string) => request('/todos/' + id + '/restore' + scope, 'POST'),
    trash: () => request<{ id: string; title: string; expires: string }[]>('/trash' + scope),
    comments: (id: string) =>
      request<{ id: number; author: string; body: string; at: string }[]>(
        '/todos/' + id + '/comments' + scope,
      ),
    comment: (id: string, body: string) =>
      request('/todos/' + id + '/comments' + scope, 'POST', { body }),
    list: () => request<Todo[]>('/todos' + scope),
    create: (data: Changes) => request<Todo>('/todos' + scope, 'POST', data),
    update: (id: string, data: Changes) => request<Todo>('/todos/' + id + scope, 'PATCH', data),
    remove: (id: string) => request<void>('/todos/' + id + scope, 'DELETE'),
    history: () => request<Activity[]>('/activity' + scope),
  }
}
