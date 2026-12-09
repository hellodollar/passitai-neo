import { currentSessionToken } from '@/utils/auth/session'

export type SessionTokenGetter = () => string | null | undefined

export type GuardedRequest = {
  signal: AbortSignal
  isCurrent: () => boolean
}

/**
 * 会话与请求竞态守卫：统一收拢「纪元递增 + 会话令牌校验 + AbortController 取消」。
 * - captureRead：只允许写入未被重置、且期间没有本地写入的缓存（Store 读取守卫）；
 * - captureWrite：只受会话重置/切换影响，不被自身写入作废（Store 写入或弹窗非互斥操作守卫）；
 * - start：开启新的独占请求，自动中止上一次 start() 的 AbortController 并推进纪元，返回 { signal, isCurrent }；
 * - noteWrite：本地写入作废在途读取；
 * - reset：会话切换、弹层关闭或组件卸载时中止在途请求并作废一切既有守卫。
 */
export function createSessionGuard(getToken: SessionTokenGetter = currentSessionToken) {
  let resetCount = 0
  let writeCount = 0
  let requestCount = 0
  let controller: AbortController | null = null

  function abortCurrent() {
    controller?.abort()
    controller = null
  }

  function reset() {
    resetCount++
    writeCount++
    requestCount++
    abortCurrent()
  }

  function noteWrite() {
    writeCount++
  }

  function captureRead() {
    const capturedReset = resetCount
    const capturedWrite = writeCount
    const token = getToken() ?? null
    return () =>
      capturedReset === resetCount && capturedWrite === writeCount && token === (getToken() ?? null)
  }

  function captureWrite() {
    const capturedReset = resetCount
    const token = getToken() ?? null
    return () => capturedReset === resetCount && token === (getToken() ?? null)
  }

  function start(): GuardedRequest {
    abortCurrent()
    const currentController = new AbortController()
    controller = currentController
    const capturedReset = resetCount
    const capturedRequest = ++requestCount
    const token = getToken() ?? null
    return {
      signal: currentController.signal,
      isCurrent: () =>
        !currentController.signal.aborted &&
        capturedReset === resetCount &&
        capturedRequest === requestCount &&
        token === (getToken() ?? null),
    }
  }

  return { captureRead, captureWrite, start, noteWrite, reset }
}
