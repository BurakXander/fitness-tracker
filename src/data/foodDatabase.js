// Temel yiyecek veritabanı
//
// Değerler 100 g (içeceklerde 100 ml) başınadır: [kcal, protein, yağ, karbonhidrat]
// Kaynaklar:
//   U = USDA FoodData Central (SR Legacy / FNDDS)
//   E = Türkiye'de satılan yaygın ürünlerin etiket değerleri (markaya göre değişebilir)
//   T = Tarife göre hesaplanmış tahmini değer (ev yapımı / restoran yemekleri)
// Porsiyon gramajları ortalama değerlerdir.

const CATEGORIES = {
  meat: 'Et ve tavuk',
  fish: 'Balık ve deniz ürünü',
  dairy: 'Yumurta ve süt ürünleri',
  grain: 'Ekmek ve tahıllar',
  legume: 'Baklagiller',
  veg: 'Sebzeler',
  fruit: 'Meyveler',
  nuts: 'Kuruyemiş ve tohumlar',
  fat: 'Yağlar ve kahvaltılıklar',
  dish: 'Türk yemekleri',
  soup: 'Çorbalar',
  fast: 'Hazır yemek',
  sweet: 'Tatlı ve atıştırmalık',
  drink: 'İçecekler',
}

// [ad, emoji, kategori, [kcal, p, y, k], porsiyon adı, porsiyon gramı, kaynak, arama kelimeleri?]
const RAW = [
  // ---------- Et ve tavuk ----------
  ['Tavuk göğsü (ızgara)', '🍗', 'meat', [165, 31, 3.6, 0], '1 porsiyon', 150, 'U', 'tavuk fileto'],
  ['Tavuk but (derisiz, pişmiş)', '🍗', 'meat', [179, 24.8, 8.2, 0], '1 porsiyon', 150, 'U', 'tavuk baget'],
  ['Tavuk kanat (pişmiş)', '🍗', 'meat', [290, 27, 19.5, 0], '1 adet', 35, 'U'],
  ['Hindi göğsü (fırın)', '🦃', 'meat', [147, 30.1, 2.1, 0], '1 porsiyon', 150, 'U'],
  ['Dana kıyma (%15 yağlı, pişmiş)', '🥩', 'meat', [250, 25.9, 15.5, 0], '1 porsiyon', 100, 'U', 'kiyma'],
  ['Dana kıyma (%20 yağlı, çiğ)', '🥩', 'meat', [254, 17.2, 20, 0], '100 g', 100, 'U'],
  ['Dana bonfile (ızgara)', '🥩', 'meat', [196, 28, 8.6, 0], '1 porsiyon', 150, 'U', 'biftek et'],
  ['Kuzu but (fırın)', '🍖', 'meat', [258, 25.6, 16.5, 0], '1 porsiyon', 150, 'U', 'kuzu eti'],
  ['Dana ciğer (tavada)', '🥩', 'meat', [175, 26.5, 4.7, 5.2], '1 porsiyon', 100, 'U', 'ciger'],
  ['Izgara köfte', '🍖', 'meat', [230, 18, 15, 6], '1 adet', 30, 'T', 'kofte inegol'],
  ['Sucuk', '🌭', 'meat', [330, 18, 28, 1.5], '1 dilim', 10, 'E'],
  ['Pastırma', '🥓', 'meat', [200, 31, 8, 1], '1 dilim', 10, 'E'],
  ['Dana salam', '🥓', 'meat', [280, 13, 24, 3], '1 dilim', 15, 'E'],
  ['Sosis', '🌭', 'meat', [260, 12, 22, 4], '1 adet', 40, 'E'],
  ['Hindi füme', '🦃', 'meat', [105, 18, 2.5, 3], '1 dilim', 15, 'E'],
  ['Et döner', '🥙', 'meat', [220, 18, 15, 3], '1 porsiyon', 150, 'T', 'doner'],
  ['Tavuk döner', '🥙', 'meat', [180, 20, 10, 2], '1 porsiyon', 150, 'T', 'doner'],

  // ---------- Balık ve deniz ürünü ----------
  ['Somon (pişmiş)', '🐟', 'fish', [206, 22.1, 12.4, 0], '1 porsiyon', 150, 'U', 'salmon'],
  ['Ton balığı (suda, süzülmüş)', '🐟', 'fish', [116, 25.5, 0.8, 0], '1 kutu', 80, 'U', 'ton baligi konserve'],
  ['Ton balığı (yağlı, süzülmüş)', '🐟', 'fish', [198, 29.1, 8.2, 0], '1 kutu', 80, 'U', 'ton baligi konserve'],
  ['Levrek (pişmiş)', '🐟', 'fish', [124, 23.6, 2.6, 0], '1 porsiyon', 150, 'U'],
  ['Çipura (pişmiş)', '🐟', 'fish', [135, 24, 4.4, 0], '1 porsiyon', 150, 'T'],
  ['Hamsi', '🐟', 'fish', [131, 20.4, 4.8, 0], '1 porsiyon', 150, 'U'],
  ['Uskumru (pişmiş)', '🐟', 'fish', [262, 23.9, 17.8, 0], '1 porsiyon', 150, 'U'],
  ['Karides (haşlanmış)', '🦐', 'fish', [99, 24, 0.3, 0.2], '1 porsiyon', 100, 'U'],
  ['Sardalya (yağlı konserve)', '🐟', 'fish', [208, 24.6, 11.5, 0], '1 kutu', 90, 'U'],

  // ---------- Yumurta ve süt ürünleri ----------
  ['Yumurta (haşlanmış)', '🥚', 'dairy', [155, 12.6, 10.6, 1.1], '1 adet', 50, 'U', 'yumurta'],
  ['Yumurta akı', '🥚', 'dairy', [52, 10.9, 0.2, 0.7], '1 adet', 33, 'U', 'yumurta beyazi'],
  ['Omlet (sade)', '🍳', 'dairy', [154, 10.6, 11.7, 0.6], '1 porsiyon (2 yumurta)', 120, 'U'],
  ['Süt (tam yağlı)', '🥛', 'dairy', [61, 3.2, 3.3, 4.8], '1 bardak', 200, 'U'],
  ['Süt (yarım yağlı)', '🥛', 'dairy', [46, 3.3, 1.5, 4.8], '1 bardak', 200, 'E'],
  ['Yoğurt (tam yağlı)', '🥣', 'dairy', [61, 3.5, 3.3, 4.7], '1 kase', 150, 'U', 'yogurt'],
  ['Yoğurt (az yağlı)', '🥣', 'dairy', [63, 5.3, 1.6, 7], '1 kase', 150, 'U', 'yogurt light'],
  ['Süzme yoğurt', '🥣', 'dairy', [97, 9, 5, 4], '1 kase', 150, 'U', 'yogurt greek'],
  ['Ayran', '🥛', 'dairy', [37, 1.8, 2, 2.7], '1 bardak', 200, 'E'],
  ['Kefir', '🥛', 'dairy', [41, 3.8, 1, 4.5], '1 bardak', 200, 'U'],
  ['Beyaz peynir', '🧀', 'dairy', [264, 14.2, 21.3, 3.9], '1 dilim', 30, 'U', 'peynir feta'],
  ['Kaşar peyniri', '🧀', 'dairy', [360, 26, 28, 1.5], '1 dilim', 20, 'E', 'peynir kasar'],
  ['Lor peyniri', '🧀', 'dairy', [98, 13, 4, 3], '2 yemek kaşığı', 40, 'E', 'peynir'],
  ['Labne', '🧀', 'dairy', [230, 6, 22, 3], '1 yemek kaşığı', 20, 'E', 'peynir'],
  ['Krem peynir', '🧀', 'dairy', [342, 5.9, 34, 4.1], '1 yemek kaşığı', 20, 'U', 'peynir'],

  // ---------- Ekmek ve tahıllar ----------
  ['Beyaz ekmek', '🍞', 'grain', [266, 7.6, 3.3, 49], '1 dilim', 30, 'U', 'ekmek francala'],
  ['Tam buğday ekmeği', '🍞', 'grain', [252, 12.5, 3.5, 42.7], '1 dilim', 30, 'U', 'ekmek kepekli'],
  ['Çavdar ekmeği', '🍞', 'grain', [259, 8.5, 3.3, 48.3], '1 dilim', 30, 'U', 'ekmek'],
  ['Lavaş', '🫓', 'grain', [275, 9, 1.5, 56], '1 adet', 60, 'T', 'ekmek durum'],
  ['Bazlama', '🫓', 'grain', [260, 8, 2, 52], '1 adet', 120, 'T', 'ekmek'],
  ['Simit', '🥯', 'grain', [305, 10, 6.5, 52], '1 adet', 110, 'T'],
  ['Poğaça (peynirli)', '🥐', 'grain', [380, 8, 20, 42], '1 adet', 70, 'T', 'pogaca'],
  ['Kruvasan', '🥐', 'grain', [406, 8.2, 21, 45.8], '1 adet', 60, 'U', 'croissant'],
  ['Pirinç (haşlanmış)', '🍚', 'grain', [130, 2.7, 0.3, 28.2], '1 porsiyon', 150, 'U', 'pirinc'],
  ['Pirinç pilavı (tereyağlı)', '🍚', 'grain', [160, 2.7, 4, 28], '1 porsiyon', 150, 'T', 'pilav pirinc'],
  ['Bulgur (haşlanmış)', '🍚', 'grain', [83, 3.1, 0.2, 18.6], '1 porsiyon', 150, 'U'],
  ['Bulgur pilavı', '🍚', 'grain', [115, 3, 3.5, 18.6], '1 porsiyon', 150, 'T', 'pilav'],
  ['Makarna (haşlanmış)', '🍝', 'grain', [158, 5.8, 0.9, 30.9], '1 porsiyon', 200, 'U', 'spagetti'],
  ['Tam buğday makarna (haşlanmış)', '🍝', 'grain', [124, 5.3, 0.5, 26.5], '1 porsiyon', 200, 'U'],
  ['Erişte (haşlanmış)', '🍝', 'grain', [138, 4.5, 2.1, 25.2], '1 porsiyon', 200, 'U', 'eriste'],
  ['Kuskus (haşlanmış)', '🍚', 'grain', [112, 3.8, 0.2, 23.2], '1 porsiyon', 150, 'U'],
  ['Kinoa (haşlanmış)', '🍚', 'grain', [120, 4.4, 1.9, 21.3], '1 porsiyon', 150, 'U'],
  ['Yulaf ezmesi', '🥣', 'grain', [379, 13.2, 6.5, 67.7], '1 kase', 40, 'U', 'yulaf'],
  ['Mısır gevreği', '🥣', 'grain', [357, 7.5, 0.4, 84], '1 kase', 30, 'U', 'misir gevregi'],
  ['Granola', '🥣', 'grain', [471, 10, 20, 64], '1 kase', 50, 'U'],
  ['Haşlanmış patates', '🥔', 'grain', [86, 1.7, 0.1, 20], '1 orta', 150, 'U', 'patates'],
  ['Fırın patates', '🥔', 'grain', [93, 2.5, 0.1, 21.2], '1 orta', 150, 'U', 'patates'],
  ['Tatlı patates (fırın)', '🍠', 'grain', [90, 2, 0.2, 20.7], '1 orta', 130, 'U', 'patates'],
  ['Haşlanmış mısır', '🌽', 'grain', [96, 3.4, 1.5, 21], '1 koçan', 100, 'U', 'misir'],

  // ---------- Baklagiller ----------
  ['Mercimek (haşlanmış)', '🫘', 'legume', [116, 9, 0.4, 20.1], '1 porsiyon', 150, 'U', 'kirmizi yesil mercimek'],
  ['Nohut (haşlanmış)', '🫘', 'legume', [164, 8.9, 2.6, 27.4], '1 porsiyon', 150, 'U'],
  ['Kuru fasulye (haşlanmış)', '🫘', 'legume', [139, 9.7, 0.4, 25.1], '1 porsiyon', 150, 'U', 'beyaz fasulye'],
  ['Barbunya (haşlanmış)', '🫘', 'legume', [143, 9, 0.7, 26.2], '1 porsiyon', 150, 'U'],
  ['Humus', '🫘', 'legume', [166, 7.9, 9.6, 14.3], '2 yemek kaşığı', 30, 'U'],

  // ---------- Sebzeler ----------
  ['Domates', '🍅', 'veg', [18, 0.9, 0.2, 3.9], '1 orta', 120, 'U'],
  ['Salatalık', '🥒', 'veg', [15, 0.7, 0.1, 3.6], '1 adet', 120, 'U', 'hiyar'],
  ['Marul', '🥬', 'veg', [15, 1.4, 0.2, 2.9], '1 kase', 50, 'U', 'salata yesillik'],
  ['Havuç', '🥕', 'veg', [41, 0.9, 0.2, 9.6], '1 orta', 60, 'U', 'havuc'],
  ['Brokoli (haşlanmış)', '🥦', 'veg', [35, 2.4, 0.4, 7.2], '1 porsiyon', 100, 'U'],
  ['Karnabahar (haşlanmış)', '🥦', 'veg', [23, 1.8, 0.5, 4.1], '1 porsiyon', 100, 'U'],
  ['Ispanak', '🥬', 'veg', [23, 2.9, 0.4, 3.6], '1 kase', 30, 'U'],
  ['Kabak', '🥒', 'veg', [17, 1.2, 0.3, 3.1], '1 orta', 200, 'U'],
  ['Patlıcan', '🍆', 'veg', [25, 1, 0.2, 5.9], '1 orta', 250, 'U', 'patlican'],
  ['Yeşil biber', '🫑', 'veg', [20, 0.9, 0.2, 4.6], '1 adet', 20, 'U', 'biber sivri'],
  ['Kırmızı biber', '🫑', 'veg', [31, 1, 0.3, 6], '1 adet', 120, 'U', 'biber'],
  ['Soğan', '🧅', 'veg', [40, 1.1, 0.1, 9.3], '1 orta', 110, 'U', 'sogan'],
  ['Mantar', '🍄', 'veg', [22, 3.1, 0.3, 3.3], '1 kase', 70, 'U'],
  ['Taze fasulye', '🫛', 'veg', [31, 1.8, 0.2, 7], '1 porsiyon', 100, 'U'],
  ['Bezelye (haşlanmış)', '🫛', 'veg', [84, 5.4, 0.2, 15.6], '1 porsiyon', 100, 'U'],
  ['Lahana', '🥬', 'veg', [25, 1.3, 0.1, 5.8], '1 kase', 90, 'U'],
  ['Çoban salata (zeytinyağlı)', '🥗', 'veg', [50, 1, 3.5, 4], '1 kase', 200, 'T', 'salata'],

  // ---------- Meyveler ----------
  ['Elma', '🍎', 'fruit', [52, 0.3, 0.2, 13.8], '1 orta', 180, 'U'],
  ['Muz', '🍌', 'fruit', [89, 1.1, 0.3, 22.8], '1 orta', 120, 'U'],
  ['Portakal', '🍊', 'fruit', [47, 0.9, 0.1, 11.8], '1 orta', 130, 'U'],
  ['Mandalina', '🍊', 'fruit', [53, 0.8, 0.3, 13.3], '1 adet', 80, 'U'],
  ['Çilek', '🍓', 'fruit', [32, 0.7, 0.3, 7.7], '1 kase', 150, 'U', 'cilek'],
  ['Üzüm', '🍇', 'fruit', [69, 0.7, 0.2, 18.1], '1 kase', 150, 'U', 'uzum'],
  ['Karpuz', '🍉', 'fruit', [30, 0.6, 0.2, 7.6], '1 dilim', 300, 'U'],
  ['Kavun', '🍈', 'fruit', [34, 0.8, 0.2, 8.2], '1 dilim', 200, 'U'],
  ['Armut', '🍐', 'fruit', [57, 0.4, 0.1, 15.2], '1 orta', 180, 'U'],
  ['Şeftali', '🍑', 'fruit', [39, 0.9, 0.3, 9.5], '1 orta', 150, 'U', 'seftali'],
  ['Kayısı', '🍑', 'fruit', [48, 1.4, 0.4, 11.1], '1 adet', 35, 'U', 'kayisi'],
  ['Kiraz', '🍒', 'fruit', [63, 1.1, 0.2, 16], '1 kase', 140, 'U'],
  ['Kivi', '🥝', 'fruit', [61, 1.1, 0.5, 14.7], '1 adet', 75, 'U'],
  ['Nar', '🍎', 'fruit', [83, 1.7, 1.2, 18.7], '1 kase (taneleri)', 90, 'U'],
  ['Ananas', '🍍', 'fruit', [50, 0.5, 0.1, 13.1], '1 dilim', 85, 'U'],
  ['Avokado', '🥑', 'fruit', [160, 2, 14.7, 8.5], '1 adet', 150, 'U'],
  ['İncir', '🍈', 'fruit', [74, 0.8, 0.3, 19.2], '1 adet', 50, 'U', 'incir'],
  ['Erik', '🍑', 'fruit', [46, 0.7, 0.3, 11.4], '1 adet', 65, 'U'],
  ['Kuru kayısı', '🍑', 'fruit', [241, 3.4, 0.5, 62.6], '1 adet', 8, 'U', 'kuru meyve'],
  ['Kuru üzüm', '🍇', 'fruit', [299, 3.1, 0.5, 79.2], '1 yemek kaşığı', 15, 'U', 'kuru meyve'],
  ['Kuru incir', '🍈', 'fruit', [249, 3.3, 0.9, 63.9], '1 adet', 20, 'U', 'kuru meyve'],
  ['Hurma', '🌴', 'fruit', [277, 1.8, 0.2, 75], '1 adet', 24, 'U'],

  // ---------- Kuruyemiş ve tohumlar ----------
  ['Fındık', '🌰', 'nuts', [628, 15, 60.8, 16.7], '1 avuç', 30, 'U', 'findik'],
  ['Badem', '🌰', 'nuts', [579, 21.2, 49.9, 21.6], '1 avuç', 30, 'U'],
  ['Ceviz', '🌰', 'nuts', [654, 15.2, 65.2, 13.7], '1 avuç', 30, 'U'],
  ['Antep fıstığı', '🥜', 'nuts', [572, 21.1, 45.8, 28.3], '1 avuç', 30, 'U', 'fistik'],
  ['Yer fıstığı', '🥜', 'nuts', [585, 23.7, 49.7, 21.5], '1 avuç', 30, 'U', 'fistik'],
  ['Kaju', '🥜', 'nuts', [553, 18.2, 43.9, 30.2], '1 avuç', 30, 'U'],
  ['Ay çekirdeği (iç)', '🌻', 'nuts', [584, 20.8, 51.5, 20], '1 avuç', 30, 'U', 'cekirdek'],
  ['Kabak çekirdeği (iç)', '🎃', 'nuts', [559, 30.2, 49, 10.7], '1 avuç', 30, 'U', 'cekirdek'],
  ['Fıstık ezmesi', '🥜', 'nuts', [588, 25, 50, 20], '1 yemek kaşığı', 16, 'U', 'fistik'],
  ['Tahin', '🥜', 'nuts', [595, 17, 53.8, 21.2], '1 yemek kaşığı', 15, 'U'],

  // ---------- Yağlar ve kahvaltılıklar ----------
  ['Zeytinyağı', '🫒', 'fat', [884, 0, 100, 0], '1 yemek kaşığı', 14, 'U', 'yag'],
  ['Ayçiçek yağı', '🌻', 'fat', [884, 0, 100, 0], '1 yemek kaşığı', 14, 'U', 'yag'],
  ['Tereyağı', '🧈', 'fat', [717, 0.9, 81, 0.1], '1 yemek kaşığı', 14, 'U', 'yag'],
  ['Yeşil zeytin', '🫒', 'fat', [145, 1, 15.3, 3.8], '1 adet', 4, 'U', 'zeytin'],
  ['Siyah zeytin', '🫒', 'fat', [115, 0.8, 10.7, 6.3], '1 adet', 4, 'U', 'zeytin'],
  ['Bal', '🍯', 'fat', [304, 0.3, 0, 82.4], '1 yemek kaşığı', 21, 'U'],
  ['Reçel', '🍓', 'fat', [278, 0.4, 0.1, 68.9], '1 yemek kaşığı', 20, 'U', 'recel'],
  ['Pekmez', '🍯', 'fat', [290, 0, 0.1, 74.7], '1 yemek kaşığı', 20, 'U'],
  ['Fındık kreması', '🍫', 'fat', [539, 6.3, 30.9, 57.5], '1 yemek kaşığı', 20, 'U', 'nutella'],
  ['Toz şeker', '🍬', 'fat', [387, 0, 0, 100], '1 tatlı kaşığı', 5, 'U', 'seker'],

  // ---------- Türk yemekleri ----------
  ['Menemen', '🍳', 'dish', [100, 5, 7, 4], '1 porsiyon', 250, 'T'],
  ['Karnıyarık', '🍆', 'dish', [120, 5, 8, 7], '1 porsiyon', 250, 'T', 'karniyarik'],
  ['İmam bayıldı', '🍆', 'dish', [115, 1.5, 9, 7], '1 porsiyon', 250, 'T', 'imam bayildi'],
  ['Yaprak sarma (zeytinyağlı)', '🫔', 'dish', [150, 3, 6, 21], '1 adet', 25, 'T', 'dolma sarma'],
  ['Biber dolması (etli)', '🫑', 'dish', [120, 6, 6, 11], '1 adet', 120, 'T', 'dolma'],
  ['Kuru fasulye yemeği', '🫘', 'dish', [110, 6, 3.5, 14], '1 porsiyon', 250, 'T'],
  ['Nohut yemeği', '🫘', 'dish', [120, 6, 4, 15], '1 porsiyon', 250, 'T'],
  ['Taze fasulye (zeytinyağlı)', '🫛', 'dish', [70, 1.8, 4.5, 6.5], '1 porsiyon', 200, 'T'],
  ['Mantı (yoğurtlu)', '🥟', 'dish', [180, 8, 6, 24], '1 porsiyon', 250, 'T', 'manti'],
  ['Kısır', '🥗', 'dish', [160, 3.5, 6, 23], '1 porsiyon', 150, 'T', 'kisir'],
  ['Mercimek köftesi', '🥙', 'dish', [170, 7, 5, 25], '1 adet', 30, 'T', 'kofte'],
  ['Çiğ köfte (etsiz)', '🥙', 'dish', [180, 5, 3.5, 33], '1 porsiyon', 100, 'T', 'cig kofte'],
  ['Su böreği', '🥧', 'dish', [260, 10, 14, 23], '1 dilim', 100, 'T', 'borek'],
  ['Sigara böreği', '🥧', 'dish', [300, 8, 18, 27], '1 adet', 30, 'T', 'borek'],
  ['Gözleme (peynirli)', '🫓', 'dish', [230, 9, 9, 28], '1 adet', 200, 'T', 'gozleme'],
  ['Tavuk sote', '🍗', 'dish', [130, 16, 6, 4], '1 porsiyon', 250, 'T'],
  ['Lahmacun', '🫓', 'dish', [232, 11, 8, 29], '1 adet', 120, 'T'],
  ['Kıymalı pide', '🫓', 'dish', [249, 12, 9, 30], '1 adet', 300, 'T', 'pide'],
  ['İskender', '🥙', 'dish', [183, 10, 11, 11], '1 porsiyon', 350, 'T', 'iskender doner'],
  ['Tavuk döner dürüm', '🌯', 'dish', [208, 12, 8, 22], '1 adet', 250, 'T', 'durum doner'],

  // ---------- Çorbalar ----------
  ['Mercimek çorbası', '🍲', 'soup', [64, 3.9, 1.7, 8.9], '1 kase', 250, 'T', 'corba'],
  ['Ezogelin çorbası', '🍲', 'soup', [56, 2.5, 2, 7], '1 kase', 250, 'T', 'corba'],
  ['Tavuk suyu çorba', '🍲', 'soup', [46, 3, 1.5, 5], '1 kase', 250, 'T', 'corba'],
  ['Yayla çorbası', '🍲', 'soup', [55, 2.5, 2.5, 5.5], '1 kase', 250, 'T', 'corba'],
  ['Domates çorbası', '🍲', 'soup', [52, 1.5, 2, 7], '1 kase', 250, 'T', 'corba'],

  // ---------- Hazır yemek ----------
  ['Hamburger', '🍔', 'fast', [260, 13.3, 11, 27], '1 adet', 150, 'U', 'burger'],
  ['Pizza (karışık)', '🍕', 'fast', [298, 12.4, 13, 34], '1 dilim', 110, 'U'],
  ['Kaşarlı tost', '🥪', 'fast', [288, 13, 12, 32], '1 adet', 130, 'T', 'tost'],
  ['Patates kızartması', '🍟', 'fast', [312, 3.4, 14.7, 41.4], '1 porsiyon', 120, 'U', 'patates'],

  // ---------- Tatlı ve atıştırmalık ----------
  ['Baklava', '🍯', 'sweet', [428, 6.7, 29, 37.6], '1 dilim', 40, 'U'],
  ['Sütlaç', '🍮', 'sweet', [121, 3.5, 3, 20], '1 kase', 180, 'T', 'sutlac'],
  ['Künefe', '🧀', 'sweet', [332, 7, 16, 40], '1 porsiyon', 150, 'T', 'kunefe'],
  ['Lokum', '🍬', 'sweet', [360, 0.2, 0.5, 89], '1 adet', 15, 'E'],
  ['Tahin helvası', '🍯', 'sweet', [526, 12, 30, 52], '1 dilim', 40, 'E', 'helva'],
  ['Dondurma (sade)', '🍦', 'sweet', [207, 3.5, 11, 23.6], '1 top', 50, 'U'],
  ['Sütlü çikolata', '🍫', 'sweet', [535, 7.7, 29.7, 59.4], '1 kare', 7, 'U', 'cikolata'],
  ['Bitter çikolata (%70+)', '🍫', 'sweet', [598, 7.8, 42.6, 45.9], '1 kare', 7, 'U', 'cikolata'],
  ['Bisküvi', '🍪', 'sweet', [436, 7, 12, 75], '1 adet', 8, 'E', 'biskuvi'],
  ['Kek (sade)', '🍰', 'sweet', [380, 6, 16, 53], '1 dilim', 60, 'T'],
  ['Kurabiye', '🍪', 'sweet', [480, 6, 22, 64], '1 adet', 20, 'T'],
  ['Patates cipsi', '🥔', 'sweet', [536, 7, 34.6, 53], '1 küçük paket', 30, 'U', 'cips'],

  // ---------- İçecekler ----------
  ['Çay (şekersiz)', '🍵', 'drink', [1, 0, 0, 0.2], '1 bardak', 100, 'U', 'cay'],
  ['Türk kahvesi (şekersiz)', '☕', 'drink', [2, 0.1, 0, 0.3], '1 fincan', 65, 'U', 'kahve'],
  ['Filtre kahve', '☕', 'drink', [1, 0.1, 0, 0], '1 kupa', 240, 'U', 'kahve'],
  ['Latte (tam yağlı süt)', '☕', 'drink', [54, 2.9, 2.9, 4.4], '1 bardak', 300, 'U', 'kahve'],
  ['Portakal suyu (taze)', '🧃', 'drink', [45, 0.7, 0.2, 10.4], '1 bardak', 200, 'U', 'meyve suyu'],
  ['Meyve suyu (paket)', '🧃', 'drink', [50, 0.2, 0, 12], '1 bardak', 200, 'E'],
  ['Kola', '🥤', 'drink', [42, 0, 0, 10.6], '1 kutu', 330, 'U', 'gazli icecek'],
  ['Kola (şekersiz)', '🥤', 'drink', [0, 0, 0, 0], '1 kutu', 330, 'U', 'zero diyet'],
  ['Bira', '🍺', 'drink', [43, 0.5, 0, 3.6], '1 şişe', 500, 'U'],
  ['Whey protein tozu', '💪', 'drink', [400, 80, 5, 9], '1 ölçek', 30, 'E', 'protein'],
]

