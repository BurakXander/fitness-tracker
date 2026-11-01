// Saf JavaScript: Blob + DOM ile CSV indirme
export function downloadCSV(filename, rows, columns) {
  const SEP = ';' // Türkçe Excel ayırıcısı

  const escape = (value) => {
    const s = value === null || value === undefined ? '' : String(value)
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const header = columns.map((c) => escape(c.label)).join(SEP)
  const lines = rows.map((r) => columns.map((c) => escape(r[c.key])).join(SEP))

  // \uFEFF: Excel'de Türkçe karakterlerin düzgün görünmesi için
  const csv = '\uFEFF' + [header, ...lines].join('\r\n')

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