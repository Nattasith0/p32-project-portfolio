import type { Metadata } from 'next'
import ProfileWorkspace from '../../components/profile/ProfileWorkspace'

export const metadata: Metadata = { title: 'โปรไฟล์ของฉัน | P32' }

export default function ProfilePage() {
  return <ProfileWorkspace />
}
