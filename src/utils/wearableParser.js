import { treadmillKcalPerMin } from './activityCalc.js'

const EARTH_RADIUS_KM = 6371
// GPS hataları için sınırlar: 35 m/s üstü hız ve 1,5 m altı yükseklik farkı sayılmaz
const MAX_REALISTIC_SPEED_MS = 35
const ELEVATION_NOISE_M = 1.5

// MET: aktivitenin dinlenmeye göre kaç kat enerji harcattığı
const SPORT_MET = {
  Yürüyüş: 3.8,
  Koşu: 9.8,
  'Doğa yürüyüşü': 6.0,
  Bisiklet: 7.5,
  Yüzme: 7.0,
  'Ağırlık / Fitness': 5.0,
  Yoga: 3.0,
  Futbol: 7.5,
  Diğer: 5.0,
}

export const SUPPORTED_EXTENSIONS = ['.gpx', '.tcx', '.xml', '.csv']

// İki GPS noktası arasındaki mesafe (Haversine formülü, dünyayı küre kabul eder)
export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Cihazların farklı yazdığı spor adlarını bizim türlerimize çevirir.
// Ad tanınmazsa ortalama hıza bakarak tahmin eder.
export function mapSportType(rawType, avgSpeedKmh = null) {
  const s = String(rawType || '').toLowerCase()
  if (/trail|hik|doğa|doga|trek|mount/.test(s)) return 'Doğa yürüyüşü'
  if (/run|koş|kos|jog|treadmill|marathon/.test(s)) return 'Koşu'
  if (/walk|yür|yur/.test(s)) return 'Yürüyüş'
  if (/cycl|bik|bisiklet|spin|ride/.test(s)) return 'Bisiklet'
  if (/swim|yüz|yuz/.test(s)) return 'Yüzme'
  if (/strength|weight|fitness|gym|ağırlık|agirlik|cross|hiit|functional/.test(s)) return 'Ağırlık / Fitness'
  if (/yoga|pilates|stretch/.test(s)) return 'Yoga'
  if (/soccer|football|futbol/.test(s)) return 'Futbol'
  if (avgSpeedKmh != null && avgSpeedKmh > 0) {
    if (avgSpeedKmh >= 15) return 'Bisiklet'
    if (avgSpeedKmh >= 7.2) return 'Koşu'
    return 'Yürüyüş'
  }
  return 'Diğer'
}

// Farklı tarih biçimlerini YYYY-AA-GG yapar
function toLocalDate(dateInput) {
  if (!dateInput) return new Date().toLocaleDateString('en-CA')
  const raw = String(dateInput).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const dmy = /^(\d{2})[./-](\d{2})[./-](\d{4})/.exec(raw)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) return parsed.toLocaleDateString('en-CA')
  return new Date().toLocaleDateString('en-CA')
}

// Cihaz saati yanlışsa gelecek tarihli kayıt oluşmasın
function clampToday(dateStr) {
  const today = new Date().toLocaleDateString('en-CA')
  return dateStr > today ? today : dateStr
}

// Dosyada kalori yoksa tahmin eder: koşu ve yürüyüşte hız/eğim, diğerlerinde MET
function estimateCalories(type, durationMin, weightKg, speedKmh, inclinePct) {
  const w = Number(weightKg) || 70
  if (durationMin <= 0) return 0
  if ((type === 'Koşu' || type === 'Yürüyüş') && speedKmh > 0) {
    const clampedSpeed = type === 'Koşu' ? Math.min(25, Math.max(6, speedKmh)) : Math.min(8, Math.max(2, speedKmh))
    const clampedIncline = Math.min(15, Math.max(0, inclinePct || 0))
    return Math.round(treadmillKcalPerMin(type, clampedSpeed, clampedIncline, w) * durationMin)
  }
  const met = SPORT_MET[type] ?? 5.0
  return Math.round(met * w * (durationMin / 60))
}

// Binlerce yükseklik noktasını çizim için en fazla 32 noktaya indirir
function downsample(values, maxPoints = 32) {
  if (values.length <= maxPoints) return values.map((v) => Math.round(v * 10) / 10)
  const step = (values.length - 1) / (maxPoints - 1)
  return Array.from({ length: maxPoints }, (_, i) => {
    const v = values[Math.round(i * step)]
    return Math.round(v * 10) / 10
  })
}

