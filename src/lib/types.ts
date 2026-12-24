export type ScreenMode = 'idle' | 'standby' | 'slides' | 'scoring';
export type ScoringPhase = 'presenting' | 'revealed';
export type PresenterType = 'single' | 'group';

export interface Meta {
  eventName: string;
  joinCode: string;
  createdAt: number;
}

export interface Session {
  screen: ScreenMode;
  currentPresenterId: string | null;
  currentPresenterName: string | null;
  currentPresenterClass: string | null;
  scoringPhase: ScoringPhase | null;
  revealAt: number | null;
  allowScoreEdits: boolean;
}

export interface SlidesCursor {
  presenterId: string;
  name: string;
  members: string[];
  page: number;
  total: number;
  updatedAt: number;
}

export interface Criterion {
  label: string;
  max: number;
  order: number;
}

export interface ScoreEntry {
  values: Record<string, number>;
  total: number;
  submittedAt: number;
}

export interface Presenter {
  name: string;
  type: PresenterType;
  members: string[];
  class: string;
  order: number;
  slidesData?: string;
  slidesTotal?: number;
  scores?: Record<string, ScoreEntry>;
  donePresenting?: boolean;
}

export interface Examiner {
  name: string;
  order: number;
  active: boolean;
  joinedBy: string | null;
  joinedAt: number | null;
}
export interface CriterionAverage {
  label: string;
  max: number;
  average: number;
}

export interface Result {
  name: string;
  class: string;
  average: number;
  submittedCount: number;
  activeExaminerCount: number;
  revealedAt: number;
  criteriaAverages?: Record<string, CriterionAverage>;
}

export interface RosterEntry {
  name: string;
  class: string;
  order: number;
}
export interface Presenter {
  name: string;
  type: PresenterType;
  members: string[];
  class: string;
  order: number;
  title?: string;
  productLinks?: string; // comma or newline separated URLs
  slidesData?: string;
  slidesTotal?: number;
  hasSlides?: boolean;
  slidesSizeMB?: number;
  slidesChunkCount?: number;
  scores?: Record<string, ScoreEntry>;
  donePresenting?: boolean;
}

export interface RosterEntry {
  name: string;
  class: string;
  order: number;
  type?: PresenterType;
  members?: string[];
  title?: string;
  productLinks?: string;
  hasSlides?: boolean;
  slidesSizeMB?: number;
  slidesUploadedAt?: number;
}
