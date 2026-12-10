import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createApp } from '../../../../src/app.js'
import { readAuthConfig } from '../../../../src/config/auth.config.js'
import { createAuthRepository } from '../../../../src/modules/auth/auth.repository.js'
import { createAuthService } from '../../../../src/modules/auth/auth.service.js'
import { createLoginCsrfCookie } from '../../../../src/modules/auth/login-csrf.cookie.js'
import { createSessionAuthService } from '../../../../src/modules/auth/session-auth.service.js'
import { createSessionCookie } from '../../../../src/modules/auth/session.cookie.js'
import { createSessionRepository } from '../../../../src/modules/auth/session.repository.js'
import { createSessionService } from '../../../../src/modules/auth/session.service.js'
import { createRequireSession } from '../../../../src/modules/auth/auth.middleware.js'
import { createAuthorizationRepository } from '../../../../src/modules/authorization/authorization.repository.js'
import { createAuthorizationService } from '../../../../src/modules/authorization/authorization.service.js'
import { createCsrfProtection } from '../../../../src/security/csrf.js'
import { createJwtService } from '../../../../src/security/jwt.js'
import { createLoginCsrfProtection } from '../../../../src/security/login-csrf.js'
import { hashPassword } from '../../../../src/security/password.js'

export const webOrigin = 'http://localhost:5173'

// สร้างแอปจริงบนฐานทดสอบด้วยบทบาท p32_app และเข้าสู่ระบบผ่านเส้นทาง login จริง ไม่ข้ามชั้น session/CSRF
export async function startHttpApp(database, repositories) {
  const password = randomBytes(24).toString('hex')
  const passwordHash = await hashPassword(password)
  await database.query('UPDATE p32.users SET password_hash = $1', [passwordHash])
  await database.exec('SET ROLE p32_app')
  const config = readAuthConfig({
    NODE_ENV: 'test', P32_WEB_ORIGIN: webOrigin,
    P32_JWT_SECRET_HEX: randomBytes(32).toString('hex'), P32_CSRF_SECRET_HEX: randomBytes(32).toString('hex'),
  })
  const jwtService = createJwtService({ secretHex: config.jwtSecretHex })
  const sessionRepository = createSessionRepository(database)
  const sessionCookie = createSessionCookie(config.cookie)
  const sessionService = createSessionService({ sessionRepository, csrfProtection: createCsrfProtection(config.csrfSecretHex) })
  const app = createApp({
    webOrigin, jwtService, sessionRepository, sessionCookie, sessionService,
    requireSession: createRequireSession({ sessionCookie, sessionAuthService: createSessionAuthService({ jwtService, sessionRepository }) }),
    authorizationService: createAuthorizationService({ authorizationRepository: createAuthorizationRepository(database) }),
    authService: createAuthService({
      findUserByUsername: createAuthRepository(database).findUserByUsername,
      dummyPasswordHash: await hashPassword(randomBytes(24).toString('hex')),
    }),
    loginCsrfProtection: createLoginCsrfProtection({ secretHex: config.csrfSecretHex }),
    loginCsrfCookie: createLoginCsrfCookie(config.cookie.options),
    roleService: { listRoles() { assert.fail('Unexpected admin role lookup') } },
    userSearchService: { searchUsers() { assert.fail('Unexpected admin user search') } },
    roleChangeService: { changeUserRole() { assert.fail('Unexpected admin role mutation') } },
    ...repositories(database),
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const sessions = new Map()

  async function signIn(username, key = username) {
    const challenge = await fetch(baseUrl + '/api/v1/auth/login-csrf')
    const { csrfToken } = await challenge.json()
    const login = await fetch(baseUrl + '/api/v1/auth/login', {
      method: 'POST',
      headers: { Origin: webOrigin, Cookie: challenge.headers.getSetCookie()[0].split(';')[0], 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    assert.equal(login.status, 200, 'sign in as ' + username)
    const user = (await login.json()).user
    const Cookie = login.headers.getSetCookie().find((value) => value.startsWith(config.cookie.name + '=')).split(';')[0]
    const csrf = await fetch(baseUrl + '/api/v1/auth/csrf', { headers: { Cookie } })
    sessions.set(key, { Cookie, 'X-CSRF-Token': (await csrf.json()).csrfToken })
    return user
  }

  function request(path, { actor, method = 'GET', json, form, headers = {}, body } = {}) {
    let payload = body
    const extra = { ...headers }
    if (json !== undefined) { payload = JSON.stringify(json); extra['Content-Type'] = 'application/json' }
    if (form !== undefined) {
      payload = new FormData()
      for (const [name, value] of Object.entries(form)) {
        if (value instanceof Blob) payload.append(name, value, value.name ?? 'upload')
        else payload.append(name, value)
      }
    }
    return fetch(baseUrl + path, { method, headers: { Origin: webOrigin, ...(sessions.get(actor) ?? {}), ...extra }, body: payload })
  }

  return {
    password, signIn, request, baseUrl, sessions,
    // ใช้สิทธิ์เจ้าของฐานชั่วคราวเพื่อจัดข้อมูลทดสอบ ต้องไม่เรียกขณะมีคำขอ HTTP ค้าง เพราะเชื่อมต่อเดียวกัน
    async asOwner(operation) {
      await database.exec('RESET ROLE')
      try { return await operation(database) } finally { await database.exec('SET ROLE p32_app') }
    },
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  }
}
