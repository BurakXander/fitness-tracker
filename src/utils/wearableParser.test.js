import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  haversineKm,
  mapSportType,
  parseGPX,
  parseTCX,
  parseAppleHealthXML,
  parseActivityCSV,
  parseWearableFile,
  markDuplicates,
  toActivityRow,
} from './wearableParser.js'

test('haversineKm computes realistic GPS distances', () => {
  const d = haversineKm(40.96, 29.06, 40.97, 29.06)
  assert.ok(d > 1.05 && d < 1.18, `expected ~1.11 km, got ${d}`)
  assert.equal(haversineKm(41, 29, 41, 29), 0)
})

test('mapSportType maps English/Turkish sports and falls back to speed', () => {
  assert.equal(mapSportType('running'), 'Koşu')
  assert.equal(mapSportType('HKWorkoutActivityTypeCycling'), 'Bisiklet')
  assert.equal(mapSportType('hiking'), 'Doğa yürüyüşü')
  assert.equal(mapSportType('swimming'), 'Yüzme')
  assert.equal(mapSportType('unknown', 10.5), 'Koşu')
  assert.equal(mapSportType('unknown', 5.0), 'Yürüyüş')
  assert.equal(mapSportType('unknown', 20.0), 'Bisiklet')
})

test('parseGPX calculates distance, duration, elevation gain, HR and ACSM calories', () => {
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
  <gpx creator="StravaGPX" version="1.1">
    <trk>
      <name>Sahil Koşusu</name>
      <type>running</type>
      <trkseg>
        <trkpt lat="40.9600" lon="29.0600"><ele>10</ele><time>2026-12-10T07:00:00Z</time><extensions><gpxtpx:hr>140</gpxtpx:hr></extensions></trkpt>
        <trkpt lat="40.9700" lon="29.0600"><ele>25</ele><time>2026-12-10T07:06:00Z</time><extensions><gpxtpx:hr>152</gpxtpx:hr></extensions></trkpt>
        <trkpt lat="40.9800" lon="29.0600"><ele>40</ele><time>2026-12-10T07:12:00Z</time><extensions><gpxtpx:hr>158</gpxtpx:hr></extensions></trkpt>
      </trkseg>
    </trk>
  </gpx>`

  const items = parseGPX(gpx, { weightKg: 75 })
  assert.equal(items.length, 1)
  const run = items[0]
  assert.equal(run.type, 'Koşu')
  assert.equal(run.source, 'Strava')
  assert.equal(run.activity_date, '2026-12-10')
  assert.equal(run.duration_min, 12)
  assert.ok(run.distance_km > 2.1 && run.distance_km < 2.3)
  assert.equal(run.elevation_gain_m, 30)
  assert.equal(run.avg_hr, 150)
  assert.ok(run.calories_burned > 100)
  assert.equal(run.elevation_profile.length, 3)
})

test('parseTCX parses Garmin activity with reported calories and HR', () => {
  const tcx = `<?xml version="1.0" encoding="UTF-8"?>
  <TrainingCenterDatabase>
    <Activities>
      <Activity Sport="Biking">
        <Id>2026-12-11T09:00:00Z</Id>
        <Lap>
          <TotalTimeSeconds>2100</TotalTimeSeconds>
          <DistanceMeters>12500</DistanceMeters>
          <Calories>420</Calories>
          <AverageHeartRateBpm><Value>146</Value></AverageHeartRateBpm>
          <Track>
            <Trackpoint><AltitudeMeters>15</AltitudeMeters></Trackpoint>
            <Trackpoint><AltitudeMeters>55</AltitudeMeters></Trackpoint>
          </Track>
        </Lap>
      </Activity>
    </Activities>
  </TrainingCenterDatabase>`

  const items = parseTCX(tcx)
  assert.equal(items.length, 1)
  assert.equal(items[0].type, 'Bisiklet')
  assert.equal(items[0].duration_min, 35)
  assert.equal(items[0].distance_km, 12.5)
  assert.equal(items[0].calories_burned, 420)
  assert.equal(items[0].avg_hr, 146)
  assert.equal(items[0].elevation_gain_m, 40)
})

test('parseTCX sums lap distances without adding cumulative trackpoint distances', () => {
  const tcx = `<TrainingCenterDatabase><Activity Sport="Running"><Id>2025-01-01T10:00:00Z</Id>
    <Lap><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters>
      <Track><Trackpoint><DistanceMeters>500</DistanceMeters></Trackpoint>
      <Trackpoint><DistanceMeters>1000</DistanceMeters></Trackpoint></Track></Lap>
    <Lap><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters>
      <Track><Trackpoint><DistanceMeters>1500</DistanceMeters></Trackpoint>
      <Trackpoint><DistanceMeters>2000</DistanceMeters></Trackpoint></Track></Lap>
  </Activity></TrainingCenterDatabase>`
  const [activity] = parseTCX(tcx)
  assert.equal(activity.distance_km, 2)
  assert.equal(activity.duration_min, 20)
  assert.equal(activity.speed_kmh, 6)
})

test('parseAppleHealthXML converts units and extracts sourceName', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <HealthData>
    <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="2400" durationUnit="s"
      totalDistance="2" totalDistanceUnit="mi" totalEnergyBurned="836.8" totalEnergyBurnedUnit="kJ"
      sourceName="Apple Watch" startDate="2026-12-12 08:30:00 +0300" />
  </HealthData>`

  const items = parseAppleHealthXML(xml)
  assert.equal(items.length, 1)
  assert.equal(items[0].type, 'Yürüyüş')
  assert.equal(items[0].duration_min, 40)
  assert.ok(items[0].distance_km > 3.1 && items[0].distance_km < 3.3)
  assert.equal(items[0].calories_burned, 200)
  assert.equal(items[0].source, 'Apple Watch')
})

