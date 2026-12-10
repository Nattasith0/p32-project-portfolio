import type { Metadata } from 'next'
import RoleCatalog from '../../../components/admin/RoleCatalog'

export const metadata: Metadata = { title: 'รายการบทบาท | P32' }

export default function RolesPage() {
  return (
    <>
      <RoleCatalog />
    </>
  )
}
