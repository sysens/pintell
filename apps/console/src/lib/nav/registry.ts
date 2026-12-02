import type { ConsoleModule } from '@pintell/contracts';
import type { AppMessages } from '@pintell/i18n';
import {
  CpuIcon,
  ActivityIcon,
  ArchiveRestoreIcon,
  Building2Icon,
  ClipboardCheckIcon,
  DatabaseIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FolderTreeIcon,
  GaugeIcon,
  InboxIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  NetworkIcon,
  NewspaperIcon,
  RadarIcon,
  RefreshCwIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldCheckIcon,
  ShieldIcon,
  TagsIcon,
  UserCogIcon,
  UsersIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react';

/** Sidebar groups, in menu order. Labels live in `consoleLayout.navGroup`. */
export const NAV_GROUPS = ['overview', 'vendors', 'pipeline', 'content', 'platform'] as const;
export type NavGroupId = (typeof NAV_GROUPS)[number];

/** A menu label: a key of `consoleLayout.nav`. */
export type NavLabelKey = keyof AppMessages['consoleLayout']['nav'];

export interface NavEntry {
  readonly label: NavLabelKey;
  readonly href: string;
  readonly icon: LucideIcon;
  /** Active only on this exact path (the dashboard at `/`). */
  readonly exact?: boolean;
}

export interface ModuleNav {
  readonly group: NavGroupId;
  /** The module's screens in menu order; empty until they are built. */
  readonly entries: readonly NavEntry[];
}

/**
 * Every console module and its screens. Typed as a record over `ConsoleModule`, so a
 * module added to the contracts cannot be forgotten here. A module's entries are shown
 * only to operators whose roles grant that module (and to super-admins); the API applies
 * the same rule to every `/v1/console/*` call, so hiding an entry is ergonomics, not
 * security. Extension point: add a screen under `src/app/(console)/…`, call
 * `requireModule(<module>)` in its page and list it here with a `consoleLayout.nav` label.
 */
export const MODULE_NAV: Readonly<Record<ConsoleModule, ModuleNav>> = {
  dashboard: {
    group: 'overview',
    entries: [{ label: 'dashboard', href: '/', icon: LayoutDashboardIcon, exact: true }],
  },
  organizations: {
    group: 'vendors',
    entries: [
      { label: 'organizations', href: '/organizations', icon: Building2Icon },
      { label: 'quotaPolicy', href: '/organizations/quota-policy', icon: GaugeIcon },
    ],
  },
  experts: {
    group: 'vendors',
    entries: [
      { label: 'experts', href: '/experts', icon: UsersIcon },
      { label: 'expertCategories', href: '/experts/categories', icon: FolderTreeIcon },
      { label: 'expertTerms', href: '/experts/terms', icon: TagsIcon },
    ],
  },
  ingestion: {
    group: 'pipeline',
    entries: [
      { label: 'syncRuns', href: '/ingestion', icon: RefreshCwIcon },
      { label: 'backfill', href: '/ingestion/backfill', icon: ArchiveRestoreIcon },
      { label: 'pipelineOperations', href: '/ingestion/operations', icon: WrenchIcon },
    ],
  },
  queues: {
    group: 'pipeline',
    entries: [{ label: 'queues', href: '/queues', icon: ActivityIcon }],
  },
  compliance: {
    group: 'pipeline',
    entries: [
      { label: 'compliance', href: '/compliance', icon: ShieldCheckIcon, exact: true },
      { label: 'aiUsage', href: '/compliance/ai', icon: CpuIcon },
      { label: 'radar', href: '/compliance/radar', icon: RadarIcon },
    ],
  },
  index: {
    group: 'pipeline',
    entries: [{ label: 'searchIndex', href: '/search-index', icon: DatabaseIcon }],
  },
  notices: {
    group: 'content',
    entries: [{ label: 'notices', href: '/notices', icon: NewspaperIcon }],
  },
  documents: {
    group: 'content',
    entries: [{ label: 'documents', href: '/documents', icon: FileTextIcon }],
  },
  explorer: {
    group: 'content',
    entries: [{ label: 'explorer', href: '/explorer', icon: NetworkIcon }],
  },
  review: {
    group: 'content',
    entries: [
      { label: 'requirements', href: '/review', icon: ListChecksIcon },
      { label: 'reviewQueue', href: '/review/queue', icon: InboxIcon },
      { label: 'summaryReview', href: '/review/summaries', icon: ClipboardCheckIcon },
      { label: 'requirementKeys', href: '/review/keys', icon: KeyRoundIcon },
      { label: 'categoryReview', href: '/review/categories', icon: FileSpreadsheetIcon },
    ],
  },
  system: {
    group: 'platform',
    entries: [{ label: 'system', href: '/system', icon: ServerIcon }],
  },
  audit: {
    group: 'platform',
    entries: [{ label: 'audit', href: '/audit', icon: ScrollTextIcon }],
  },
};

/** Menu order of the modules (within their groups). Covers every module exactly once. */
export const MODULE_MENU_ORDER = [
  'dashboard',
  'organizations',
  'experts',
  'ingestion',
  'queues',
  'compliance',
  'index',
  'notices',
  'documents',
  'explorer',
  'review',
  'system',
  'audit',
] as const satisfies readonly ConsoleModule[];

/**
 * Screens that belong to no module and open for platform super-admins only (console
 * roles, members and users). Listed at the end of the `platform` group.
 */
export const SUPER_ADMIN_NAV: readonly NavEntry[] = [
  { label: 'accessRoles', href: '/access/roles', icon: ShieldIcon },
  { label: 'accessUsers', href: '/access/users', icon: UserCogIcon },
];
