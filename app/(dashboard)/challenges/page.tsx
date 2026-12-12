import { redirect } from 'next/navigation'

// Retos now live inside Liga (section #retos). Old links (/challenges?open=<id>) keep working.
export default async function ChallengesPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams
  redirect(open ? `/league?reto=${encodeURIComponent(open)}#retos` : '/league#retos')
}
