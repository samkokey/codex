# Alüminyum Menfez Satıcı Sipariş Portalı

Modern ve hızlı bir satıcı portalı:
- Satıcılar TC No + şifre ile giriş yapar.
- Her satıcı sadece kendi siparişlerini görür.
- Alüminyum menfez ürünleri/ölçüleri görselleriyle listelenir.
- Satıcı toplu şekilde sipariş satırları ekleyerek sipariş oluşturur.

## Çalıştırma

```bash
python3 server.py
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde açılır.

## Demo giriş

- TC No: `11111111110`
- Şifre: `Satici#2026`

> Satıcı bilgilerini `data/database.sqlite` içindeki `sellers` tablosundan güncelleyebilirsiniz.
