import type { SyncManifest, SyncManifestDiff, SyncManifestSubject } from '@/types'

export function createEmptySyncManifestDiff(): SyncManifestDiff {
  return {
    catalogChanged: false,
    changedProfileSubjects: [],
    changedResourceSubjects: [],
    changedPaperIds: [],
    removedPaperIds: [],
  }
}

function collectSubjectPaperVersions(subject: SyncManifestSubject): Map<string, string> {
  const versions = new Map<string, string>()
  for (const resource of subject.resources) {
    for (const paper of resource.papers) {
      versions.set(paper.paperId, paper.contentVersion)
    }
  }
  return versions
}

/** 对比新旧同步清单，定位目录、科目画像、练习资源与单份题集的精准变更。 */
export function diffSyncManifest(
  previous: SyncManifest | null,
  next: SyncManifest,
): SyncManifestDiff {
  if (!previous) return createEmptySyncManifestDiff()

  const catalogChanged = previous.catalogVersion !== next.catalogVersion
  const prevSubjects = new Map(previous.subjects.map((subject) => [subject.subjectCode, subject]))
  const changedProfileSubjects: string[] = []
  const changedResourceSubjects: string[] = []
  const changedPaperIds = new Set<string>()
  const removedPaperIds = new Set<string>()

  for (const nextSubject of next.subjects) {
    const prevSubject = prevSubjects.get(nextSubject.subjectCode)
    if (!prevSubject) continue

    if (prevSubject.profileVersion !== nextSubject.profileVersion) {
      changedProfileSubjects.push(nextSubject.subjectCode)
    }
    if (prevSubject.manifestVersion !== nextSubject.manifestVersion) {
      changedResourceSubjects.push(nextSubject.subjectCode)
    }

    const prevPapers = collectSubjectPaperVersions(prevSubject)
    const nextPapers = collectSubjectPaperVersions(nextSubject)

    for (const [paperId, prevVersion] of prevPapers) {
      const nextVersion = nextPapers.get(paperId)
      if (!nextVersion) {
        removedPaperIds.add(paperId)
      } else if (nextVersion !== prevVersion) {
        changedPaperIds.add(paperId)
      }
    }
  }

  return {
    catalogChanged,
    changedProfileSubjects,
    changedResourceSubjects,
    changedPaperIds: [...changedPaperIds],
    removedPaperIds: [...removedPaperIds],
  }
}

/** 从同步清单中索引全部公开题集的最新 contentVersion。 */
export function indexManifestPaperVersions(manifest: SyncManifest | null): Map<string, string> {
  const versions = new Map<string, string>()
  if (!manifest) return versions
  for (const subject of manifest.subjects) {
    for (const resource of subject.resources) {
      for (const paper of resource.papers) {
        versions.set(paper.paperId, paper.contentVersion)
      }
    }
  }
  return versions
}