test('parseActivityCSV supports semicolon Turkish CSV and comma Fitbit CSV', () => {
  const csv = `Tarih;Tür;Süre (dk);Kalori;Mesafe (km);Kaynak\n14.12.2026;Koşu;30;350;5,1;Fitbit`
  const items = parseActivityCSV(csv)
  assert.equal(items.length, 1)
  assert.equal(items[0].activity_date, '2026-12-14')
  assert.equal(items[0].type, 'Koşu')
  assert.equal(items[0].duration_min, 30)
  assert.equal(items[0].calories_burned, 350)
  assert.equal(items[0].distance_km, 5.1)
  assert.equal(items[0].source, 'Fitbit')
})

test('parseActivityCSV reads clock durations and rejects missing or invalid durations', () => {
  const header = 'date,type,duration,calories\n'
  assert.equal(parseActivityCSV(header + '2025-01-01,Running,00:45:00,300')[0].duration_min, 45)
  assert.equal(parseActivityCSV(header + '2025-01-01,Running,01:30:30,300')[0].duration_min, 91)
  for (const duration of ['', '00:99:00', '00:45', '601', '0', 'abc45']) {
    assert.throws(() => parseActivityCSV(header + `2025-01-01,Running,${duration},300`), /süre/i)
  }
  assert.throws(() => parseActivityCSV('date,calories\n2025-01-01,300'), /süre/i)
})

test('markDuplicates flags existing records and toActivityRow matches DB schema', () => {
  const parsed = [
    {
      title: 'Koşu',
      type: 'Koşu',
      activity_date: '2026-12-10',
      duration_min: 30,
      calories_burned: 345,
      source: 'Strava',
      distance_km: 5.0,
      speed_kmh: 10,
      incline_pct: 1.5,
      elevation_gain_m: 75,
      avg_hr: 152,
      format: 'GPX',
      notes: 'Sabah koşusu',
    },
  ]
  const existing = [{ activity_date: '2026-12-10', type: 'Koşu', duration_min: 30, calories_burned: 348 }]
  const marked = markDuplicates(parsed, existing)
  assert.equal(marked[0].isDuplicate, true)

  const row = toActivityRow(marked[0], 'user-123')
  assert.equal(row.user_id, 'user-123')
  assert.equal(row.details.speed, 10)
  assert.equal(row.details.distance, 5.0)
  assert.equal(row.details.elevation_gain_m, 75)
  assert.equal(row.details.avg_hr, 152)
  assert.equal(row.details.import_format, 'GPX')
})

test('parseWearableFile throws clear error on empty or unsupported files', () => {
  assert.throws(() => parseWearableFile('empty.gpx', ''), /boş/i)
  assert.throws(() => parseWearableFile('notes.txt', 'hello world'), /Desteklenmeyen/i)
})
