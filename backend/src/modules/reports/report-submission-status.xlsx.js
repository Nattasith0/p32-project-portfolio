import writeExcelFile from 'write-excel-file/node'

const bangkokTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})
const headings = ['กลุ่มโครงงาน', 'สถานะ', 'รุ่นที่รับรอง', 'ที่ปรึกษารับรองเมื่อ', 'ผู้ดูแลตรวจเมื่อ']
const columns = [42, 35, 16, 27, 27].map((width) => ({ width }))
const headingStyle = { fontWeight: 'bold', color: '#FFFFFF', backgroundColor: '#172F49', height: 24 }

export function writeSubmissionStatusWorkbook({ courseCode, academicYear, termCode, projects }, roundNumber) {
  const rows = projects.map(({ groupLabel, versionNumber, approvedAt, reviewedAt }) => [
    { type: String, value: groupLabel.slice(0, 32767), wrap: true },
    reviewedAt ? 'ผู้ดูแลตรวจแล้ว' : approvedAt ? 'รอผู้ดูแลรายวิชาตรวจ' : 'ยังไม่มีรายงานที่รับรอง',
    versionNumber,
    approvedAt ? bangkokTime.format(new Date(approvedAt)) : null,
    reviewedAt ? bangkokTime.format(new Date(reviewedAt)) : null,
  ])
  const data = [
    [{ value: 'สถานะการส่งรายงานโครงงาน', columnSpan: 5, fontSize: 16, fontWeight: 'bold', height: 30 }],
    [{ type: String, value: courseCode + ' · เทอม ' + termCode + '/' + academicYear + ' · รอบที่ ' + roundNumber, columnSpan: 5 }],
    [{ value: 'เวลาไทย · จำนวน ' + projects.length + ' กลุ่ม', columnSpan: 5 }],
    [],
    headings.map((value) => ({ value, ...headingStyle })),
    ...rows,
  ]
  return writeExcelFile(data, { sheet: 'สถานะการส่งรายงาน', columns, stickyRowsCount: 5 }).toBuffer()
}