// Dosyayı oluşturan cihazı bulur
function detectSourceFromXml(text, fallback) {
  const creatorMatch = /creator="([^"]+)"/i.exec(text) || /<Name>([^<]+)<\/Name>/i.exec(text)
  const hay = (creatorMatch?.[1] || '').toLowerCase()
  if (hay.includes('apple')) return 'Apple Watch'
  if (hay.includes('garmin')) return 'Garmin'
  if (hay.includes('fitbit')) return 'Fitbit'
  if (hay.includes('samsung')) return 'Samsung Galaxy Watch'
  if (hay.includes('strava')) return 'Strava'
  if (hay.includes('polar')) return 'Polar'
  return fallback
}

// XML içinden <etiket>değer</etiket> okur. ns3:hr gibi önekli etiketleri de tanır.
function extractTag(block, tagName) {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'i')
  const m = re.exec(block)
  return m ? m[1].trim() : null
}

// Etiketin özelliğini okur: lat="41.0" gibi
function extractAttr(tagOpen, attrName) {
  const re = new RegExp(`${attrName}\\s*=\\s*"([^"]*)"`, 'i')
  const m = re.exec(tagOpen)
  return m ? m[1] : null
}

// GPX: GPS noktalarından oluşan rota. Mesafe, süre ve tırmanış noktalardan hesaplanır.
export function parseGPX(xmlText, { weightKg = 70, sourceOverride = '' } = {}) {
  if (!/<gpx\b/i.test(xmlText)) {
    throw new Error('Geçerli bir GPX dosyası bulunamadı.')
  }

  const trkBlocks = [...xmlText.matchAll(/<trk\b[^>]*>([\s\S]*?)<\/trk>/gi)].map((m) => m[1])
  const blocks = trkBlocks.length > 0 ? trkBlocks : [xmlText]
  const detectedSource = sourceOverride || detectSourceFromXml(xmlText, 'GPX Cihaz')
  const results = []

  blocks.forEach((block, idx) => {
    const ptMatches = [...block.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/gi)]
    if (ptMatches.length < 2) return

    const points = ptMatches
      .map((m) => {
        const lat = Number(extractAttr(m[1], 'lat'))
        const lon = Number(extractAttr(m[1], 'lon'))
        const eleStr = extractTag(m[2], 'ele')
        const timeStr = extractTag(m[2], 'time')
        const hrStr = extractTag(m[2], 'hr')
        const timeMs = timeStr ? Date.parse(timeStr) : NaN
        return {
          lat,
          lon,
          ele: eleStr !== null ? Number(eleStr) : null,
          timeMs: Number.isNaN(timeMs) ? null : timeMs,
          hr: hrStr !== null && Number(hrStr) > 0 ? Number(hrStr) : null,
        }
      })
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))

    if (points.length < 2) return

    let distanceKm = 0
    let elevationGain = 0
    let lastAnchorEle = points.find((p) => p.ele !== null)?.ele ?? null
    const elevSeries = []
    const hrValues = []

    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      if (p.ele !== null) elevSeries.push(p.ele)
      if (p.hr !== null) hrValues.push(p.hr)
      if (i === 0) continue

      const prev = points[i - 1]
      const segKm = haversineKm(prev.lat, prev.lon, p.lat, p.lon)
      const dtSec = p.timeMs && prev.timeMs ? (p.timeMs - prev.timeMs) / 1000 : null

      // Gerçekçi olmayan sıçrama: GPS hatası, bu parça atlanır
      if (dtSec !== null && dtSec > 0 && (segKm * 1000) / dtSec > MAX_REALISTIC_SPEED_MS) {
        continue
      }
      if (segKm * 1000 >= 0.5) {
        distanceKm += segKm
      }
      // Küçük yükseklik oynamaları tırmanış sayılmaz
      if (p.ele !== null && lastAnchorEle !== null) {
        const delta = p.ele - lastAnchorEle
        if (delta >= ELEVATION_NOISE_M) {
          elevationGain += delta
          lastAnchorEle = p.ele
        } else if (delta <= -ELEVATION_NOISE_M) {
          lastAnchorEle = p.ele
        }
      }
    }

    const timed = points.filter((p) => p.timeMs !== null)
    let durationMin
    let firstTimeMs = null
    if (timed.length >= 2) {
      const times = timed.map((p) => p.timeMs)
      firstTimeMs = Math.min(...times)
      const lastTimeMs = Math.max(...times)
      durationMin = Math.min(600, Math.max(1, Math.round((lastTimeMs - firstTimeMs) / 60000)))
    } else if (distanceKm > 0) {
      // Zaman bilgisi yoksa saatte 8 km varsayılır
      durationMin = Math.min(600, Math.max(1, Math.round((distanceKm / 8) * 60)))
    } else {
      return
    }

    const rawName = extractTag(block, 'name') || `GPX Antrenmanı #${idx + 1}`
    const rawType = extractTag(block, 'type') || rawName
    const speedKmh = distanceKm > 0 ? Math.round((distanceKm / (durationMin / 60)) * 10) / 10 : null
    const type = mapSportType(rawType, speedKmh)
    const inclinePct =
      distanceKm > 0.05 && elevationGain > 0
        ? Math.min(15, Math.round((elevationGain / (distanceKm * 1000)) * 1000) / 10)
        : 0
    const calories = estimateCalories(type, durationMin, weightKg, speedKmh, inclinePct)
    const avgHr = hrValues.length ? Math.round(hrValues.reduce((s, v) => s + v, 0) / hrValues.length) : null
    const activityDate = clampToday(toLocalDate(firstTimeMs ? new Date(firstTimeMs).toISOString() : null))

    results.push({
      title: rawName,
      type,
      activity_date: activityDate,
      duration_min: durationMin,
      calories_burned: calories,
      source: detectedSource,
      distance_km: Math.round(distanceKm * 100) / 100,
      speed_kmh: speedKmh,
      incline_pct: inclinePct,
      elevation_gain_m: Math.round(elevationGain),
      avg_hr: avgHr,
      elevation_profile: elevSeries.length >= 2 ? downsample(elevSeries) : [],
      format: 'GPX',
      notes: `${rawName}${avgHr ? ` · Ort. nabız ${avgHr} bpm` : ''}${elevationGain >= 5 ? ` · +${Math.round(elevationGain)} m` : ''}`,
    })
  })

  if (results.length === 0) {
    throw new Error('GPX dosyasında geçerli bir GPS rotası (trkpt) bulunamadı.')
  }
  return results
}

