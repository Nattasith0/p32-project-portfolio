const pageSize = 20

export function createSpecialCaseRepository(database) {
  async function listProjects(actor, after) {
    const { rows: [{ result }] } = await database.query('SELECT p32.list_special_case_projects($1, $2) AS result', [actor, after])
    return { projects: result.slice(0, pageSize), nextCursor: result.length > pageSize ? result[pageSize - 1].projectId : null }
  }

  async function list(actor, projectId, after) {
    const { rows: [{ result }] } = await database.query('SELECT p32.list_special_cases($1, $2, $3) AS result', [actor, projectId, after])
    if (result === null) return null
    const { cases, recorder } = result
    return { cases: cases.slice(0, pageSize), recorder, nextCursor: cases.length > pageSize ? cases[pageSize - 1].caseId : null }
  }

  async function setRecorder(actor, projectId, username) {
    const { rows: [{ result }] } = await database.query('SELECT p32.set_special_case_recorder($1, $2, $3) AS result', [actor, projectId, username])
    return result
  }

  async function create(actor, projectId, { caseId, kind, reason, pdf }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.create_special_case($1, $2, $3, $4, $5, $6) AS result', [actor, projectId, caseId, kind, reason, pdf],
    )
    return result
  }

  async function decide(actor, caseId, { outcome, authority, note, pdf, startDate, dueDate }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_special_case_decision($1, $2, $3, $4, $5, $6, $7::date, $8::date) AS result',
      [actor, caseId, outcome, authority, note, pdf, startDate, dueDate],
    )
    return result
  }

  async function getPdf(actor, caseId, decision) {
    const { rows: [{ result }] } = await database.query('SELECT p32.get_special_case_pdf($1, $2, $3) AS result', [actor, caseId, decision])
    return result
  }

  return { listProjects, list, setRecorder, create, decide, getPdf }
}
