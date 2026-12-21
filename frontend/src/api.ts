export interface Todo {
  id: string
  title: string
  completed: boolean
  created_at: string
}

const endpoint = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '') + '/todos'

async function request<T>(path = '', method = 'GET', data?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(endpoint + path, {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error('Mất kết nối. Hãy tải lại danh sách để kiểm tra.')
  }
  if (response.status === 204) return undefined as T
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload === null) {
    throw new Error(payload?.error || 'Không thể xử lý yêu cầu. Hãy thử lại.')
  }
  return payload as T
}

export const api = {
  list: () => request<Todo[]>(),
  create: (title: string) => request<Todo>('', 'POST', { title }),
  update: (id: string, changes: Partial<Pick<Todo, 'title' | 'completed'>>) =>
    request<Todo>('/' + id, 'PATCH', changes),
  remove: (id: string) => request<void>('/' + id, 'DELETE'),
}
