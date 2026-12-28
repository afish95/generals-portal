import { part } from '@/lib/part'

/**
 * Every Coach Office tab loads when it's opened, not all 20 at once. Coaches' phones fetch them in the background
 * after sign-in (AppShell), so the Office still opens at a field with no signal. Players never download them.
 */
const inline = { inline: true }
export const ThrowingBoard = part(() => import('./throwing/ThrowingBoard').then((m) => m.default), inline)
export const AssignmentsTab = part(() => import('./AssignmentsTab').then((m) => m.default), inline)
export const ScheduleTab = part(() => import('./ScheduleTab').then((m) => m.default), inline)
export const PracticePlansTab = part(() => import('./PracticePlansTab').then((m) => m.default), inline)
export const AttendanceTab = part(() => import('./AttendanceTab').then((m) => m.default), inline)
export const RsvpsTab = part(() => import('./RsvpsTab').then((m) => m.default), inline)
export const TemplatesTab = part(() => import('../library/TemplatesTab').then((m) => m.default), inline)
export const DrillLibrary = part(() => import('../library/DrillLibrary').then((m) => m.default), inline)
export const WorkoutsTab = part(() => import('./WorkoutsTab').then((m) => m.default), inline)
export const RosterArea = part(() => import('./roster/RosterArea').then((m) => m.default), inline)
export const PlayerPlansTab = part(() => import('./plans/PlayerPlansTab').then((m) => m.default), inline)
export const PlayerDataTab = part(() => import('./PlayerDataTab').then((m) => m.default), inline)
export const GameStatsImport = part(() => import('./GameStatsImport').then((m) => m.default), inline)
export const RapsodoImport = part(() => import('./RapsodoImport').then((m) => m.default), inline)
export const ReportBuilder = part(() => import('./scouting/report/ReportBuilder').then((m) => m.default), inline)
export const ScoutingData = part(() => import('./scouting/ScoutingData').then((m) => m.default), inline)
export const ThoughtTab = part(() => import('./ThoughtTab').then((m) => m.default), inline)
export const GraphicsTab = part(() => import('./graphics/GraphicsTab').then((m) => m.default), inline)
export const NotificationsTab = part(() => import('./NotificationsTab').then((m) => m.default), inline)
