// Kayıtları CSV metnine çevirir. columns: [{ key, label }]
export function formatCSV(rows, columns) {
  // Türkçe Excel sütunları virgülle değil noktalı virgülle ayırır
  const SEP = ';'

  const escape = (value) => {
    let s = value === null || value === undefined ? '' : String(value)
    // = + - @ ile başlayan metni Excel formül sanıp çalıştırabilir; başa ' koymak bunu önler
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    // Ayraç, tırnak veya satır sonu içeren hücre tırnak içine alınır
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const header = columns.map((c) => escape(c.label)).join(SEP)
  const lines = rows.map((r) => columns.map((c) => escape(r[c.key])).join(SEP))
  // \uFEFF (BOM) sayesinde Excel Türkçe karakterleri doğru okur
  return '\uFEFF' + [header, ...lines].join('\r\n')
}

// CSV'yi tarayıcıda dosya olarak indirir, sunucu gerekmez
export function downloadCSV(filename, rows, columns) {
  const csv = formatCSV(rows, columns)

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  // Görünmez bir bağlantı oluşturup tıklamak indirmeyi başlatır
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  // Geçici adresi bellekten sil
  URL.revokeObjectURL(url)
}