// TCX (Garmin): süre, mesafe ve kalori dosyada hazır gelir, eksikse hesaplanır
export function parseTCX(xmlText, { weightKg = 70, sourceOverride = '' } = {}) {
  if (!/<TrainingCenterDatabase\b/i.test(xmlText) && !/<Activity\b[^>]*Sport=/i.test(xmlText)) {
    throw new Error('Geçerli bir TCX dosyası bulunamadı.')
  }

  const activityMatches = [...xmlText.matchAll(/<Activity\b([^>]*)>([\s\S]*?)<\/Activity>/gi)]
  if (activityMatches.length === 0) {
    throw new Error('TCX dosyasında aktivite kaydı bulunamadı.')
  }

  const detectedSource = sourceOverride || detectSourceFromXml(xmlText, 'Garmin')
  const results = []

  activityMatches.forEach((m, idx) => {
    const sport = extractAttr(m[1], 'Sport') || ''
    const body = m[2]
    const idDate = extractTag(body, 'Id')

    // Bir antrenman birden çok tura (Lap) bölünebilir, turlar toplanır
    const laps = [...body.matchAll(/<(?:[\w-]+:)?Lap\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Lap>/gi)]
    const sumMatches = (tag) => laps.reduce((sum, lap) => {
      const summary = lap[1]
        .replace(/<(?:[\w-]+:)?Track\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?Track>/gi, '')
        .replace(/<(?:[\w-]+:)?Trackpoint\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?Trackpoint>/gi, '')
      const value = Number(extractTag(summary, tag))
      return sum + (Number.isFinite(value) && value > 0 ? value : 0)
    }, 0)

    const totalTimeSec = sumMatches('TotalTimeSeconds')
    const totalDistMeters = sumMatches('DistanceMeters')
    const reportedCalories = Math.round(sumMatches('Calories'))

    const tpMatches = [...body.matchAll(/<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/gi)]
    const elevSeries = []
    const hrValues = []
    let elevationGain = 0
    let lastEle = null
    let gpsDistKm = 0
    let prevPos = null

    tpMatches.forEach((tp) => {
      const tb = tp[1]
      const alt = extractTag(tb, 'AltitudeMeters')
      if (alt !== null && Number.isFinite(Number(alt))) {
        const val = Number(alt)
        elevSeries.push(val)
        if (lastEle !== null) {
          const delta = val - lastEle
          if (delta >= ELEVATION_NOISE_M) {
            elevationGain += delta
            lastEle = val
          } else if (delta <= -ELEVATION_NOISE_M) {
            lastEle = val
          }
        } else {
          lastEle = val
        }
      }
      const hrBlock = extractTag(tb, 'HeartRateBpm')
      const hrVal = hrBlock ? Number(extractTag(hrBlock, 'Value')) : NaN
      if (Number.isFinite(hrVal) && hrVal > 0) hrValues.push(hrVal)

      const latText = extractTag(tb, 'LatitudeDegrees')
      const lonText = extractTag(tb, 'LongitudeDegrees')
      const lat = Number(latText)
      const lon = Number(lonText)
      if (latText !== null && lonText !== null && Number.isFinite(lat) && Number.isFinite(lon)) {
        if (prevPos) {
          const seg = haversineKm(prevPos.lat, prevPos.lon, lat, lon)
          if (seg * 1000 >= 0.5 && seg < 2) gpsDistKm += seg
        }
        prevPos = { lat, lon }
      }
    })

    if (totalTimeSec <= 0 && gpsDistKm <= 0) return
    const durationMin = Math.min(600, Math.max(1, Math.round((totalTimeSec > 0 ? totalTimeSec : (gpsDistKm / 8) * 3600) / 60)))
    const distanceKm = totalDistMeters > 0 ? totalDistMeters / 1000 : gpsDistKm
    const speedKmh = distanceKm > 0 ? Math.round((distanceKm / (durationMin / 60)) * 10) / 10 : null
    const type = mapSportType(sport, speedKmh)
    const inclinePct =
      distanceKm > 0.05 && elevationGain > 0
        ? Math.min(15, Math.round((elevationGain / (distanceKm * 1000)) * 1000) / 10)
        : 0
    const avgHrBlock = extractTag(body, 'AverageHeartRateBpm')
    const avgHrFromLap = avgHrBlock ? Number(extractTag(avgHrBlock, 'Value')) : NaN
    const avgHr = Number.isFinite(avgHrFromLap)
      ? Math.round(avgHrFromLap)
      : hrValues.length
        ? Math.round(hrValues.reduce((s, v) => s + v, 0) / hrValues.length)
        : null

    const calories =
      reportedCalories > 0 ? reportedCalories : estimateCalories(type, durationMin, weightKg, speedKmh, inclinePct)

    results.push({
      title: `${type} (${detectedSource} #${idx + 1})`,
      type,
      activity_date: clampToday(toLocalDate(idDate)),
      duration_min: durationMin,
      calories_burned: calories,
      source: detectedSource,
      distance_km: Math.round(distanceKm * 100) / 100,
      speed_kmh: speedKmh,
      incline_pct: inclinePct,
      elevation_gain_m: Math.round(elevationGain),
      avg_hr: avgHr,
      elevation_profile: elevSeries.length >= 2 ? downsample(elevSeries) : [],
      format: 'TCX',
      notes: `${detectedSource} TCX aktarımı${avgHr ? ` · Ort. nabız ${avgHr} bpm` : ''}${elevationGain >= 5 ? ` · +${Math.round(elevationGain)} m` : ''}`,
    })
  })

  if (results.length === 0) {
    throw new Error('TCX dosyasında geçerli süreye sahip aktivite bulunamadı.')
  }
  return results
}

