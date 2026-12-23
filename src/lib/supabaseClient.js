import { createClient } from '@supabase/supabase-js'

// Bütün sayfalar aynı bağlantıyı kullanır. Anahtarlar koda yazılmaz, .env.local dosyasından okunur.
// Buradaki anon anahtar herkese açıktır; veriyi veritabanındaki RLS kuralları korur.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
