import { FetchError, ofetch, type FetchOptions } from 'ofetch'

import { AUTH_INVALIDATED_EVENT, STORAGE_KEYS } from '@/constants/app'
import type { ApiEnvelope, AuthSession } from '@/types'
import { currentSessionToken } from '@/utils/auth/session'
import { readStorage, removeStorage } from '@/utils/storage'
import { showErrorToast } from '@/utils/toast'

const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim()
const apiBase = configuredApiBase || '/api'

const FALLBACK_MESSAGE = '请求失败，请稍后重试'
const NETWORK_MESSAGE = '网络连接失败，请检查网络后重试'

// 认证动作接口：登录/注册是公开接口，登出需要鉴权但由 auth.logout 自行完成本地登出；
// 这些接口的 401 不应触发全局会话失效广播（避免重复清理/跳转）。
const AUTH_ROUTES = ['/login', '/register', '/logout']

type RequestOptions = FetchOptions<'json'> & {
  /** 请求失败时是否弹出全局错误提示，默认关闭，避免后台同步等静默请求被打扰 */
  notify?: boolean
}

export type ConditionalRequestResult<T> =
  | { notModified: true; etag: string | null }
  | { notModified: false; data: T; etag: string | null }

/** 统一请求错误：保留 HTTP 状态（网络/超时为 null）与可读文案 */
export class ApiError extends Error {
  status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** 会话已切换的请求不能继续修改界面或显示旧账号的错误。 */
export class SessionChangedError extends Error {
  constructor() {
    super('会话已切换')
    this.name = 'SessionChangedError'
  }
}

/** 取出请求实际使用的 Bearer（可能来自显式 header 或当前会话） */
function bearerToken(headers?: HeadersInit): string | null {
  const value = new Headers(headers).get('Authorization')
  return value?.startsWith('Bearer ') ? value.slice('Bearer '.length) : null
}

/** 认证端点按路径结尾精确匹配，避免把受保护路径误判为公共端点 */
function isAuthRoute(request: unknown): boolean {
  const raw = typeof request === 'string' ? request : request instanceof Request ? request.url : ''
  const path = raw.split('?')[0] ?? ''
  return AUTH_ROUTES.some((route) => path.endsWith(route))
}

/** 401 边界：仅当失败请求使用的正是当前持久化 token 时才清除，避免清掉新会话；只派发一次事件。 */
function invalidateSession(failedToken: string | null) {
  const session = readStorage<AuthSession | null>(STORAGE_KEYS.authSession, null)
  if (!session?.token || failedToken !== session.token) return
  removeStorage(STORAGE_KEYS.authSession)
  window.dispatchEvent(new Event(AUTH_INVALIDATED_EVENT))
}

function isAbortError(error: unknown, signal?: AbortSignal | null): boolean {
  if (signal?.aborted) return true
  if (error instanceof Error && error.name === 'AbortError') return true
  if (
    error instanceof FetchError &&
    error.cause instanceof Error &&
    error.cause.name === 'AbortError'
  ) {
    return true
  }
  return false
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  // ofetch 只在收到非 2xx 响应时触发 onResponseError；网络/超时错误在这里归一化。
  if (error instanceof FetchError) {
    if (!error.response) return new ApiError(NETWORK_MESSAGE)
    const message = (error.response._data as { message?: string } | undefined)?.message
    return new ApiError(message || FALLBACK_MESSAGE, error.response.status)
  }
  if (error instanceof Error && error.message) return new ApiError(error.message)
  return new ApiError(FALLBACK_MESSAGE)
}

const http = ofetch.create({
  baseURL: apiBase,
  onResponseError({ request, options, response }) {
    if (response.status === 401 && !isAuthRoute(request)) {
      invalidateSession(bearerToken(options.headers))
    }

    const message = (response._data as { message?: string } | undefined)?.message
    throw new ApiError(message || FALLBACK_MESSAGE, response.status)
  },
})

const rawHttp = ofetch.create({
  baseURL: apiBase,
})

function unwrapEnvelope<T>(result: ApiEnvelope<T> | undefined): T {
  // 成功正文为 { ok: true, data }；message 可省略，携带时必须是字符串。
  if (
    !result ||
    typeof result !== 'object' ||
    !('data' in result) ||
    result.ok !== true ||
    (result.message !== undefined && typeof result.message !== 'string')
  ) {
    throw new ApiError(FALLBACK_MESSAGE)
  }
  return result.data as T
}

export async function request<T>(url: string, options?: RequestOptions): Promise<T> {
  const { notify = false, ...fetchOptions } = options ?? {}
  const headers = new Headers(fetchOptions.headers)
  const token = currentSessionToken()
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  const requestToken = bearerToken(headers)
  fetchOptions.headers = headers

  try {
    const result = await http<ApiEnvelope<T>>(url, fetchOptions)

    if (!isAuthRoute(url) && requestToken && requestToken !== currentSessionToken()) {
      throw new SessionChangedError()
    }

    return unwrapEnvelope(result)
  } catch (error) {
    if (error instanceof SessionChangedError || isAbortError(error, fetchOptions.signal)) {
      throw error
    }
    if (
      !isAuthRoute(url) &&
      requestToken &&
      currentSessionToken() &&
      requestToken !== currentSessionToken()
    ) {
      throw new SessionChangedError()
    }
    const apiError = toApiError(error)
    // 全局唯一入口：需要展示给用户的接口在这里统一弹出错误提示
    if (notify) {
      showErrorToast(apiError.message)
    }
    throw apiError
  }
}

/** 支持 ETag / If-None-Match 条件请求：304 空响应体直接返回 notModified: true。 */
export async function requestConditional<T>(
  url: string,
  options?: RequestOptions,
): Promise<ConditionalRequestResult<T>> {
  const { notify = false, ...fetchOptions } = options ?? {}
  const headers = new Headers(fetchOptions.headers)
  const token = currentSessionToken()
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  const requestToken = bearerToken(headers)
  fetchOptions.headers = headers

  try {
    const response = await rawHttp.raw<ApiEnvelope<T>>(url, {
      ...fetchOptions,
      ignoreResponseError: true,
    })

    if (response.status === 401 && !isAuthRoute(url)) {
      invalidateSession(requestToken)
    }

    if (!isAuthRoute(url) && requestToken && requestToken !== currentSessionToken()) {
      throw new SessionChangedError()
    }

    const etag = response.headers.get('etag')
    if (response.status === 304) {
      return { notModified: true, etag }
    }

    if (!response.ok) {
      const message = (response._data as { message?: string } | undefined)?.message
      throw new ApiError(message || FALLBACK_MESSAGE, response.status)
    }

    return { notModified: false, data: unwrapEnvelope(response._data), etag }
  } catch (error) {
    if (error instanceof SessionChangedError || isAbortError(error, fetchOptions.signal)) {
      throw error
    }
    if (
      !isAuthRoute(url) &&
      requestToken &&
      currentSessionToken() &&
      requestToken !== currentSessionToken()
    ) {
      throw new SessionChangedError()
    }
    const apiError = toApiError(error)
    if (notify) {
      showErrorToast(apiError.message)
    }
    throw apiError
  }
}
