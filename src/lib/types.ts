export interface Category {
  id: string;
  name: string;
  color: string;
  description?: string;
  aiPrompt?: string;
  aiHints?: string;
  billableDefault: boolean;
  countsAsWork: boolean;
  archived: boolean;
  sort: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface NewCategory {
  name: string;
  color: string;
  description?: string | undefined;
  aiPrompt?: string | undefined;
  aiHints?: string | undefined;
  billableDefault?: boolean | undefined;
  countsAsWork?: boolean | undefined;
  sort?: number | undefined;
}

export interface UpdateCategory {
  name?: string | undefined;
  color?: string | undefined;
  description?: string | null | undefined;
  aiPrompt?: string | null | undefined;
  aiHints?: string | null | undefined;
  billableDefault?: boolean | undefined;
  countsAsWork?: boolean | undefined;
  archived?: boolean | undefined;
  sort?: number | undefined;
}

export type CategoryRemoval = "archived" | "deleted";

export interface CategoryStats {
  categoryId: string;
  entries: number;
  approved: number;
  totalMs: number;
  rangeMs: number;
  lastActivity?: number;
}

export type CategoriesTab = "active" | "archived";

export interface Client {
  id: string;
  name: string;
  email?: string;
  address?: string;
  defaultRate?: number;
  currency?: string;
  notes?: string;
  archivedAt?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface NewClient {
  name: string;
  email?: string | undefined;
  address?: string | undefined;
  defaultRate?: number | undefined;
  currency?: string | undefined;
  notes?: string | undefined;
}

export interface UpdateClient {
  name?: string;
  email?: string | null;
  address?: string | null;
  defaultRate?: number | null;
  currency?: string | null;
  notes?: string | null;
  archived?: boolean;
}

export interface Project {
  id: string;
  clientId?: string;
  name: string;
  color: string;
  description?: string;
  aiHints?: string;
  status: "active" | "completed" | "archived" | string;
  dueDate?: number;
  budgetKind: "none" | "hours" | "amount" | string;
  budgetValue?: number;
  budgetPeriod: "total" | "monthly" | string;
  billableDefault: boolean;
  hourlyRate?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface NewProject {
  clientId?: string | undefined;
  name: string;
  color: string;
  description?: string | undefined;
  aiHints?: string | undefined;
  status?: string | undefined;
  dueDate?: number | undefined;
  budgetKind?: string | undefined;
  budgetValue?: number | undefined;
  budgetPeriod?: string | undefined;
  billableDefault?: boolean | undefined;
  hourlyRate?: number | undefined;
}

export interface UpdateProject {
  clientId?: string | null;
  name?: string;
  color?: string;
  description?: string | null;
  aiHints?: string | null;
  status?: string;
  dueDate?: number | null;
  budgetKind?: string;
  budgetValue?: number | null;
  budgetPeriod?: string;
  billableDefault?: boolean;
  hourlyRate?: number | null;
}

export type InvoiceStatus = "draft" | "open" | "paid" | "void";
export type InvoiceLineKind = "time" | "retainer" | "manual";

export interface InvoiceLine {
  id: string;
  kind: InvoiceLineKind;
  entryId?: string | null;
  projectName: string;
  description: string;
  startedAt?: number | null;
  endedAt?: number | null;
  quantityHundredths: number;
  unit: string;
  rateCents: number;
  amountCents: number;
}

export interface InvoiceSummary {
  id: string;
  number?: string | null;
  clientId: string;
  clientName: string;
  status: InvoiceStatus;
  currency: string;
  issueDate?: string | null;
  dueDate?: string | null;
  totalCents: number;
  createdAt: number;
  issuedAt?: number | null;
  paidAt?: number | null;
}

export interface Invoice extends InvoiceSummary {
  billToEmail?: string | null;
  billToAddress?: string | null;
  fromName: string;
  fromAddress: string;
  fromEmail?: string | null;
  fromPhone?: string | null;
  termsDays?: number | null;
  subject?: string | null;
  notes?: string | null;
  paymentInstructions?: string | null;
  lines: InvoiceLine[];
}

export interface InvoiceLineInput {
  kind: InvoiceLineKind;
  entryId?: string | undefined;
  description: string;
  quantityHundredths?: number | undefined;
  unit?: string | undefined;
  rateCents?: number | undefined;
}

export interface InvoiceDraftInput {
  id?: string | undefined;
  clientId: string;
  billToName: string;
  billToAddress?: string | undefined;
  billToEmail?: string | undefined;
  fromName: string;
  fromAddress: string;
  fromEmail?: string | undefined;
  fromPhone?: string | undefined;
  issueDate: string;
  termsDays: number;
  subject?: string | undefined;
  notes?: string | undefined;
  paymentInstructions?: string | undefined;
  lines: InvoiceLineInput[];
}

export interface BillableEntry {
  entryId: string;
  projectId: string;
  projectName: string;
  description: string;
  startedAt: number;
  endedAt: number;
  quantityHundredths: number;
  rateCents?: number | null;
  amountCents?: number | null;
  onThisInvoice: boolean;
}

export interface InvoiceProfile {
  name: string;
  address: string;
  email?: string | null;
  phone?: string | null;
  paymentInstructions?: string | null;
  defaultNotes?: string | null;
  defaultTermsDays: number;
  hasLogo: boolean;
  numberYear: number;
  nextNumber: number;
}

export interface InvoiceProfileInput {
  name: string;
  address: string;
  email?: string | undefined;
  phone?: string | undefined;
  paymentInstructions?: string | undefined;
  defaultNotes?: string | undefined;
  defaultTermsDays: number;
  nextNumber?: number | undefined;
}

export interface TimeEntry {
  id: string;
  startedAt: number;
  endedAt: number;
  description: string;
  categoryId?: string;
  projectId?: string;
  status: "building" | "processing" | "pending" | "approved" | string;
  approvedBy?: "user" | "auto" | "rule" | string;
  source: "auto" | "manual" | "import" | string;
  billable: boolean;
  invoiceId?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  descriptionOrigin: "template" | "ai" | "user" | string;
  ai?: EntryAi | undefined;
  dominantApp?: string | undefined;
}

export type ClassifyState = "queued" | "running" | "done" | "failed";

export type Band = "high" | "medium" | "low";

export interface EntryAi {
  state?: ClassifyState;
  categoryConfidence?: number;
  projectConfidence?: number;
  categoryBand?: Band;
  projectBand?: Band;
}

export type SuggestionField = "category" | "project";

export interface Signal {
  kind: "dominant" | "rule" | "knn" | "personal" | "llm" | "mention" | string;
  text: string;
}

export interface Dominant {
  kind: "app" | "domain";
  key: string;
  label: string;
  share: number;
}

export interface Alternative {
  valueId?: string;
  confidence: number;
}

export interface FieldSuggestion {
  id: string;
  entryId: string;
  field: SuggestionField;
  valueId?: string;
  confidence: number;
  band: Band;
  rationale: string;
  signals: Signal[];
  dominant?: Dominant;
  alternatives: Alternative[];
  engine: "rules" | "full" | "fallback" | string;
  modelVersion?: string;
  outcome?: "accepted" | "changed" | "rejected" | "auto";
  createdAt: number;
}

export interface RuleSuggestion {
  field: SuggestionField;
  matchKind: "app" | "domain";
  pattern: string;
  label: string;
  valueId?: string;
  corrections: number;
}

export interface ClassifyJob {
  state: ClassifyState;
  attempts: number;
  lastError?: string;
}

export type AiLlmReason =
  | "appleIntelligenceNotEnabled"
  | "modelNotReady"
  | "deviceNotEligible"
  | "unsupportedOS"
  | "modelMissing"
  | "runtimeMissing"
  | "runtimeFailed"
  | "unknown";

export interface AiStatus {
  engine: "full" | "fallback" | "rules" | "starting";
  provider: "apple" | "local" | "none";
  llm: "ready" | "loading" | "unavailable";
  llmReason?: AiLlmReason;
  embed: "ready" | "none";
  personal: boolean;
  runtime: "running" | "stopped" | "unavailable";
  device?: "gpu" | "cpu";
  deviceReason?: "gpuFailed";
  os?: string;
  queued: number;
  outcomes: number;
  calibrated: boolean;
  retrain: "idle" | "queued" | "running";
  retrainNote?: string;
  lastError?: string;
}

export interface ArtifactVersion {
  id: string;
  trainedAt: number;
  examples: number;
  holdoutAccuracy?: number;
  active: boolean;
}

export interface ReliabilityBin {
  lo: number;
  hi: number;
  count: number;
  predicted: number;
  actual: number;
}

export interface ThresholdPreview {
  percent: number;
  autoApproved: number;
  wrong: number;
}

export interface AiMetrics {
  days: number;
  entries: number;
  decided: number;
  autoApproved: number;
  reviewed: number;
  accepted: number;
  changed: number;
  rejected: number;
  tiers: { rule: number; personal: number; model: number };
  calibration: {
    bins: ReliabilityBin[];
    samples: number;
    expectedError?: number;
    curve?: [number, number][];
    history: ArtifactVersion[];
  };
  thresholds: ThresholdPreview[];
  models: {
    category: ArtifactVersion[];
    project: ArtifactVersion[];
    newLabels: number;
    retrainAfter: number;
  };
  learningSince?: number;
}

export interface NewTimeEntry {
  startedAt: number;
  endedAt: number;
  description: string;
  categoryId?: string | undefined;
  projectId?: string | undefined;
  billable?: boolean | undefined;
  review?: boolean | undefined;
}

export interface UpdateTimeEntry {
  description?: string;
  categoryId?: string;
  projectId?: string;
  startedAt?: number;
  endedAt?: number;
  status?: string;
  billable?: boolean;
}

export type SessionKind = "activity" | "focus" | "break";

export interface ActivitySegment {
  id: number;
  app: string;
  title: string;
  kind: SessionKind;
  label: string | null;
  startedAt: number;
  endedAt: number | null;
  reviewed: boolean;
  appId?: string | null;
  bundleId?: string | null;
  url?: string | null;
  domain?: string | null;
  entryId?: string | null;
  private?: boolean;
}

export interface ActivitySnapshot {
  current: ActivitySegment | null;
  segments: ActivitySegment[];
  trackedMs: number;
  focusMs: number;
  breakMs: number;
  unreviewed: number;
  idleMs: number;
  idleThresholdMs: number;
  captureEnabled: boolean;
  inTrackingHours?: boolean;
  trackingActive?: boolean;
}

export interface ActivityTick {
  current: ActivitySegment | null;
  trackedMs: number;
  focusMs: number;
  breakMs: number;
  unreviewed: number;
  idleMs: number;
  idleThresholdMs: number;
  captureEnabled: boolean;
  inTrackingHours?: boolean;
  trackingActive?: boolean;
}

export interface AppContribution {
  app: string;
  durationMs: number;
  percentage: number;
}

export interface TitleItem {
  title: string;
  app: string;
  startedAt: number;
  durationMs: number;
}

export interface EntryEvent {
  id: string;
  entryId: string;
  kind: string;
  actor: string;
  payload?: string;
  at: number;
}

export interface EntryDetail {
  entry: TimeEntry;
  segments: ActivitySegment[];
  apps: AppContribution[];
  titles: TitleItem[];
  events: EntryEvent[];
  suggestions: FieldSuggestion[];
  ruleSuggestion?: RuleSuggestion;
  job?: ClassifyJob;
  merge: MergeCandidates;
}

export interface MergeCandidates {
  prev?: TimeEntry;
  prevGapMs?: number;
  next?: TimeEntry;
  nextGapMs?: number;
  maxGapMs: number;
}

export interface AppRecord {
  id: string;
  kind: "app" | "site" | string;
  identifier: string;
  displayName: string;
  defaultCategoryId?: string;
  defaultProjectId?: string;
  excluded: boolean;
  firstSeen: number;
  lastSeen: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type CalendarScale = "day" | "week" | "month";
export type TimesheetTab = "review" | "processing" | "approved" | "all";
export type TimesheetGroup = "project" | "category" | "app" | "none";
export type EntriesView = "table" | "charts" | "log";
export type EntriesGroup = "project" | "client" | "category" | "app" | "status";
export type EntriesStack = "day" | "week" | "month";
export type EntriesRange = "day" | "week" | "month" | "30d" | "year";
export type ProjectsTab = "active" | "completed" | "archived";
export type ClientsTab = "active" | "archived";
export type ProjectsRange = "week" | "month" | "30d" | "all";

export interface TimesheetFilters {
  clientIds?: string[];
  projectIds?: string[];
  categoryIds?: string[];
}

export interface EntryFilters {
  categoryId?: string | undefined;
  projectId?: string | undefined;
  clientId?: string | undefined;
  app?: string | undefined;
  status?: "pending" | "approved" | undefined;
  billable?: boolean | undefined;
  search?: string | undefined;
}

export type Route =
  | {
      name: "ai";
    }
  | {
      name: "calendar";
      scale?: CalendarScale;
      date?: string;
      entryId?: string;
      review?: boolean;
    }
  | {
      name: "timesheet";
      scale?: CalendarScale;
      date?: string;
      tab?: TimesheetTab;
      groupBy?: TimesheetGroup;
    }
  | {
      name: "timers";
    }
  | {
      name: "apps";
      scale?: CalendarScale;
      date?: string;
      tab?: "timeline" | "log";
      appId?: string;
    }
  | {
      name: "entries";
      range?: EntriesRange;
      date?: string;
      view?: EntriesView;
      filters?: EntryFilters;
      groupBy?: EntriesGroup;
      stackBy?: EntriesStack;
    }
  | {
      name: "timesheets";
      scale?: "day" | "week";
      date?: string;
      rows?: "project" | "category";
      filters?: TimesheetFilters | undefined;
    }
  | {
      name: "projects";
      tab?: ProjectsTab;
      projectId?: string;
      range?: ProjectsRange;
    }
  | {
      name: "categories";
      tab?: CategoriesTab;
      categoryId?: string;
      range?: ProjectsRange;
    }
  | {
      name: "clients";
      tab?: ClientsTab;
      clientId?: string;
      range?: ProjectsRange;
    }
  | {
      name: "invoices";
      invoiceId?: string;
      compose?: {
        clientId?: string | undefined;
        projectId?: string | undefined;
      };
    }
  | {
      name: "settings";
      section?: string;
    };

export interface EntryQuery extends EntryFilters {
  startMs: number;
  endMs: number;
}

export type RollupGroup = EntriesGroup | "none";

export interface RollupCell {
  key?: string | null;
  bucket: number;
  ms: number;
  entries: number;
  approvedMs: number;
  pending: number;
  billableMs: number;
}

export interface ExportResult {
  path: string;
  count: number;
}

export interface ProjectStats {
  projectId: string;
  entries: number;
  totalMs: number;
  rangeMs: number;
  monthMs: number;
  billableMs: number;
  billableMonthMs: number;
  unbilledMs: number;
  unbilledEntries: number;
  lastActivity?: number | null;
}

export interface ProjectRule {
  id: string;
  matchKind: string;
  pattern: string;
  origin: "manual" | "suggested" | "hint" | "app" | string;
}

export interface HintMatch {
  hint: string;
  matchKind?: string | null;
  pattern?: string | null;
  matchedMs: number;
}

export interface HintPreview {
  hints: HintMatch[];
  totalMs: number;
}

export interface ProjectSuggestion {
  key: string;
  name: string;
  ms: number;
  evidence: string[];
}

export interface ImportSummary {
  created: number;
  clientsCreated: number;
  skipped: string[];
}

export type EnergyImpactLevel = "low" | "medium" | "high";

export interface EnergySummary {
  currentImpact: EnergyImpactLevel;
  currentPowerWatts: number;
  baselinePowerWatts: number;
  peakPowerWatts: number;
  impactDescription: string;
  batteryUsedPct: number;
  batteryUsedMwh: number;
  totalEnergyJoules: number;
  totalCpuTimeMs: number;
  aiEnergyPct: number;
  onBattery: boolean;
  currentBatteryPct?: number | null;
  samplesCount: number;
  windowDays: number;
}

export type UpdatePhase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "downloading"; downloaded: number; total: number | null }
  | { kind: "installing" };

export interface ReleaseNotes {
  version: string;
  publishedAt: string | null;
  notes: string;
}

export interface AvailableUpdate {
  version: string;
  releases: ReleaseNotes[];
}

export interface UpdateStatus {
  currentVersion: string;
  phase: UpdatePhase;
  available: AvailableUpdate | null;
  error: string | null;
}

export type AccessibilityState =
  | "notApplicable"
  | "notGranted"
  | "checking"
  | "working"
  | "notWorking"
  | "relaunchRequired";

export interface PermissionInfo {
  id: string;
  name: string;
  description: string;
  required: boolean;
  state: AccessibilityState;
  granted: boolean;
  settingsUrl: string;
}

export interface DevToolsInfo {
  identifier: string;
  releaseIdentifier: string;
  accessibility: AccessibilityState | null;
  automation: boolean | null;
  onboardingRerun: boolean;
}
