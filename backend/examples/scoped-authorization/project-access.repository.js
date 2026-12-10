export function createProjectAccessRepository(database) {
  if (typeof database?.query !== 'function') {
    throw new TypeError('A database query executor is required')
  }

  async function findAccessForProject({ userId, projectId }) {
    const { rows } = await database.query(
      `
        SELECT
          $1::uuid AS "userId",
          p.project_id AS "projectId",
          EXISTS (
            SELECT 1
            FROM p32.project_participants AS participant
            WHERE participant.project_id = p.project_id
              AND participant.user_id = $1
              AND participant.relationship = 'student'
          ) AS "isProjectMember",
          EXISTS (
            SELECT 1
            FROM p32.project_participants AS participant
            WHERE participant.project_id = p.project_id
              AND participant.user_id = $1
              AND participant.relationship = 'advisor'
          ) AS "isProjectAdvisor",
          EXISTS (
            SELECT 1
            FROM p32.course_manager_assignments AS assignment
            WHERE assignment.course_offering_id = p.course_offering_id
              AND assignment.user_id = $1
          ) AS "managesProjectCourse"
        FROM p32.projects AS p
        WHERE p.project_id = $2
      `,
      [userId, projectId],
    )

    return rows[0] ?? null
  }

  return { findAccessForProject }
}
