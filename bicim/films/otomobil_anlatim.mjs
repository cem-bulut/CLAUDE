/* Otomobil belgeseli anlatım metni. Her satır ayrı seslendirilir (films/ses/anlatim/<id>.mp3).
 * 'yol<i>': o bölümün yol planı üzerinde (≤ 7 sn), 'mek<i>': mekanizma animasyonu üzerinde (süreyi belirler).
 * Yıllar ve sayılar seslendirmede doğru okunsun diye yazıyla yazılır. */
export const ANLATIM = [
  { id: 'giris', text: 'Otomobilin iki yüz altmış yıllık yolculuğu. Her durakta, onu neyin yürüttüğüne de bakacağız.' },

  { id: 'yol0', text: 'Bin yedi yüz altmış dokuz. Cugnot\'nun buharlı arabası, kendi gücüyle giden ilk kara taşıtı.' },
  { id: 'mek0', text: 'Öndeki bakır kazanda su kaynar. Buhar sırayla iki silindire dolar ve pistonları aşağı iter. Pistonlar, bir mandal düzeneğiyle tek ön tekerleği çevirir: her vuruşta çeyrek tur. Basınç düşünce araç durur; buharın yeniden toplanması gerekir.' },

  { id: 'yol1', text: 'Bin sekiz yüz seksen altı. Karl Benz, benzinle çalışan ilk pratik otomobilin patentini alıyor.' },
  { id: 'mek1', text: 'Benz\'in motoru dört zamanlıdır. Piston aşağı inerken yakıt ile havayı emer, yukarı çıkarken sıkıştırır. Bir kıvılcım karışımı ateşler ve pistonu iter; son zamanda egzoz dışarı atılır. Yatay duran büyük volan dönüşü düzgünleştirir, kayış ve zincirler gücü arka tekerleklere taşır.' },

  { id: 'yol2', text: 'Bin dokuz yüz sekiz. Model T ile otomobil, artık herkesin alabileceği bir araç.' },
  { id: 'mek2', text: 'Dört silindirli motorda pistonlar sırayla ateşlenir: bir, iki, dört, üç. Krank mili, inip kalkan pistonları dönüşe çevirir. Vites kutusu planet dişlidir: ortadaki güneş dişlisinin çevresinde uydu dişliler döner. Pedalla bir kampana frenlenince araç ileri ya da geri gider.' },

  { id: 'yol3', text: 'Bin dokuz yüz otuz dört. Gövdeler artık rüzgâr tünelinde biçimleniyor.' },
  { id: 'mek3', text: 'Akım çizgili gövde havayı yarmak için tasarlandı. Hava, yuvarlak burun boyunca ayrılmadan akar; sivrilen arka uçta girdaplar azalır. Direnç düşünce aynı motorla daha hızlı gidilir. Fren pedalına basınca hidrolik sıvı, aynı basıncı borular boyunca dört tekerleğe birden taşır.' },

  { id: 'yol4', text: 'Bin dokuz yüz elli yedi. Krom, kuyruk kanatları ve güçlü motorlar.' },
  { id: 'mek4', text: 'Bu dönemin kalbi V sekiz motordu. Sekiz silindir, V biçiminde iki sıra hâlinde tek krank miline bağlanır. Her çeyrek turda bir ateşleme olur; güç kesintisiz akar ve o tanıdık, derin homurtu buradan gelir. Karbüratör havaya yakıt katar, manifold karışımı silindirlere dağıtır.' },

  { id: 'yol5', text: 'Bin dokuz yüz yetmiş dört. Petrol krizi, küçük ve verimli arabaları öne çıkarıyor.' },
  { id: 'mek5', text: 'Motor öne, enine yerleştirildi ve ön tekerlekleri çekti. Vites kutusu ve diferansiyel motorun hemen yanındadır; aks milleri gücü doğrudan ön tekerleklere verir. Diferansiyel, virajda dış tekerleğin daha hızlı dönmesine izin verir. Kardan mili olmadığı için kabin geniş, araç hafif kaldı.' },

  { id: 'yol6', text: 'Bin dokuz yüz doksan. Elektronik, güvenliği ve verimi birlikte artırıyor.' },
  { id: 'mek6', text: 'ABS, frenlemede her tekerleğin dönüşünü izler. Tekerlek kilitlenmek üzereyken valf basıncı bırakır, sonra yeniden verir; bunu saniyede on beş kez tekrarlar. Böylece lastik kaymaz ve direksiyon dönmeye devam eder. Yakıt enjeksiyonu da her silindire tam gereken yakıtı püskürtür.' },

  { id: 'yol7', text: 'Bin dokuz yüz doksan yedi. Seri üretilen ilk hibrit otomobil yola çıkıyor.' },
  { id: 'mek7', text: 'Benzin motoru, elektrik motoru ve jeneratör, bir planet dişliyle birbirine bağlıdır. Kalkışta ve düşük hızda araç yalnız elektrikle gider. Hız artınca benzin motoru devreye girer. Frenlemede elektrik motoru jeneratöre dönüşür; aracın hareket enerjisi yeniden aküye dolar.' },

  { id: 'yol8', text: 'İki bin on iki. Elektrikli otomobil, egzozsuz ve sessiz.' },
  { id: 'mek8', text: 'Tabandaki büyük batarya, binlerce lityum iyon hücreden oluşur. Evirici, doğru akımı üç fazlı alternatif akıma çevirir. Statordaki bobinler sırayla enerjilenir; dönen manyetik alan, rotoru peşinden sürükler. Tek kademeli bir dişli, gücü doğrudan tekerleklere verir.' },

  { id: 'yol9', text: 'Ve yarın. Direksiyonu olmayan, kendi kendine giden otomobil.' },
  { id: 'mek9', text: 'Otonom araç çevresini sürekli tarar. Tavandaki lidar, lazer noktalarıyla üç boyutlu bir harita çıkarır. Radar, öndeki araçların uzaklığını ve hızını ölçer; kameralar şeritleri ve işaretleri okur. Yapay zekâ bu verileri birleştirir ve her an bir sonraki hareketi seçer.' },

  { id: 'cikis', text: 'Saatte dört kilometreden sürücüsüz yolculuğa. Ve yolculuk sürüyor.' },
];
