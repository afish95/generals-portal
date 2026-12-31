import { part } from '@/lib/part'

/**
 * The big pieces of the app. They're listed here, not imported by the screens that open them, so a phone doesn't
 * download the 3D replay to look at the calendar. AppShell fetches them in the background after the screen is up.
 */
export const AthleteSheet = part(() => import('./coach/AthleteSheet').then((m) => m.default))
export const PlayerCard = part(() => import('./player/PlayerCard').then((m) => m.default), { inline: true })
export const EventSheet = part(() => import('./office/ScheduleTab').then((m) => m.EventSheet))
export const BullpenReportSheet = part(() => import('./bullpen/BullpenReportSheet').then((m) => m.default))
export const BullpenScriptRunner = part(() => import('./BullpenScriptRunner').then((m) => m.default), { inline: true })
export const MechanicsCheck = part(() => import('./mechanics/MechanicsCheck').then((m) => m.default))
export const SwingDesign = part(() => import('./swing/SwingDesign').then((m) => m.default))
export const JumpTest = part(() => import('./jump/JumpTest').then((m) => m.default))
export const MovementScreen = part(() => import('./movement/MovementScreen').then((m) => m.default))
export const MovementViewer = part(() => import('./movement/MovementViewer').then((m) => m.default))
export const DrillCards = part(() => import('./mechanics/DrillCardEdit').then((m) => m.default))
export const AssignBox = part(() => import('./mechanics/AssignBox').then((m) => m.default), { inline: true })
export const MechViewer = part(() => import('./mechanics/MechViewer').then((m) => m.default))
export const BreakdownStudio = part(() => import('./messages/Breakdown').then((m) => m.BreakdownStudio))
export const BreakdownPlayer = part(() => import('./messages/Breakdown').then((m) => m.BreakdownPlayer))
