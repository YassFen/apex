'use client'
// Extra data for the athlete home (class attendance, XP progress) handed down from the server page
// without widening the props of the dispatcher.
import { createContext, useContext } from 'react'
import type { Progress } from '@/lib/utils/progress'

export interface HomeExtras { classDates: string[]; progress: Progress | null }

const Ctx = createContext<HomeExtras>({ classDates: [], progress: null })

export function HomeExtrasProvider({ value, children }: { value: HomeExtras; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export const useHomeExtras = () => useContext(Ctx)
