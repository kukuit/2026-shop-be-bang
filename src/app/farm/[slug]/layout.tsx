import FarmGardenLayout from '@/modules/farm/components/FarmGardenLayout'
export default function GardenLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: { slug: string }
}) {
  return <FarmGardenLayout slug={params.slug}>{children}</FarmGardenLayout>
}
