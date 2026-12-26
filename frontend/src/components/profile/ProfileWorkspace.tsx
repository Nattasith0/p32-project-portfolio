'use client'

import { useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { PrivacyError, privacyErrorMessage, setConsent } from '../../api/privacyApi'
import { ConsentCheckbox } from '../privacy/PrivacyDialog'
import PrivacyCard from '../privacy/PrivacyCard'
import { usePrivacy } from '../privacy/usePrivacy'
import { avatarPath, DISPLAY_NAME_MAX, getAvatarInputError, getProfile, profileErrorMessage, ProfileError, removeAvatar, updateDisplayName, uploadAvatar, type Profile } from '../../api/profileApi'
import { AccountContext, useAccount } from '../account/accountContext'
import Avatar from '../account/Avatar'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import design from './ProfileWorkspace.module.css'
import FileDrop from '../ui/FileDrop'
import { PageHead } from '../ui/Kit'
import EmailNotificationCard from './EmailNotificationCard'
import LineNotificationCard from './LineNotificationCard'
import SignatureCard from './SignatureCard'

// กฎเดียวกับ Backend/SQL เพื่อบอกเหตุผลก่อนส่ง การตัดสินจริงอยู่ที่ฐานข้อมูลเสมอ
function getNameError(value: string) {
  const name = value.trim()
  if (!name) return 'กรุณากรอกชื่อที่แสดง'
  if ([...name].length > DISPLAY_NAME_MAX) return `ชื่อที่แสดงต้องไม่เกิน ${DISPLAY_NAME_MAX} ตัวอักษร`
  if (/[\p{Cc}<>\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u.test(name)) return 'ชื่อที่แสดงห้ามมีการขึ้นบรรทัดใหม่ อักขระควบคุม หรือเครื่องหมาย < >'
  return ''
}

function ProfileBody() {
  const { user, updateUser } = useAccount()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [fileKey, setFileKey] = useState(0)
  const [agreed, setAgreed] = useState(false)
  const privacy = usePrivacy()
  const needsAvatarConsent = privacy.mine !== null && !privacy.mine.consents.avatar.granted
  const pending = useRef<AbortController | null>(null)
  const id = useId()
  // เก็บฟังก์ชันล่าสุดไว้ใน ref เพื่อไม่ให้การอัปเดต session ไปกระตุ้นให้โหลดโปรไฟล์ซ้ำเป็นวงจร
  const syncUser = useRef(updateUser)
  useEffect(() => { syncUser.current = updateUser }, [updateUser])

  useEffect(() => {
    const controller = new AbortController()
    getProfile(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setProfile(data)
        setName(data.displayName)
        setState('ready')
        // ค่าที่เพิ่งอ่านจากฐานข้อมูลคือความจริงเดียว หน้าอื่นที่ค้างค่าเก่าจะถูกปรับตามทันที
        syncUser.current({ displayName: data.displayName, avatarVersion: data.avatarVersion })
      },
      (failure) => {
        if (controller.signal.aborted) return
        setLoadError(profileErrorMessage(failure))
        setState('error')
      },
    )
    return () => controller.abort()
  }, [attempt])

  // รูปตัวอย่างก่อนบันทึกเป็น URL ชั่วคราวในเครื่องเท่านั้น ต้องคืนทรัพยากรเมื่อเปลี่ยนไฟล์หรือออกจากหน้า
  const previewUrl = useRef<string | null>(null)
  function chooseFile(chosen: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = chosen ? URL.createObjectURL(chosen) : null
    setFile(chosen)
    setPreview(previewUrl.current)
  }
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current) }, [])

  useEffect(() => () => pending.current?.abort(), [])

  function reload() {
    pending.current?.abort()
    pending.current = null
    setBusy(false)
    setState('loading')
    setLoadError('')
    setMessage('')
    setNameError('')
    setAvatarError('')
    setConflict(false)
    setConfirmRemove(false)
    setAgreed(false)
    chooseFile(null)
    setFileKey((value) => value + 1)
    setAttempt((value) => value + 1)
  }

  async function run(write: (signal: AbortSignal) => Promise<Profile>, success: string, onError: (text: string) => void) {
    if (pending.current || !profile) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setMessage('')
    onError('')
    try {
      const saved = await write(controller.signal)
      if (controller.signal.aborted) return
      setProfile(saved)
      setName(saved.displayName)
      updateUser({ displayName: saved.displayName, avatarVersion: saved.avatarVersion })
      setMessage(success)
      return true
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof ProfileError && failure.status === 409) setConflict(true)
      // ความยินยอมถูกเปลี่ยนจากที่อื่น หรือมีประกาศฉบับใหม่ ต้องอ่านสถานะใหม่
      if (failure instanceof PrivacyError || failure instanceof ProfileError && failure.code === 'CONSENT_REQUIRED') { setAgreed(false); privacy.reload() }
      onError(failure instanceof PrivacyError ? privacyErrorMessage(failure) : profileErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile || conflict) return
    const error = getNameError(name)
    if (error) { setNameError(error); setMessage(''); return }
    await run((signal) => updateDisplayName(profile.revision, name.trim(), signal), 'บันทึกชื่อที่แสดงแล้ว', setNameError)
  }

  async function saveAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile || conflict) return
    const error = getAvatarInputError(file)
    if (error || !file) { setAvatarError(error); setMessage(''); return }
    const version = privacy.notice?.version
    if (needsAvatarConsent && (!agreed || !version)) return
    const upload = async (signal: AbortSignal) => {
      if (needsAvatarConsent) privacy.setMine(await setConsent('avatar', true, version!, signal))
      return uploadAvatar(profile.revision, file, signal)
    }
    if (await run(upload, 'บันทึกรูปโปรไฟล์แล้ว', setAvatarError)) {
      setAgreed(false)
      chooseFile(null)
      setFileKey((value) => value + 1)
    }
  }

  async function deleteAvatar() {
    if (!profile || conflict) return
    if (await run((signal) => removeAvatar(profile.revision, signal), 'ลบรูปโปรไฟล์แล้ว ระบบจะใช้ตัวอักษรแรกของชื่อแทน', setAvatarError)) setConfirmRemove(false)
  }

  const currentAvatar = profile?.avatarVersion == null ? null : avatarPath(profile.avatarVersion)
  const advisor = profile?.roles.some((role) => role.roleCode === 'advisor') ?? false
  const shownName = profile?.displayName ?? user.displayName

  return (
    <section className={design.workspace} aria-busy={state === 'loading' || busy}>
      <PageHead title="โปรไฟล์ของฉัน"><p>ชื่อและรูปใช้ทั้งหัวเว็บและ Portfolio ที่เปิดให้ชม</p></PageHead>

      {state === 'loading' && <p role="status">กำลังโหลดโปรไฟล์…</p>}
      {state === 'error' && (
        <div className={design.feedback}>
          <p role="alert" className={styles.error}>{loadError}</p>
          <SessionExpiredLink message={loadError} />
          <button type="button" className={styles.secondaryButton} onClick={reload}>ลองอีกครั้ง</button>
        </div>
      )}
      {message && <p role="status" className={design.notice}>{message}</p>}
      {conflict && (
        <div className={design.feedback}>
          <button type="button" className={styles.secondaryButton} onClick={reload}>โหลดโปรไฟล์ล่าสุด</button>
        </div>
      )}

      {profile && state === 'ready' && (
        <div className={design.columns}>
          <section className={design.card} aria-labelledby={id + '-avatar'}>
            <h2 id={id + '-avatar'}>รูปโปรไฟล์</h2>
            <div className={design.avatarRow}>
              <figure>
                <Avatar name={shownName} src={currentAvatar} size="large" />
                <figcaption>รูปปัจจุบัน{currentAvatar === null ? ' (ยังไม่มีรูป ใช้ตัวอักษรแรกของชื่อ)' : ''}</figcaption>
              </figure>
              {preview && <figure>
                <img className={design.preview} src={preview} alt="ตัวอย่างรูปที่เลือก" />
                <figcaption>ตัวอย่างก่อนบันทึก ระบบจะครอบเป็นสี่เหลี่ยมจัตุรัสตรงกลางและย่อไม่เกิน 512×512 พิกเซล</figcaption>
              </figure>}
            </div>
            <form className={design.form} onSubmit={(event) => void saveAvatar(event)} noValidate key={fileKey}>
              <label htmlFor={id + '-file'}>{currentAvatar === null ? 'เลือกรูปโปรไฟล์' : 'เลือกรูปใหม่เพื่อเปลี่ยน'}</label>
              <FileDrop hint="เลือกไฟล์รูป JPEG, PNG หรือ WebP (ไม่เกิน 2 MiB)" id={id + '-file'} name="image" accept="image/jpeg,image/png,image/webp" disabled={busy || conflict}
                aria-describedby={id + '-file-hint' + (avatarError ? ' ' + id + '-file-error' : '')} aria-invalid={avatarError ? true : undefined}
                onChange={(event) => {
                  const chosen = event.target.files?.[0] ?? null
                  setMessage('')
                  chooseFile(chosen)
                  setAvatarError(chosen ? getAvatarInputError(chosen) : '')
                }} />
              <small id={id + '-file-hint'}>JPEG, PNG หรือ WebP ภาพนิ่ง ขนาดไม่เกิน 2 MiB ระบบตรวจเนื้อไฟล์จริงและลบข้อมูลแฝง (เช่น ตำแหน่งถ่ายภาพ) ออกก่อนเก็บ</small>
              {needsAvatarConsent && privacy.notice && <ConsentCheckbox text={privacy.notice.content.consents.avatar} note="ไม่ยินยอมก็ใช้ระบบได้ตามปกติ"
                checked={agreed} disabled={busy || conflict} onChange={setAgreed} />}
              {avatarError && <p id={id + '-file-error'} role="alert" className={styles.error}>{avatarError}</p>}
              <SessionExpiredLink message={avatarError} />
              <div className={design.actions}>
                <button type="submit" className={styles.primaryButton} disabled={busy || conflict || !file || getAvatarInputError(file) !== '' || needsAvatarConsent && !agreed}>บันทึกรูป</button>
                {file && <button type="button" className={styles.secondaryButton} disabled={busy}
                  onClick={() => { chooseFile(null); setFileKey((value) => value + 1); setAvatarError('') }}>ยกเลิกการเลือกรูป</button>}
              </div>
            </form>
            {currentAvatar !== null && (confirmRemove ? (
              <div className={design.actions}>
                <p>ลบรูปโปรไฟล์หรือไม่</p>
                <button type="button" className={styles.primaryButton} disabled={busy || conflict} onClick={() => void deleteAvatar()}>ยืนยันลบรูป</button>
                <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setConfirmRemove(false)}>ยกเลิก</button>
              </div>
            ) : (
              <div className={design.actions}>
                <button type="button" className={styles.secondaryButton} disabled={busy || conflict} onClick={() => setConfirmRemove(true)}>ลบรูปโปรไฟล์</button>
              </div>
            ))}
          </section>

          <section className={design.card} aria-labelledby={id + '-name'}>
            <h2 id={id + '-name'}>ชื่อที่แสดง</h2>
            <form className={design.form} onSubmit={(event) => void saveName(event)} noValidate>
              <label htmlFor={id + '-display-name'}>ชื่อที่แสดง</label>
              <input id={id + '-display-name'} name="displayName" value={name} maxLength={DISPLAY_NAME_MAX * 2} autoComplete="name"
                aria-describedby={id + '-name-hint' + (nameError ? ' ' + id + '-name-error' : '')} aria-invalid={nameError ? true : undefined}
                disabled={busy || conflict} onChange={(event) => { setName(event.target.value); setNameError(''); setMessage('') }} />
              <small id={id + '-name-hint'}>ไม่เกิน {DISPLAY_NAME_MAX} ตัวอักษร ห้ามขึ้นบรรทัดใหม่และห้ามใช้ &lt; &gt;</small>
              {nameError && <p id={id + '-name-error'} role="alert" className={styles.error}>{nameError}</p>}
              <SessionExpiredLink message={nameError} />
              <button type="submit" className={styles.primaryButton} disabled={busy || conflict || name.trim() === profile.displayName}>บันทึกชื่อ</button>
            </form>
          </section>

          {advisor && <SignatureCard privacy={privacy} />}

          <EmailNotificationCard roles={profile.roles.map((role) => role.roleCode)} />
          <LineNotificationCard roles={profile.roles.map((role) => role.roleCode)} />

          <PrivacyCard className={design.card} privacy={privacy} advisor={advisor} disabled={busy} onChanged={(text) => {
            // การถอนความยินยอมลบรูปและเปลี่ยน revision จึงอ่านโปรไฟล์ใหม่โดยไม่ล้างหน้า
            setMessage(text)
            setAttempt((value) => value + 1)
          }} />

          <section className={design.card} aria-labelledby={id + '-account'}>
            <h2 id={id + '-account'}>ข้อมูลบัญชี</h2>
            <p className={design.hint}>ข้อมูลส่วนนี้อ่านได้อย่างเดียว ผู้ดูแลระบบเป็นผู้จัดการ</p>
            <dl className={design.readOnly}>
              <div><dt>ชื่อบัญชี</dt><dd>{profile.username}</dd></div>
              <div><dt>อีเมล</dt><dd>{profile.email}</dd></div>
              <div><dt>บทบาท</dt><dd>{profile.roles.length ? profile.roles.map((role) => role.roleName).join(' · ') : 'ยังไม่ได้รับมอบหมายบทบาท'}</dd></div>
              <div><dt>สถานะบัญชี</dt><dd>{profile.accountStatus === 'active' ? 'ใช้งานได้' : 'ถูกปิดใช้งาน'}</dd></div>
            </dl>
          </section>
        </div>
      )}
    </section>
  )
}

// หน้านี้อยู่ใน App ที่ไม่มี WorkspaceLayout เมื่อยังไม่ได้เข้าสู่ระบบ (เช่น เพิ่งออกจากระบบ) จึงต้องไม่อ่านบัญชีจาก context ที่ไม่มี
export default function ProfileWorkspace() {
  if (!useContext(AccountContext)) return <div className="workspace-notice"><p role="alert">กรุณาเข้าสู่ระบบก่อนใช้หน้านี้</p><a href="/">เข้าสู่ระบบ</a></div>
  return <ProfileBody />
}