// Apple Health: her <Workout> etiketi bir antrenmandır. Birimler dakika, km ve kcal'e çevrilir.
export function parseAppleHealthXML(xmlText, { weightKg = 70, sourceOverride = '' } = {}) {
  const workouts = [...xmlText.matchAll(/<Workout\b([^>]*?)(?:\/>|>[\s\S]*?<\/Workout>)/gi)]
  if (workouts.length === 0) {
    throw new Error('Apple Health dosyasında <Workout> antrenman kaydı bulunamadı.')
  }

  const results = []
  workouts.forEach((m) => {
    const attrs = m[1]
    const rawType = extractAttr(attrs, 'workoutActivityType') || ''
    const durVal = Number(extractAttr(attrs, 'duration'))
    const durUnit = (extractAttr(attrs, 'durationUnit') || 'min').toLowerCase()
    if (!Number.isFinite(durVal) || durVal <= 0) return

    let durationMin = durVal
    if (durUnit === 's' || durUnit === 'sec') durationMin = durVal / 60
    else if (durUnit === 'hr' || durUnit === 'h') durationMin = durVal * 60
    durationMin = Math.max(1, Math.round(durationMin))

    const distVal = Number(extractAttr(attrs, 'totalDistance'))
    const distUnit = (extractAttr(attrs, 'totalDistanceUnit') || 'km').toLowerCase()
    let distanceKm = 0
    if (Number.isFinite(distVal) && distVal > 0) {
      if (distUnit === 'mi') distanceKm = distVal * 1.60934
      else if (distUnit === 'm') distanceKm = distVal / 1000
      else distanceKm = distVal
    }

    const energyVal = Number(extractAttr(attrs, 'totalEnergyBurned'))
    const energyUnit = (extractAttr(attrs, 'totalEnergyBurnedUnit') || 'kcal').toLowerCase()
    let reportedCalories = 0
    if (Number.isFinite(energyVal) && energyVal > 0) {
      reportedCalories = energyUnit === 'kj' ? Math.round(energyVal / 4.184) : Math.round(energyVal)
    }

    const startDate = extractAttr(attrs, 'startDate')
    const sourceName = sourceOverride || extractAttr(attrs, 'sourceName') || 'Apple Watch'
    const speedKmh = distanceKm > 0 ? Math.round((distanceKm / (durationMin / 60)) * 10) / 10 : null
    const type = mapSportType(rawType.replace(/^HKWorkoutActivityType/i, ''), speedKmh)
    const calories = reportedCalories > 0 ? reportedCalories : estimateCalories(type, durationMin, weightKg, speedKmh, 0)

    results.push({
      title: `${type} (${sourceName})`,
      type,
      activity_date: clampToday(toLocalDate(startDate)),
      duration_min: durationMin,
      calories_burned: calories,
      source: sourceName,
      distance_km: Math.round(distanceKm * 100) / 100,
      speed_kmh: speedKmh,
      incline_pct: 0,
      elevation_gain_m: 0,
      avg_hr: null,
      elevation_profile: [],
      format: 'Apple Health',
      notes: `${sourceName} Apple Health aktarımı`,
    })
  })

  if (results.length === 0) {
    throw new Error('Apple Health dosyasında geçerli süreye sahip antrenman bulunamadı.')
  }
  return results
}

