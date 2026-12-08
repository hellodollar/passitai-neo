import type { PracticeResourceType } from '@/generated/practice-resource-values'

export type SyncManifestPaper = {
  paperId: string
  contentVersion: string
  questionCount: number
}

export type SyncManifestResource = {
  id: string
  type: PracticeResourceType
  papers: SyncManifestPaper[]
}

export type SyncManifestSubject = {
  subjectCode: string
  manifestVersion: string
  profileVersion: string | null
  resources: SyncManifestResource[]
}

export type SyncManifest = {
  catalogVersion: string
  subjects: SyncManifestSubject[]
}

export type SyncManifestDiff = {
  catalogChanged: boolean
  changedProfileSubjects: string[]
  changedResourceSubjects: string[]
  changedPaperIds: string[]
  removedPaperIds: string[]
}
