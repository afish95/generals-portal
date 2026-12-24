// Which build is live. Phones compare this with the build they're running (src/components/shell/AppUpdate.tsx).
// Fixed for each build, so Next.js answers it without running anything. The service worker never saves /api/.
export async function GET() {
  return Response.json({ v: process.env.NEXT_PUBLIC_BUILD || '' })
}
