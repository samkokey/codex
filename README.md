# Alüminyum Menfez B2B Sipariş ve Admin Sistemi

Node.js ile geliştirilmiş, satıcıların menfezleri kart görünümünde görsellerle seçip **sepete ekleyerek** sipariş verdiği; adminin ise ürünleri ve siparişleri yönettiği hızlı sistem.

## Özellikler
- TC no + şifre ile giriş
- Rol bazlı panel: **Satıcı** ve **Admin**
- Menfez ürünleri kart tasarım + görsel
- Siparişi sepetten oluşturma
- Satıcı özelleştirme alanları: **renk, menfez türü, en, boy, adet**
- Admin paneli:
  - Tüm siparişler
  - Ürün ekle / düzenle / sil
  - Hangi üyenin ne kadar sipariş verdiği (adet/satır/sipariş sayısı)

## Giriş Bilgileri
- Admin: `99999999990 / Admin123`
- Satıcı 1: `11111111110 / SaticiA123`
- Satıcı 2: `22222222220 / SaticiB123`

## Çalıştırma
```bash
npm install
npm start
```

## Dosya Yapısı
- `src/server.js`: API ve sunucu
- `public/*`: frontend ekranları
- `public/images/*`: menfez görselleri
- `data/sellers.json`: kullanıcılar (admin/satıcı)
- `data/products.json`: ürünler
- `data/orders.json`: sipariş kayıtları

> Not: Üretim ortamında şifreleme, JWT, rate-limit, veritabanı ve audit log eklenmelidir.
