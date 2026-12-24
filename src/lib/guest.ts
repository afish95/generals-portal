/**
 * A guest: anybody off the roster. Coaches can run every tool for one, and nothing is ever saved.
 * src/lib/offline.ts drops any write that names this id, so a guest can't reach the database from anywhere in the app.
 */
export const GUEST_ID = '00000000-0000-4000-8000-000000000000'
export const GUEST = { id: GUEST_ID, full_name: 'Guest', position_group: null as string | null, grad_year: null as number | null }
export const isGuest = (id: string | null | undefined) => id === GUEST_ID
/** The coach's own practice player. Only he can see him or his data */
export const isTest = (p: { full_name: string }) => p.full_name === 'Test Player'
/** Pickers: the practice player goes up top, the rest stay in order */
export const testFirst = <T extends { full_name: string }>(list: T[]) => ({ test: list.find(isTest), rest: list.filter((p) => !isTest(p)) })
