import { defineStore } from 'pinia'
import { ref } from 'vue'

import { fetchSyncManifest, normalizeSyncSubjectCodes } from '@/api/sync'
import type { PaperDetail, SyncManifest, SyncManifestDiff } from '@/types'
import { createSessionGuard } from '@/utils/session-guard'
import {
  createEmptySyncManifestDiff,
  diffSyncManifest,
  indexManifestPaperVersions,
} from '@/utils/sync-manifest'

export type SyncManifestResult = {
  notModified: boolean
  manifest: SyncManifest | null
  diff: SyncManifestDiff
}

/** 增量同步清单与公开题集版本缓存：支持 ETag / 304 与单题集精准失效。 */
export const useSyncManifestStore = defineStore('sync-manifest', () => {
  const manifest = ref<SyncManifest | null>(null)
  const etag = ref<string | null>(null)
  const isLoaded = ref(false)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const lastDiff = ref<SyncManifestDiff | null>(null)

  const guard = createSessionGuard()
  let lastQueryKey = ''
  let paperVersions = new Map<string, string>()
  const paperCache = new Map<string, { contentVersion: string; paper: PaperDetail }>()

  async function sync(
    subjectCodes: readonly string[] = [],
    signal?: AbortSignal,
  ): Promise<SyncManifestResult | null> {
    const normalizedCodes = normalizeSyncSubjectCodes(subjectCodes)
    const queryKey = normalizedCodes.join(',')
    const requestEtag = queryKey === lastQueryKey ? etag.value : null
    const isCurrent = guard.captureRead()
    isLoading.value = true
    error.value = null

    try {
      const result = await fetchSyncManifest({
        subjectCodes: normalizedCodes,
        etag: requestEtag,
        signal,
      })
      if (!isCurrent()) return null

      lastQueryKey = queryKey
      if (result.etag) etag.value = result.etag

      if (result.notModified) {
        const diff = createEmptySyncManifestDiff()
        lastDiff.value = diff
        isLoaded.value = true
        return { notModified: true, manifest: manifest.value, diff }
      }

      const diff = diffSyncManifest(manifest.value, result.data)
      manifest.value = result.data
      paperVersions = indexManifestPaperVersions(result.data)
      lastDiff.value = diff
      isLoaded.value = true

      for (const paperId of diff.changedPaperIds) paperCache.delete(paperId)
      for (const paperId of diff.removedPaperIds) paperCache.delete(paperId)

      return { notModified: false, manifest: result.data, diff }
    } catch {
      if (isCurrent()) error.value = '同步清单加载失败'
      return null
    } finally {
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

  function setCachedPaper(paper: PaperDetail) {
    const contentVersion = paperVersions.get(paper.id)
    if (!contentVersion) return
    paperCache.set(paper.id, { contentVersion, paper })
  }

  function reset() {
    guard.reset()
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
    getCachedPaper,
    setCachedPaper,
    reset,
  }
})
