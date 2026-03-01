# Alüminyum Menfez B2B Sipariş Sistemi (Node.js)

Satıcıların TC no + şifre ile giriş yaparak toplu sipariş girebildiği modern ve hızlı bir web uygulaması.

## Özellikler
- Satıcı bazlı giriş (her satıcı farklı bilgilerle)
- Ürün + ölçü listesi üzerinden satır bazlı toplu sipariş oluşturma
- Siparişlerin sistemde kayıt altına alınması (`data/orders.json`)
- Satıcıya özel sipariş geçmişi görüntüleme
- Hafif, bağımlılıksız Node.js HTTP sunucusu

## Kurulum
```bash
npm install
npm start
```

Ardından: `http://localhost:3000`

## Örnek kullanıcılar
- `11111111110 / SaticiA123`
- `22222222220 / SaticiB123`

## Veri dosyaları
- Satıcılar: `data/sellers.json`
- Ürünler: `data/products.json`
- Siparişler: `data/orders.json`

> Canlı kullanım öncesi şifreleme, veritabanı, rol/yetki, hız limiti ve loglama eklenmelidir.
