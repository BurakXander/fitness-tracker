export function formatCSV(rows, columns) {
  const SEP = ';'

  const escape = (value) => {
    let s = value === null || value === undefined ? '' : String(value)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const header = columns.map((c) => escape(c.label)).join(SEP)
  const lines = rows.map((r) => columns.map((c) => escape(r[c.key])).join(SEP))
  return '\uFEFF' + [header, ...lines].join('\r\n')
}

export function downloadCSV(filename, rows, columns) {
  const csv = formatCSV(rows, columns)

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}