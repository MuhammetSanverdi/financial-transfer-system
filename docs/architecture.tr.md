# Mimari ve Tasarım Kararları

Sistemin nasıl kurulduğuna ve neden böyle kurulduğuna kısa bir bakış. Endpoint'ler [api.md](api.md) içinde, yük testi
[tests/Load/README.md](../tests/Load/README.md) içinde anlatılıyor. İngilizce sürüm: [architecture.md](architecture.md).

## Mimari

```mermaid
flowchart LR
    WebAPI["WebAPI<br/>controller'lar, hata modeli, rate limit"] --> Application
    WebAPI --> Persistence
    WebAPI --> Infrastructure
    Persistence["Persistence<br/>EF Core, repository'ler, migration'lar, seed"] --> Application
    Infrastructure["Infrastructure<br/>JWT, Identity, aktif kullanıcı, takvim"] --> Application
    Application["Application<br/>CQRS handler'ları, validator'lar, decorator'lar"] --> Domain["Domain<br/>entity'ler, kurallar"]
```

- **Clean Architecture**, beş proje. İç katmanlar dış katmanlara hiç referans vermez.
- **MediatR'sız CQRS:** kendi `ICommand`/`IQuery` handler'larımız var ve controller'lara doğrudan enjekte ediliyor.
  Loglama, doğrulama ve transaction yönetimi bu handler'ların etrafında decorator olarak çalışıyor. MediatR'ı iki
  sebeple seçmedik: ticari lisansa geçti ve getirdiği ek katmana ihtiyacımız yok.
- **Result pattern:** beklenen hatalar exception olarak fırlatılmıyor, değer olarak dönüyor (`IDataResult<T>` +
  `ErrorType`) ve HTTP durum kodlarına çevriliyor. Exception yalnızca gerçek hatalar (bug) için.
- **Zengin domain:** bakiye, hesap durumu ve para birimi kurallarını `Account.Debit/Credit` metotları kendisi uyguluyor.

## Teknik tercihler

| Alan | Tercih | Neden |
|---|---|---|
| Teknoloji | .NET 10, ASP.NET Core, EF Core, PostgreSQL | Güçlü transaction desteği, satır kilitleri, constraint'ler ve trigger'lar aynı veritabanında |
| Para hareketi | Tek DB transaction'ı, `SELECT … ORDER BY id FOR NO KEY UPDATE`, kontroller kilitten sonra | Eşzamanlı isteklerde eksi bakiye ya da kayıp güncelleme olmuyor. Sabit kilit sırası deadlock'u önlüyor. `NO KEY UPDATE`, FK insert'lerini bloklamıyor |
| Geçmiş | Değiştirilemez ledger (her kayıtta `balance_after` var), trigger'lar UPDATE ve DELETE'i reddediyor | Her bakiyenin nereden geldiği açıklanabiliyor ve geçmiş sonradan değiştirilemiyor |
| Başarısız işlemler | İş kuralı retleri (yetersiz bakiye, pasif hesap, para birimi uyuşmazlığı) `Failed` olarak kaydediliyor. Hatalı girdi yalnızca 400 dönüyor | Denetim izi, müşteri desteği ve raporlar için. Bozuk istekler tabloyu doldurmuyor |
| Tekrar denemeler | Zorunlu `Idempotency-Key`, unique index ve istek hash'i | Tekrarlanan istek ilk sonucu geri döndürüyor. Aynı anahtarla farklı bir istek gövdesi gelirse 409 dönüyor |
| Toplu transfer | Ya hepsi ya hiçbiri, tek transaction içinde. Tüm hesaplar tek ve sıralı bir sorguyla kilitleniyor. Başarısız toplu transfer sebebiyle birlikte saklanıyor, raporlarda başarısız sayılıyor ve admin listesinde görünüyor | Yarım kalan toplu transfer olmuyor, toplu transferler birbiriyle deadlock'a girmiyor. Reddedilen toplu transferler de denetlenebiliyor |
| Okuma | İşlem geçmişinde keyset sayfalama, akışlı (streamed) CSV, raporlar için günlük özet satırları | Sayfalar stabil ve hızlı. Raporlar ledger'ı baştan sona taramıyor |
| Kimlik doğrulama | Identity. 15 dakikalık JWT yalnızca bellekte tutuluyor. Refresh token her kullanımda yenileniyor ve HttpOnly, SameSite=Strict bir cookie'de duruyor | XSS refresh token'ı okuyamıyor. Daha önce kullanılmış bir refresh token tekrar gelirse oturum iptal ediliyor |
| Kötüye kullanım sınırları | Rate limit: auth için IP başına, hesap sorgulama ve para işlemleri için kullanıcı başına | Kaba kuvvet (brute force) denemelerine, hesap numarası taramaya ve istek seline karşı |
| Web | React 19 SPA ve TanStack Query. nginx ile API'yle aynı origin'den sunuluyor | CORS gerekmiyor, cookie birinci taraf (first-party) kalıyor |
| Kurulum | Docker Compose (PostgreSQL, API, nginx + web). Migration'lar ve demo verisi açılışta çalışıyor | Tek komutla ayağa kalkıyor |
| Testler | xUnit birim testleri, gerçek PostgreSQL üzerinde entegrasyon testleri (Testcontainers), Playwright e2e, k6 yük testi | Eşzamanlılık ve SQL davranışı gerçek veritabanında test ediliyor |

## Eşzamanlılık

Üç yaklaşımı karşılaştırdık:
- **Tek transaction içinde pesimist satır kilitleri:** seçtiğimiz yaklaşım.
- **Optimistic concurrency ve yeniden deneme:** aynı hesaba yoğun istek geldiğinde istekler üst üste çakışıp sürekli
  yeniden deneniyor.
- **Kuyrukla asenkron işleme:** daha fazla parça gerektiriyor ve tutarlılık hemen değil, bir süre sonra sağlanıyor.

Seçilen yaklaşımda:
1. Bir para hareketinin dokunduğu bütün hesaplar id sırasıyla kilitleniyor. Bu sayede A→B ve B→A aynı anda gelirse
   deadlock'a girmiyor, sıraya giriyor.
2. Bakiye, hesap durumu ve para birimi kilitli satırlar üzerinde kontrol ediliyor. Kontrol ile yazma arasında bu
   değerler değişemiyor.
3. Idempotency bir unique index ile sağlanıyor. Paralel isteklerde de, birden fazla API instance'ında da geçerli.
4. Son güvence veritabanının kendisi: `balance >= 0` ve `amount > 0` constraint'leri, geçmiş tablolarında da
   değiştirilemezlik trigger'ları var.

Para hareketi olmayan müşteri ve hesap düzenlemeleri kilit yerine `xmin` satır versiyonunu kullanıyor. Aynı anda başka
bir değişiklik olduysa 409 dönüyor.

## Bedeller ve ölçeklendirme yolu

Aynı hesaba gelen istekler sırayla işleniyor. Yük testi bu en kötü durumu ölçüyor. Sonraki adımlar:

1. Load balancer arkasında birden fazla API instance'ı. Bunun için rate limit sayaçlarının ve Data Protection
   anahtarlarının ortak bir depoda tutulması gerekiyor.
2. İşlem geçmişi, dışa aktarma ve raporlar için read replica'lar.
3. Transactional outbox ile asenkron işleme. Böylece yoğun hesaplara gelen istekler bağlantı tutmak yerine bir message
   broker'da sıraya giriyor.
4. İşlem ve ledger tablolarının aylık olarak bölümlenmesi (partitioning).
