export const sources = {
  daily: 'Missão diária', contract: 'Contrato regional', special: 'Contrato shiny',
  pass: 'Legacy Pass', calendar: 'Calendário', log: 'Legacy Log',
  journey: 'Jornada', event: 'Evento',
} as const
export const objectives = {
  defeat: 'Abate', capture: 'Captura', ball: 'Usar bolas',
  sight: 'Avistamento', claim: 'Retirar prêmio', other: 'Outro objetivo',
} as const
export const difficulties = ['Fácil', 'Médio', 'Difícil', 'Outland'] as const
export type Difficulty = typeof difficulties[number]
export type Source = keyof typeof sources
export type Objective = keyof typeof objectives
export type MissionStatus = 'available' | 'active' | 'completed' | 'claimed' | 'expired'

export interface MissionContext {
  profileId: string
  route: string
  level: number
  gold: number
  reserve: number
  region?: string
  species?: string
  types?: string[]
  offline?: boolean
  now?: number
}

export interface MissionReward {
  gold: number
  lc: number
  xp: number
  passXp: number
  items: {name: string; qty: number; bound: boolean}[]
}

/** All dates are epoch milliseconds. No imported text or screenshot is stored. */
export interface Mission {
  id: string
  profileId: string
  source: Source
  title: string
  cycle: string
  stage: string
  objective: Objective
  difficulty?: Difficulty
  route: string
  species: string
  region: string
  element: string
  ball: string
  onlyOnline: boolean
  premium: boolean
  premiumUnlocked: boolean
  status: MissionStatus
  target: number
  progress: number
  deadline: number | null
  updatedAt: number
  reward: MissionReward
  claim?: { key: string; at: number; level: number; posted: boolean }
  detour?: { startedAt: number; returnAt: number; originalRoute: string }
}

export interface MissionEvent {
  type: 'defeat' | 'capture' | 'throw' | 'sight'
  species: string
  region: string
  route: string
  types: string[]
  shiny?: boolean
  offline?: boolean
  ball?: string
}

export interface DetourInput {
  scoreAdjustment?: number
  currentPerHour: number
  alternatePerHour: number
  minutes: number
  travel: number
  cost: number
  incrementalReward: number
  chance: number | null
  availableGold: number
  minutesLeft: number | null
}