// Tırnak içindeki ayraçları bölmeden CSV satırını hücrelere ayırır
function splitCsvLine(line, sep) {
  const cells = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === sep && !inQuotes) {
      cells.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  cells.push(cur.trim())
  return cells
}

// "5,2 km" => 5.2
function parseNumber(val) {
  if (val == null) return NaN
  const cleaned = String(val).replace(/[^\d.,-]/g, '').replace(',', '.')
  return cleaned === '' ? NaN : Number(cleaned)
}

// CSV süresini dakika veya saat:dakika:saniye biçiminden dakikaya çevirir.
function parseDuration(val) {
  const raw = String(val ?? '').trim()
  if (raw.includes(':')) {
    const match = /^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(raw)
    if (!match) return NaN
    return Number(match[1]) * 60 + Number(match[2]) + Number(match[3]) / 60
  }
  if (!/^\d+(?:[.,]\d+)?\s*(?:min(?:ute)?s?|dk|dakika)?$/i.test(raw)) return NaN
  return parseNumber(raw)
}

// CSV: sütun sırası sabit değildir, başlıklar Türkçe veya İngilizce adlarından tanınır
export function parseActivityCSV(csvText, { weightKg = 70, sourceOverride = '' } = {}) {
  const clean = csvText.replace(/^\uFEFF/, '').trim()
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) {
    throw new Error('CSV dosyası başlık satırı ve en az 1 kayıt içermelidir.')
  }

  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ','
  const headers = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase())

  const findCol = (pattern) => headers.findIndex((h) => pattern.test(h))
  const iDate = findCol(/date|tarih|day|gün|gun|start/)
  const iType = findCol(/type|tür|tur|activity|aktivite|sport|workout/)
  const iDur = findCol(/duration|süre|sure|minutes|dk|time/)
  const iCal = findCol(/calor|kalori|kcal|energy/)
  const iDist = findCol(/dist|mesafe|km/)
  const iSource = findCol(/source|kaynak|device|cihaz/)
  const iNotes = findCol(/note|not|title|name/)

  if (iDur === -1) {
    throw new Error('CSV dosyasında süre (duration/süre) sütunu gerekli.')
  }

  const results = []
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r], sep)
    const rawDur = parseDuration(cols[iDur])
    const rawCal = iCal >= 0 ? parseNumber(cols[iCal]) : NaN
    const rawDist = iDist >= 0 ? parseNumber(cols[iDist]) : NaN

    if (!Number.isFinite(rawDur) || rawDur < 0.5 || rawDur > 600) {
      throw new Error(`CSV ${r + 1}. satır: süre 1–600 dakika veya SS:DD:ss biçiminde olmalı.`)
    }
    const durationMin = Math.round(rawDur)
    const distanceKm = Number.isFinite(rawDist) && rawDist > 0 ? Math.min(500, rawDist) : 0
    const speedKmh = distanceKm > 0 ? Math.round((distanceKm / (durationMin / 60)) * 10) / 10 : null
    const type = mapSportType(iType >= 0 ? cols[iType] : '', speedKmh)
    const calories =
      Number.isFinite(rawCal) && rawCal > 0
        ? Math.min(10000, Math.round(rawCal))
        : estimateCalories(type, durationMin, weightKg, speedKmh, 0)

    if (durationMin <= 0 || calories <= 0) continue

    const source = sourceOverride || (iSource >= 0 && cols[iSource]) || 'Fitbit'
    const noteText = iNotes >= 0 && cols[iNotes] ? cols[iNotes] : `${source} CSV aktarımı`

    results.push({
      title: noteText,
      type,
      activity_date: clampToday(toLocalDate(iDate >= 0 ? cols[iDate] : null)),
      duration_min: durationMin,
      calories_burned: calories,
      source,
      distance_km: Math.round(distanceKm * 100) / 100,
      speed_kmh: speedKmh,
      incline_pct: 0,
      elevation_gain_m: 0,
      avg_hr: null,
      elevation_profile: [],
      format: 'CSV',
      notes: noteText,
    })
  }

  if (results.length === 0) {
    throw new Error('CSV dosyasında aktarılabilir geçerli aktivite satırı bulunamadı.')
  }
  return results
}

