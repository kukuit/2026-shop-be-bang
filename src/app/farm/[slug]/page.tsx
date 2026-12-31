import { redirect } from 'next/navigation'
export default function GardenPage({ params }: { params: { slug: string } }) {
  redirect(`/farm/${encodeURIComponent(params.slug)}/cham-soc`)
}
