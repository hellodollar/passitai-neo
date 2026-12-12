import { defineStore, getActivePinia } from 'pinia'
import { ref, shallowRef } from 'vue'

import { fetchSyncManifest, normalizeSyncSubjectCodes } from '@/api/sync'
import type {
  PaperDetail,
  PracticeResource,
  PracticeSubmission,
  SyncManifest,
  SyncManifestDiff,
  UserSubjectProfile,
} from '@/types'
import { createSessionGuard } from '@/utils/session-guard'
import {
  createEmptySyncManifestDiff,
  diffSyncManifest,
  indexManifestPaperVersions,
} from '@/utils/sync-manifest'

type HomeSnapshot = {
  profile?: {
    profile: UserSubjectProfile
    recentVolume: NonNullable<UserSubjectProfile['recentVolume']>
    loadedAt: number
  }
  resources?: { resources: PracticeResource[]; loadedAt: number }
}

export type SyncManifestResult = {
  notModified: boolean
  manifest: SyncManifest | null
  diff: SyncManifestDiff
}

/** 增量同步清单与公开题集版本缓存：支持 ETag / 304 与单题集精准失效。 */
export const useSyncManifestStore = defineStore('sync-manifest', () => {
  const manifest = shallowRef<SyncManifest | null>(null)
  const etag = ref<string | null>(null)
  const isLoaded = ref(false)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const lastDiff = shallowRef<SyncManifestDiff | null>(null)

  const guard = createSessionGuard()
  let lastQueryKey = ''
  let lastSyncAt: number | null = null
  const snapshots = new Map<string, HomeSnapshot>()
  let submitted: { data: PracticeSubmission; at: number } | undefined

  function homeSnapshot(code: string) {
    let snapshot = snapshots.get(code)
    if (!snapshot) {
      snapshot = {}
      snapshots.set(code, snapshot)
    }
    return snapshot
  }

  function invalidateProfile(code?: string) {
    for (const [key, snapshot] of snapshots) {
      if (!code || key === code) snapshots.set(key, { resources: snapshot.resources })
    }
  }

  function invalidateResources(code: string) {
    snapshots.delete(code)
  }

  function rememberSubmission(data: PracticeSubmission) {
    submitted = { data, at: Date.now() }
  }

  function takeSubmission(paperId: string, submissionId: string) {
    const entry = submitted
    submitted = undefined
    if (!entry || Date.now() - entry.at >= 30_000) return null
    return entry.data.paperId === paperId && entry.data.id === submissionId ? entry.data : null
  }

  async function syncHome(codes: readonly string[]) {
    if (
      !pending &&
      !error.value &&
      lastSyncAt !== null &&
      Date.now() - lastSyncAt < 30_000 &&
      normalizeSyncSubjectCodes(codes).join(',') === lastQueryKey
    ) {
      return null
    }
    return sync(codes)
  }

  let paperVersions = new Map<string, string>()
  const paperCache = new Map<string, { contentVersion: string; paper: PaperDetail }>()

  let pending:
    | {
        key: string
        isCurrent: () => boolean
        signal?: AbortSignal
        promise: Promise<SyncManifestResult | null>
      }
    | undefined
  const paperRequests = new Map<
    string,
    { version: string | undefined; isCurrent: () => boolean; promise: Promise<PaperDetail> }
  >()

  function sync(
    subjectCodes: readonly string[] = [],
    signal?: AbortSignal,
  ): Promise<SyncManifestResult | null> {
    const normalizedCodes = normalizeSyncSubjectCodes(subjectCodes)
    const queryKey = normalizedCodes.join(',')
    if (signal?.aborted) return Promise.resolve(null)
    if (pending?.key === queryKey && pending.signal === signal && pending.isCurrent()) {
      return pending.promise
    }
    const promise = loadManifest(normalizedCodes, queryKey, signal).finally(() => {
      if (pending?.promise === promise) pending = undefined
    })
    pending = { key: queryKey, signal, promise, isCurrent: guard.captureRead() }
    return promise
  }

  async function loadManifest(normalizedCodes: string[], queryKey: string, external?: AbortSignal) {
    const requestEtag = queryKey === lastQueryKey ? etag.value : null
    const { signal, isCurrent } = guard.start()
    const controller = new AbortController()
    const cancel = () => controller.abort()
    external?.addEventListener('abort', cancel)
    signal.addEventListener('abort', cancel)
    isLoading.value = true
    error.value = null

    try {
      const result = await fetchSyncManifest({
        subjectCodes: normalizedCodes,
        etag: requestEtag,
        signal: controller.signal,
      })
      if (!isCurrent() || controller.signal.aborted) return null

      lastSyncAt = Date.now()
      lastQueryKey = queryKey
      etag.value = result.etag ?? (result.notModified ? requestEtag : null)

      if (result.notModified) {
        const diff = createEmptySyncManifestDiff()
        lastDiff.value = diff
        isLoaded.value = true
        return { notModified: true, manifest: manifest.value, diff }
      }

      const diff = diffSyncManifest(manifest.value, result.data)
      for (const code of diff.changedProfileSubjects) invalidateProfile(code)
      for (const code of diff.changedResourceSubjects) {
        const snapshot = snapshots.get(code)
        if (snapshot) delete snapshot.resources
      }
      for (const code of snapshots.keys()) {
        if (!normalizedCodes.includes(code)) snapshots.delete(code)
      }
      manifest.value = result.data
      paperVersions = indexManifestPaperVersions(result.data)
      lastDiff.value = diff
      isLoaded.value = true

      for (const [id, cached] of paperCache) {
        if (paperVersions.get(id) !== cached.contentVersion) paperCache.delete(id)
      }

      return { notModified: false, manifest: result.data, diff }
    } catch {
      if (isCurrent() && !controller.signal.aborted) error.value = '同步清单加载失败'
      return null
    } finally {
      external?.removeEventListener('abort', cancel)
      signal.removeEventListener('abort', cancel)
      if (isCurrent()) isLoading.value = false
    }
  }

  function getCachedPaper(paperId: string): PaperDetail | null {
    const expectedVersion = paperVersions.get(paperId)
    if (!expectedVersion) return null
    const cached = paperCache.get(paperId)
    if (!cached || cached.contentVersion !== expectedVersion) {
      paperCache.delete(paperId)
      return null
    }
    return cached.paper
  }

  function loadPaper(paperId: string, fetchDetail: () => Promise<PaperDetail>) {
    const cached = getCachedPaper(paperId)
    if (cached) return Promise.resolve(cached)
    const version = paperVersions.get(paperId)
    const active = paperRequests.get(paperId)
    if (active && active.version === version && active.isCurrent()) return active.promise

    const isCurrent = guard.captureRead()
    const promise = fetchDetail()
      .then((paper) => {
        if (
          version &&
          isCurrent() &&
          paper.id === paperId &&
          paperRequests.get(paperId)?.promise === promise &&
          paperVersions.get(paperId) === version
        ) {
          paperCache.set(paperId, { contentVersion: version, paper })
        }
        return paper
      })
      .finally(() => {
        if (paperRequests.get(paperId)?.promise === promise) paperRequests.delete(paperId)
      })
    paperRequests.set(paperId, { version, promise, isCurrent })
    return promise
  }

  function reset() {
    guard.reset()
    pending = undefined
    paperRequests.clear()
    lastSyncAt = null
    submitted = undefined
    snapshots.clear()
    manifest.value = null
    etag.value = null
    isLoaded.value = false
    isLoading.value = false
    error.value = null
    lastDiff.value = null
    lastQueryKey = ''
    paperVersions = new Map()
    paperCache.clear()
  }

  return {
    manifest,
    etag,
    isLoaded,
    isLoading,
    error,
    lastDiff,
    sync,
    syncHome,
    homeSnapshot,
    invalidateProfile,
    invalidateResources,
    captureWrite: guard.captureWrite,
    rememberSubmission,
    takeSubmission,
    getCachedPaper,
    loadPaper,
    reset,
  }
})

/** 写请求发出前固定会话，成功后即使已离页也要淘汰受影响的首页数据。 */
export function captureHomeUpdate() {
  const pinia = getActivePinia()
  const store = pinia && useSyncManifestStore(pinia)
  const isCurrent = store?.captureWrite()
  return () => (isCurrent?.() ? store : undefined)
}
