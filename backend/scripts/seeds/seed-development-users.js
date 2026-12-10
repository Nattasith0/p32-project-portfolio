import {
    hashPassword,
    verifyPassword,
} from '../../src/security/password.js'
import { DEVELOPMENT_USERS, REPORT_DEMO_ADVISOR, REPORT_DEMO_COURSE_MANAGER, REPORT_WORKSPACE_USERS } from './development-users.js'

function createSeedError(code) {
    const error = new Error(code)
    error.code = code
    return error
}

async function createOrValidateUser(client, definition, password) {
    const existingResult = await client.query(
        `
      SELECT
        username,
        email,
        display_name,
        password_hash,
        is_active,
        email_verified_at
      FROM p32.users
      WHERE user_id = $1
      FOR UPDATE
    `,
        [definition.userId]
    )

    const existing = existingResult.rows[0]

    if (existing) {
        const accountMatches =
            existing.username === definition.username &&
            existing.email === definition.email &&
            existing.display_name === definition.displayName &&
            existing.is_active === true &&
            existing.email_verified_at !== null

        if (!accountMatches) {
            throw createSeedError('DEV_SEED_ACCOUNT_CONFLICT')
        }

        const passwordMatches = await verifyPassword(
            existing.password_hash,
            password
        )

        if (!passwordMatches) {
            throw createSeedError('DEV_SEED_PASSWORD_CONFLICT')
        }

        const roleResult = await client.query(
            `
        SELECT role_code, assigned_by
        FROM p32.user_roles
        WHERE user_id = $1
      `,
            [definition.userId]
        )

        const assignment = roleResult.rows[0]

        if (
            roleResult.rows.length !== 1 ||
            assignment.role_code !== definition.roleCode ||
            assignment.assigned_by !== definition.assignedByUserId
        ) {
            throw createSeedError('DEV_SEED_ROLE_CONFLICT')
        }

        return {
            username: definition.username,
            role: definition.roleCode,
            action: 'unchanged',
        }
    }

    const passwordHash = await hashPassword(password)

    // จำลองสถานะยืนยันอีเมลเฉพาะข้อมูลทดสอบในฐานพัฒนา
    await client.query(
        `
      INSERT INTO p32.users (
        user_id,
        username,
        email,
        display_name,
        password_hash,
        email_verified_at,
        is_active
      )
      VALUES ($1, $2, $3, $4, $5, now(), TRUE)
    `,
        [
            definition.userId,
            definition.username,
            definition.email,
            definition.displayName,
            passwordHash,
        ]
    )

    await client.query(
        `
      INSERT INTO p32.user_roles (
        user_id,
        role_code,
        assigned_by
      )
      VALUES ($1, $2, $3)
    `,
        [
            definition.userId,
            definition.roleCode,
            definition.assignedByUserId,
        ]
    )

    return {
        username: definition.username,
        role: definition.roleCode,
        action: 'created',
    }
}

const REPORT_DEMO_COURSE_ID = '00000032-0000-4000-8000-000000000011'
const REPORT_DEMO_PROJECTS = [
    ['00000032-0000-4000-8000-000000000021', 'กลุ่มทดสอบรายงาน'],
    ['00000032-0000-4000-8000-000000000022', 'กลุ่มทดสอบข้อมูลความก้าวหน้า'],
]

async function seedReportWorkspace(client) {
    const student = DEVELOPMENT_USERS.find(({ roleCode }) => roleCode === 'student')
    await client.query(
        `INSERT INTO p32.course_offerings (course_offering_id, course_code, academic_year, term_code)
         VALUES ($1, 'P32-REPORT-DEMO', 2569, '1')
         ON CONFLICT (course_offering_id) DO NOTHING`,
        [REPORT_DEMO_COURSE_ID]
    )
    for (const [projectId, label] of REPORT_DEMO_PROJECTS) {
        await client.query(
            `INSERT INTO p32.projects (project_id, course_offering_id, group_label)
             VALUES ($1, $2, $3)
             ON CONFLICT (project_id) DO NOTHING`,
            [projectId, REPORT_DEMO_COURSE_ID, label]
        )
        const match = await client.query(
            `SELECT 1 FROM p32.projects AS project
             JOIN p32.course_offerings AS course USING (course_offering_id)
             WHERE project.project_id = $1 AND course.course_offering_id = $2
               AND project.group_label = $3
               AND course.course_code = 'P32-REPORT-DEMO' AND course.academic_year = 2569 AND course.term_code = '1'
             FOR SHARE OF project, course`,
            [projectId, REPORT_DEMO_COURSE_ID, label]
        )
        if (match.rowCount !== 1) throw createSeedError('DEV_SEED_REPORT_WORKSPACE_CONFLICT')

        await client.query(
            `INSERT INTO p32.project_participants (project_id, user_id, relationship)
             VALUES ($1, $2, 'student'), ($1, $3, 'advisor')
             ON CONFLICT (project_id, user_id, relationship) DO NOTHING`,
            [projectId, student.userId, REPORT_DEMO_ADVISOR.userId]
        )
    }
    await client.query(
        `INSERT INTO p32.course_manager_assignments (course_offering_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (course_offering_id, user_id) DO NOTHING`,
        [REPORT_DEMO_COURSE_ID, REPORT_DEMO_COURSE_MANAGER.userId]
    )
}

// เรียกด้วย client และค่าตั้งที่ผ่าน preflight จากสคริปต์หลักแล้ว
export async function seedDevelopmentUsers(
    client,
    environment = process.env,
    { includeReportWorkspace = false } = {}
) {
    await client.query('BEGIN')

    try {
        const lockResult = await client.query(`
      SELECT pg_try_advisory_xact_lock(32, 1) AS acquired
    `)

        if (!lockResult.rows[0].acquired) {
            throw createSeedError('DEV_SEED_BUSY')
        }

        const results = []

        const definitions = includeReportWorkspace
            ? [...DEVELOPMENT_USERS, ...REPORT_WORKSPACE_USERS]
            : DEVELOPMENT_USERS
        for (const definition of definitions) {
            const password = environment[definition.passwordEnvName]

            const result = await createOrValidateUser(
                client,
                definition,
                password
            )

            results.push(result)
        }

        if (includeReportWorkspace) await seedReportWorkspace(client)

        await client.query('COMMIT')
        return results
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    }
}