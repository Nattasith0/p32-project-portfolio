'use client'

import { useState } from 'react'
import styles from './Avatar.module.css'
import { initialOf } from './initial'

export default function Avatar({ name, src, size = 'medium' }: { name: string; src: string | null; size?: 'small' | 'medium' | 'large' }) {
  // จำเฉพาะที่อยู่ที่โหลดไม่สำเร็จ เมื่อที่อยู่เปลี่ยน (เวอร์ชันใหม่หรือสลับบัญชี) จึงลองโหลดใหม่เอง
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = src !== null && failedSrc !== src
  return (
    <span className={`${styles.avatar} ${styles[size]}`} aria-hidden="true">
      {showImage ? <img src={src} alt="" onError={() => setFailedSrc(src)} /> : initialOf(name)}
    </span>
  )
}
