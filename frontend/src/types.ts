export interface StepOption {
  name: string;
  label: string;
  default: boolean;
}

export interface StepType {
  type: string;
  label: string;
  description: string;
  options?: StepOption[];
}

export interface PlaybackConfig {
  skipAds: boolean;
  skipAdsAfterSec: number;
  skipAdsPollSec: number;
  postComment: boolean;
  commentChance: number;
}

export interface ConfigState {
  ok: boolean;
  stepTypes: StepType[];
  wordlistRev: string | null;
  playbackDefaults?: PlaybackConfig;
}

export interface Step {
  type: string;
  durMin?: number;
  durMax?: number;
  durationSec?: number;
  [key: string]: any; // Allow checkboxes options like watch_full, comment, etc.
}

export interface ProfileConfig {
  include: boolean;
  mode: string;
  steps: Step[];
}

export interface ProfilesConfigs {
  [key: string]: ProfileConfig;
}

export interface Job {
  id: string;
  status: string;
  profiles: string[];
  currentProfile?: string;
  logs: string[];
}

export interface Schedule {
  id: string;
  runAt: string;
  profiles?: string[];
  profile?: string;
  status: string;
}