export const SOURCES = {
  U: 'USDA FoodData Central',
  E: 'Ürün etiketi (ortalama)',
  T: 'Tarif bazlı tahmin',
}

const r1 = (n) => Math.round(n * 10) / 10

// Porsiyon adı gram içermiyorsa "(… g)" eklenir; böylece gram birimine geçiş her yiyecekte çalışır
const servingLabel = (name, g) => (/\d\s*g\b/.test(name) ? name : `${name} (${g} g)`)

export { CATEGORIES }

export const FOODS = RAW.map(([name, emoji, category, [kcal, p, f, c], serving, grams, source, keywords], i) => {
  const k = grams / 100
  return {
    id: 'f' + i,
    name,
    emoji,
    category,
    source,
    keywords: keywords || '',
    serving: servingLabel(serving, grams),
    per100: { calories: kcal, protein: p, fat: f, carbs: c },
    calories: Math.round(kcal * k),
    protein: r1(p * k),
    fat: r1(f * k),
    carbs: r1(c * k),
  }
})

// "Yaygın" sekmesinde gösterilen, en sık kullanılan yiyecekler
const POPULAR_NAMES = [
  'Yumurta (haşlanmış)', 'Beyaz peynir', 'Tam buğday ekmeği', 'Yulaf ezmesi', 'Yoğurt (tam yağlı)',
  'Tavuk göğsü (ızgara)', 'Pirinç pilavı (tereyağlı)', 'Bulgur pilavı', 'Mercimek çorbası', 'Muz',
  'Elma', 'Domates', 'Salatalık', 'Süt (tam yağlı)', 'Ton balığı (suda, süzülmüş)', 'Simit',
  'Makarna (haşlanmış)', 'Ayran',
]
export const POPULAR = POPULAR_NAMES.map((n) => FOODS.find((f) => f.name === n)).filter(Boolean)