// Dosya türünü uzantıdan veya içerikten anlar ve doğru okuyucuya gönderir
export function parseWearableFile(filename, content, options = {}) {
  const text = String(content || '').trim()
  if (!text) throw new Error('Seçilen dosya boş.')

  const lower = String(filename || '').toLowerCase()
  const dot = lower.lastIndexOf('.')
  const ext = dot >= 0 ? lower.slice(dot) : ''
  if (ext === '.gpx' || /<gpx\b/i.test(text)) {
    return parseGPX(text, options)
  }
  if (ext === '.tcx' || /<TrainingCenterDatabase\b/i.test(text)) {
    return parseTCX(text, options)
  }
  if (ext === '.xml' || /<HealthData\b/i.test(text) || /<Workout\b/i.test(text)) {
    return parseAppleHealthXML(text, options)
  }
  if (ext === '.csv') {
    return parseActivityCSV(text, options)
  }
  throw new Error('Desteklenmeyen dosya türü. GPX, TCX, Apple Health XML veya CSV dosyası seçin.')
}

// Tarih, tür, süre ve yaklaşık kaloriden oluşan kimlik. İkisi aynıysa kayıt aynı sayılır.
export function activityFingerprint(item) {
  const date = item.activity_date || ''
  const type = item.type || ''
  const dur = Math.round(Number(item.duration_min) || 0)
  const kcal = Math.round(Number(item.calories_burned) || 0)
  return `${date}|${type}|${dur}|${Math.round(kcal / 10)}`
}

// Veritabanında veya aynı yüklemede tekrar eden kayıtları işaretler
export function markDuplicates(parsedItems, existingActivities = []) {
  const existingSet = new Set(existingActivities.map(activityFingerprint))
  const seenInBatch = new Set()
  return parsedItems.map((item, idx) => {
    const fp = activityFingerprint(item)
    const isDuplicate = existingSet.has(fp) || seenInBatch.has(fp)
    seenInBatch.add(fp)
    return {
      ...item,
      _key: `${fp}-${idx}`,
      isDuplicate,
    }
  })
}

// Okunan antrenmanı `activities` tablosunun sütunlarına çevirir
export function toActivityRow(item, userId) {
  const details = {
    import_format: item.format,
    ...(item.speed_kmh ? { speed: item.speed_kmh, incline: item.incline_pct || 0 } : {}),
    ...(item.distance_km ? { distance: item.distance_km } : {}),
    ...(item.elevation_gain_m ? { elevation_gain_m: item.elevation_gain_m } : {}),
    ...(item.avg_hr ? { avg_hr: item.avg_hr } : {}),
  }

  return {
    user_id: userId,
    type: item.type,
    duration_min: item.duration_min,
    calories_burned: item.calories_burned,
    activity_date: item.activity_date,
    notes: item.notes || `${item.source} üzerinden aktarıldı`,
    source: item.source || 'Cihaz',
    details,
  }
}
