# **Detaljna Sistemska i Hardverska Analiza M5Stack IoT Ekosustava: Arhitektura, Senzorika i Periferija**

## **Uvod u Modularni Ekosustav Interneta Stvari**

Suvremena paradigma razvoja u domeni Interneta stvari (IoT) zahtijeva implementaciju visokomodularnih, energetski učinkovitih i hardverski pouzdanih rješenja. Sposobnost brze prilagodbe sustava različitim industrijskim, agrikulturnim i pametnim kućnim aplikacijama ovisi o standardizaciji komunikacijskih protokola i fleksibilnosti arhitekture. Ovaj izvještaj provodi iscrpnu analizu specifično definiranog skupa hardverske opreme iz M5Stack portfelja, koji predstavlja vrhunac integriranog inženjeringa temeljenog na mikrokontrolerima arhitekture ESP32.

Naručeni set komponenti tvori kohezivnu cjelinu koja uključuje procesorsku logiku (CoreS3 SE), mehanizme za ekstenziju napajanja i sučelja (M5GO Battery Bottom3, 1 to 3 HUB, Grove kabeli bez kopče), napredne atmosferske senzore (ENV III, ENV Pro), module za mikroklimatsku i svjetlosnu detekciju (Earth Moisture, Dlight Unit), autonomne vizualne sustave (Timer Camera Fisheye) te aktuatore i indikatore (Mini 3A Relay, RGB LED jedinice). Cilj ove analize je dekonstruirati mehaničke, električne i softverske specifikacije svakog pojedinog uređaja, uz donošenje dubinskih zaključaka o njihovoj međusobnoj ovisnosti i drugorazrednim tehničkim implikacijama unutar kompleksnih topologija mreža.

## **Arhitektura Središnjeg Kontrolera: CoreS3 SE (Lightweight Edition)**

Kao središnji mozak cjelokupnog ekosustava, odabran je mikrokontroler **CoreS3 SE (Standard/Lightweight Edition)**. Model SE predstavlja strateški inženjerski potez tvrtke M5Stack u trećoj generaciji njihovih kontrolera. Za razliku od pune verzije CoreS3 koja dolazi prepuna internih senzora, SE verzija je namjerno oslobođena ugrađene kamere (GC0308), senzora blizine (LTR-553ALS-WA), 6-osnog inercijalnog mjernog sustava ili IMU-a (BMI270), 3-osnog magnetometra (BMM150) te ne uključuje ugrađeno baterijsko dno ni DinBase ekspanziju.1

Ova naizgled restriktivna odluka zapravo pruža ključnu prednost u optimizaciji cijene, smanjenju redundantnosti i poboljšanju termalne disipacije. Projektantima se omogućuje da sami odaberu visoko-specijalizirane periferne uređaje umjesto da se oslanjaju na osnovne interne senzore, što je evidentno u ovoj implementaciji gdje se koristi napredna eksterna OV3660 kamera umjesto inferiorne ugrađene GC0308.

### **Računalna Moć i Memorijska Alokacija**

U srcu uređaja CoreS3 SE kuca moćni **ESP32-S3 System-on-Chip (SoC)** koji dizajnira Espressif Systems. Procesor koristi dvojezgrenu Xtensa LX7 arhitekturu koja operira na taktu od 240 MHz.1 Integrirana 2.4 GHz Wi-Fi tehnologija omogućuje bežičnu komunikaciju s poslužiteljima u oblaku ili lokalnim MQTT poslužiteljima (poput Home Assistant platforme).

Posebnu pažnju zaslužuje memorijska mapa uređaja. CoreS3 SE opremljen je sa 16 MB Flash memorije i 8 MB Quad PSRAM-a (Pseudo-Static RAM).1 Flash memorija pruža dovoljno prostora za smještaj kompleksnih operativnih sustava poput FreeRTOS-a, MicroPython interpretera (korištenog u UiFlow2 okruženju) te velikih vizualnih grafičkih sučelja (poput LVGL biblioteka). Prisutnost 8 MB PSRAM-a kritična je za IoT zadatke koji zahtijevaju obradu velikih polja podataka u stvarnom vremenu, kao što su međuspremnici (buffers) za audio dekodiranje, obrada SSL/TLS certifikata za sigurnu HTTPS komunikaciju te parsiranje složenih JSON paketa iz eksternih senzora.

| Specifikacija Sustava | Tehnički Parametri |
| :---- | :---- |
| **Glavni Mikrokontroler** | ESP32-S3 @ dvojezgreni Xtensa LX7 procesor, 240 MHz 1 |
| **Memorijski Kapacitet** | 16 MB Flash, 8 MB PSRAM 1 |
| **Bežična Povezivost** | Wi-Fi 2.4 GHz (802.11 b/g/n) 1 |
| **Ekran i Sučelje** | 2.0" IPS LCD, 320 x 240 piksela (ILI9342C kontroler, SPI sučelje) 1 |
| **Kontroler Dodira** | FT6336U kapacitivni dodir (područje dodira 320 x 280\) 1 |
| **Pohrana Podataka** | Integrirani utor za microSD karticu 1 |

### **Upravljanje Napajanjem i Audio Podsustav**

Cjelokupnim energetskim profilom uređaja upravlja specijalizirani čip **AXP2101 PMIC** (Power Management IC). Ovaj čip nadzire četiri neovisna strujna kruga, što osigurava stabilan napon jezgre procesora čak i prilikom naglih strujnih udara uzrokovanih aktivacijom vanjskih aktuatora ili naglom uspostavom Wi-Fi signala.1 Potrošnja energije izrazito je optimizirana. Prilikom napajanja putem baterije, u *Standby* načinu rada sustav zahtijeva samo 104.64 µA pri naponu od 4.2V. U radnom načinu (*Working Mode*), potrošnja iznosi oko 109.67 mA iz baterije, odnosno 166.27 mA pri 5V iz USB izvora.1

Audio komponente uređaja također nadilaze standardne mikrokontrolerske mogućnosti. Zvuk se procesira putem AW88298 pojačala snage 1W, temeljenog na 16-bitnom I2S protokolu, dok za ulaz zvuka brine ES7210 audio kodek s dvostrukim mikrofonom (dual-microphone input).1 Ovo pruža izvanredne preduvjete za implementaciju algoritama za prepoznavanje glasa na rubu mreže (Edge AI Voice Recognition).

Precizno mjerenje vremena, koje je apsolutno krucijalno u IoT mrežama za vremensko označavanje (timestamping) podataka senzora, osigurava **BM8563 Real-Time Clock (RTC)** čip. Ovaj RTC ne služi samo kao sat, već posjeduje funkciju programabilnog alarma koji može "probuditi" AXP2101 čip i cijeli ESP32-S3 procesor iz dubokog sna, štedeći na taj način masivne količine energije kada stalno očitavanje nije potrebno.1

Fizičke dimenzije samog CoreS3 modula iznose 54.0 x 54.0 x 15.5 mm, dok njegova neto težina (bez dodanog dna) iznosi 37.8 g.1 Kućište je dodatno osigurano zaštitnim staklenim panelom visoke čvrstoće koji štiti 2.0-inčni IPS ekran, čineći ga pogodnim za industrijske uvjete.1

## **Modul za Energiju i Multiplexiranje Sučelja: M5GO Battery Bottom3**

S obzirom na to da CoreS3 SE ne sadrži integriranu bateriju (za razliku od modela CoreS3 Lite koji posjeduje internu bateriju od 200 mAh 3), **M5GO Battery Bottom3 (SKU: A014-D)** je neizostavna baza. Ovaj dodatak je specifično dizajniran samo za CoreS3 seriju, što potvrđuju njegove hardverske tolerancije i pinout konfiguracija.7

### **Energetski Kapacitet i Pogo Pin Arhitektura**

Bottom3 modul transformira CoreS3 SE u potpuno autonoman uređaj osiguravajući mu litij-ionsku bateriju impresivnog kapaciteta od 500 mAh pri nominalnom naponu od 3.7V.7 Unutar baze integriran je napredni TP4057 čip namijenjen nadzoru i sigurnom punjenju litijske ćelije.8 Jedna od najzanimljivijih karakteristika ovog dizajna jest prisutnost magnetskog Pogo-Pin sučelja na donjem dijelu kućišta.8

Osim što omogućuju sigurno nalijeganje baze na kompatibilne punjače uz pomoć ugrađenih snažnih magneta, ovi Pogo pinovi izravno komuniciraju s glavnom I2C sabirnicom mikrokontrolera (POGO\_PIN\_SDA na G17 i POGO\_PIN\_SCL na G18 preko M5-Bus pinova 17 i 18).8 Ovaj pristup omogućuje radikalno smanjenje broja kablova u instalaciji, jer se vanjske I2C periferije mogu dodavati pukim magnetskim prianjanjem na bazu. Stražnja strana baze kompatibilna je sa standardnim LEGO rupama, osiguravajući robusnu mehaničku integraciju u prototipske okoline bez potrebe za specijaliziranim 3D ispisom nosača.8

### **Osvjetljenje i Ekspanzija Portova (PORT B / PORT C)**

Estetska i signalna vrijednost uređaja proširena je integracijom dviju traka koje sa svake strane baze sadrže po 5 RGB LED dioda, čineći ukupno 10 programabilnih svjetlosnih čvorova.8 Dok su starije verzije ove baze (Bottom i Bottom2) koristile SK6812 diode, Bottom3 koristi standardne **WS2812** adresabilne diode.8 Matirani i polu-prozirni pokrov koji prekriva diode stvara difuzni svjetlosni efekt, smanjujući bliještanje i osiguravajući profesionalni vizualni identitet sustava. Ove diode se mogu programirati za prikazivanje dinamičkih statusa, na primjer vizualizaciju pritiska (crveno/plavo) ili statusa napunjenosti baterije.

Također, unutar baze integriran je i infracrveni predajnik (IR TX), omogućujući kontroleru slanje komandi koje standardno prepoznaju televizori, klima uređaji i drugi konvencionalni elektronički aparati.8 Važno je naglasiti da, iako su stariji modeli (poput Bottom2) posjedovali SPM1423 mikrofon ili MPU6886 inercijski senzor (IMU), Bottom3 ih je izostavio.8 Izostanak mikrofona logičan je budući da sam CoreS3 SE već posjeduje ugrađen dvostruki mikrofon, pa bi dodatni mikrofon u bazi predstavljao tehnički višak.

Kritična hardverska uloga Bottom3 baze leži u ekstenziji GPIO priključaka. Preko glavnog 30-pinskog M5-Bus konektora, baza donosi dva dodatna HY2.0-4P Grove utora s bočne strane:

* **PORT B:** GND (Crna), 5V (Crvena), G9 (Žuta, TX), G8 (Bijela, RX) 8  
* **PORT C:** GND (Crna), 5V (Crvena), G17 (Žuta), G18 (Bijela) 8

Ova sučelja osiguravaju spajanje UART ili naprednih I2C/ADC senzora koji prelaze brojčani kapacitet inherentnog PORT A (crvenog utora) na samom CoreS3 SE modulu.8 Kombinacija težine CoreS3 SE i Bottom3 daje cjelinu robusnog dizajna pogodnog za postavljanje na dinamične objekte.

| Značajka Bottom3 baze | Specifikacija |
| :---- | :---- |
| **Kapacitet interne baterije** | 3.7V, 500 mAh (kontrolirano TP4057 čipom) 8 |
| **LED Niz** | 10 x WS2812 programabilnih dioda (po 5 sa svake strane) 8 |
| **Izlazi** | PORT B (UART/ADC), PORT C (UART/DAC), Pogo I2C pinovi, IR predajnik 8 |
| **Fizičke Dimenzije** | 54.0 x 54.0 x 15.0 mm; Neto masa: 30.0 g 8 |
| **Kompatibilnost** | Ekskluzivno CoreS3 serija (CoreS3, CoreS3 SE) 8 |

## **Topologija Povezivosti: Ožičenje, Hubovi i Distribucija Signala**

Fizička složenost IoT rješenja ne ovisi samo o procesorima, već o pouzdanosti transporta elektroničkih signala od mikrokontrolera do udaljenih mjernih sondi. Predstavljena narudžba rješava problem kabliranja upotrebom naprednih kablova i pasivnih distribucijskih uređaja.

### **Inženjering Grove Kablova: Prednost 'Unbuckled' Dizajna**

Narudžba uključuje ukupno tri "Unbuckled Grove" (HY2.0-4P / DLL) kabela: jedan u duljini od 100 cm te dva u duljini od 50 cm \[User Query\]. Odluka o korištenju *unbuckled* (bez sigurnosne kopče) naspram *buckled* (sa sigurnosnom kopčom) dizajna otkriva duboko promišljanje o metodologiji iterativnog razvoja hardvera.11

Standardni *buckled* Grove kabeli posjeduju plastičnu ručicu koja fizički zaključava konektor unutar baze. Iako ovo sprječava slučajno ispadanje kabela pri jakim vibracijama u industrijskim okruženjima, u fazi prototipiranja stvara značajan mehanički problem. Stalno vađenje i umetanje kabela zahtijeva pritiskanje krute plastične kopče, što s vremenom stvara stres na lemove površinski montiranih (SMD) priključaka na ploči, potencijalno dovodeći do oštećenja skupocjenih modula.11

Kabeli bez kopče (*unbuckled*) eliminiraju ovu prijetnju oslanjajući se isključivo na kalibrirano trenje plastičnih žljebova. Oni omogućuju brzo prespajanje senzora bez primjene pretjerane mehaničke sile.11 HY2.0-4P standard sastoji se od četiri linije: VCC i GND (napajanje) te dvije asimetrične linije za prijenos podataka koje se mapiraju paralelno (pin 1 na pin 1, bez ukrštanja \- tzv. 'standardni' pinout).12

Duljine od 50 cm i 100 cm omogućuju prostornu fleksibilnost, odmičući senzore iz zone termalnog utjecaja samog kontrolera, što je od esencijalne važnosti prilikom mjerenja kvalitete zraka ili temperature gdje toplina koju generira ESP32-S3 može narušiti analognu preciznost.11 Ipak, kabel od 100 cm postavlja određene električne limite. S povećanjem dužine kabela, raste kapacitet linije. U kontekstu I2C protokola koji radi na pull-up otpornicima, povišen kapacitet može zaobliti pravokutne valne oblike signala (SDA i SCL). Stoga, inženjeri pri dizajnu ovakvih sustava često ograničavaju frekvenciju sabirnice na 100 kHz (Standard Mode) umjesto 400 kHz (Fast Mode) kako bi izbjegli gubitak integriteta signala preko dugih žica.

### **1 to 3 HUB Expansion Unit**

Kako bi se nadišao limit ograničenog broja Grove (HY2.0-4P) priključaka na CoreS3 SE i njegovoj baterijskoj bazi, koristi se **1 to 3 HUB Expansion Unit** \[User Query\]. Važno je razumjeti radikalnu razliku između ovog huba i aktivnih komponenti poput serije PbHUB.

Ovaj osnovni Hub ne sadrži integrirane mikrokontrolere ni logička vrata (poput STM32 u PbHUB-u 15). Uređaj funkcionira kao čisti hardverski paralelni razdjelnik (splitter) koji izravno spaja tri izlazna porta na jedan ulazni port unutar vrlo malog kućišta dimenzija 32.0 x 24.0 x 10.8 mm s masom od samo 4.7 g.16 To znači da sve SDA i SCL linije s tri periferna uređaja dijele istu električnu putanju. Posljedično, sustav dopušta priključivanje isključivo onih I2C uređaja koji posjeduju različite, jedinstvene hardverske adrese.16 U protivnom bi došlo do sabirničke kolizije u kojoj bi dva ili više uređaja istovremeno pokušali spustiti liniju na uzemljenje (LOW state). Zahvaljujući inteligentnom izboru senzora u ovoj narudžbi (koji ne dijele adrese), ovakva paralelna ekspanzija omogućuje izvanrednu uštedu prostora i programskog ciklusa.

## **Termodinamika i Spektrometrija Zraka: ENV III vs. ENV Pro Unit**

Jedan od najsloženijih segmenata ovog skupa opreme je dvostruka arhitektura senzora za mikroklimu. Istodobna nabava **ENV III** i **ENV Pro** uređaja sugerira napredni sustav za križnu kalibraciju (cross-calibration) okolišnih parametara i procjenu složenih toksina.

### **ENV III Unit: Baza za Temperaturu, Vlagu i Tlak (SHT30 \+ QMP6988)**

Model **ENV III** dizajniran je za prikupljanje rigorozno preciznih temeljnih atmosferskih parametara uz visoku energetsku učinkovitost. Hardverski se oslanja na dva zasebna komercijalno dokazana čipa ukomponirana u isto polikarbonatno kućište dimenzija 32.0 x 24.0 x 8.0 mm.17

Mjerenje temperature i relativne vlažnosti dodijeljeno je švicarskom čipu **SHT30** (adresa 0x44).17 Senzor SHT30 baziran je na CMOSens tehnologiji, pri čemu koristi kapacitivni polimerni element za detekciju vlage te element s razmakom energijskih vrpci (band-gap) za izračun temperature. Takva struktura mu daje otpornost na vanjske termalne i kemijske smetnje, uz odstupanje od svega ±0.2 ℃ za temperaturu i ±2% za vlažnost.17

Mjerenje pritiska povjereno je uređaju **QMP6988** (često lociranom na adresi 0x56 ili 0x70, ovisno o reviziji sklopovlja).17 Ovaj MEMS senzor atmosferskog tlaka dizajniran je s izvanrednom rezolucijom od 0.06 Pa (uz apsolutnu pogrešku od ±3.9 Pa unutar raspona od 300 do 1100 hPa).17 Ovako niska razina šuma omogućuje CoreS3 SE uređaju korištenje ENV III senzora ne samo za meteorološke podatke već i kao visokopreciznog visinomjera u aplikacijama s dronovima ili uređajima za praćenje uspona.

| ENV III Parametri | Točnost i Tolerancija | Radni Raspon |
| :---- | :---- | :---- |
| **Temperatura (SHT30)** | ±0.2 °C | \-40 do \+120 °C 17 |
| **Vlažnost Zraka (SHT30)** | ±2 %RH | 10 do 90 %RH 17 |
| **Atmosferski Tlak (QMP6988)** | ±3.9 Pa (Rezolucija: 0.06 Pa) | 300 do 1100 hPa 17 |
| **Komunikacija i Dimenzije** | I2C (SHT30: 0x44, QMP6988: 0x70) | 32.0 x 24.0 x 8.0 mm; 4.0 do 6.2 g 17 |

### **ENV Pro Unit: Napredna Kemijska Analiza Plinova (BME688)**

Ono gdje arhitektura doživljava vrhunac je **ENV Pro Unit** koji je u potpunosti posvećen integraciji senzora **BME688** proizvedenog od strane tvrtke Bosch Sensortec.21 Dok ENV III analizira fizikalne kvalitete zraka, ENV Pro uvodi mogućnost analize njegovog kemijskog sastava.

Ovaj senzor je klasificiran kao prvi 4-u-1 mikroklimatski senzor koji uključuje mjerenje HOS-eva (Hlapivih Organskih Spojeva \- VOC), plinova sa sumporom, ekvivalenata ugljikovog dioksida (CO₂ eq) te zbirnog indeksa kvalitete unutarnjeg zraka (IAQ).21 Fizički mehanizam detekcije HOS-eva počiva na tehnologiji metalnih oksida (MOX). Minijaturni grijaći element podiže temperaturu na mikroskopskoj rešetki senzora, što stimulira apsorpciju molekula plina iz okoline. Ta apsorpcija naglo i drastično mijenja unutarnji električni otpor senzora. Mjerenjem tih promjena otpora dobivaju se sirovi "gas resistance" podaci. BME688 koristi I2C sučelje na fiksnoj adresi 0x77.21

Značajna prednost ovog modula leži u iznimnoj osjetljivosti tlaka. Kvadratni srednji korijen šuma kod mjerenja atmosferskog tlaka iznosi 0.12 Pa, što omogućuje mikrokontroleru da raspozna pomicanje uređaja u visinu za samo 1.7 centimetara. Temperaturni koeficijent ofseta pritiska je ±1.3 Pa/K, što eliminira pogreške koje bi mogle nastati naglim zahlađenjem senzora.21

Ipak, kompleksnost MOX fizike donosi jedan izazov u dizajnu softvera. Kako sirovi podaci o otporu senzora jako osciliraju ovisno o prisutnosti obične vodene pare i promjenama temperature okoline, ESP32-S3 na CoreS3 SE ne može direktno pretvoriti sirove brojeve u IAQ vrijednost.21 U te svrhe zahtijeva se implementacija robusne, zatvorene **BSEC2 (Bosch Software Environmental Cluster)** biblioteke. Algoritam prvo prikuplja podatke o temperaturi i vlažnosti unutar BME688 čipa (vlažnost se očitava u punom rasponu 0\~100% uz ±3% točnosti s vremenom odziva od impresivnih 8 sekundi 21), te provodi termalnu kompenzaciju podataka o senzorici plina, pretvarajući ih u standardizirani IAQ raspon indeksa koji se može podijeliti na klase od "Excellent" do "Extremely polluted" putem skripti prilagođenih platformama kao što je Home Assistant.21 Konfiguracija preko ESPHome platforme zahtijeva omogućavanje i2c postavki i specifičnih BSEC licenci kako bi se modul optimalno integrirao u *smart home* sustave.21

## **Precizna Poljoprivredna i Optička Senzorika (Zemlja i Svjetlost)**

Proširenje opsega djelovanja IoT mreže s atmosfere na fizikalnu okolinu realizirano je odabirom senzora za detekciju razine vlage u tlu i fotometrijske jedinice visoke preciznosti \[User Query\].

### **Detekcija Vlažnosti: Earth Moisture Sensor Unit**

Dok napredniji agrikulturni senzori koriste kapacitivne principe mjerenja, naručeni **Earth Moisture Sensor Unit** bazira se na jednostavnom i izuzetno pouzdanom otporničkom (rezistivnom) principu.24 Uređaj posjeduje dvije metalne elektrode s velikim izloženim zlatnim ili bakrenim površinama koje služe kao promjenjivi otpornik.25

Kada se sonde infiltriraju unutar supstrata (tla), očitavanje ovisi o vodljivosti otopljenih soli i vode. Veća koncentracija vlage drastično smanjuje otpor između dviju ploča, rezultirajući propuštanjem većeg napona natrag u kontroler (povećava se vrijednost SIG izlaza).25

Njegova najveća tehnička inovacija u kontekstu rubnog računarstva (Edge Computing) leži u dualnom sustavu povratnih informacija. Modul paralelno podržava ispis na **Analogni** i **Digitalni** izlaz preko Grove priključka.24 Prisutnost ugrađenog 10KΩ podesivog otpornika (potenciometra) povezanog u sklop ugrađenog komparatora na tiskanoj pločici znači da operater može ručnim okretanjem potenciometra postaviti graničnu točku vlažnosti (threshold).24 Mikrokontroler tako može koristiti analogni pin (poput G36 na standardnom rasporedu) za iscrtavanje dugoročnih grafikona sušenja tla na zaslonu, dok digitalni pin (npr. G26) funkcionira kao hardverski okidač (interrupt) za hitno isključivanje ili uključivanje vodene pumpe bez ikakvih kompliciranih matematičkih if/else konstrukcija u samom kodu. Uređaj posjeduje i standardne LEGO rupe za fiksiranje.24

### **Ambijentalno Osvjetljenje: DLight Unit (BH1750FVI-TR)**

Pravilna kontrola rasvjete i agrikulturna praćenja iziskuju mjerenje apsolutnog intenziteta svjetlosti, za što fotootpornici nisu dovoljno pouzdani zbog svoje izrazite nelinearnosti i degradacije pod utjecajem sunčevog UV zračenja. Umjesto toga, naručeni **DLight Unit** utjelovljuje digitalni senzor ambijentalnog svjetla baziran na industrijskom čipu **BH1750FVI** tvrtke Rohm Semiconductor.27

Unutar ovog čipa nalazi se specijalizirana poluvodička fotodioda premazana filterima koji selektivno propuštaju svjetlost, osiguravajući vršnu osjetljivost na valnoj duljini od **560 nanometara**.27 Znanstvena važnost ovog broja je kritična: 560 nm predstavlja sam vrh spektra vidljivog zelenog svjetla, na kojem je ljudsko oko najosjetljivije. Ovakva kalibracija dopušta senzoru da savršeno imitira vizualni aparat čovjeka, pa su očitanja jednako relevantna i za automatsku regulaciju kućnih lustera i za provjeru zasjenjenosti biljaka.

Uređaj posjeduje interni **16-bitni analogno-digitalni pretvarač (ADC)** koji neposredno ispisuje digitalne iznose u standardnoj SI mjernoj jedinici luks (lx).27 Radni raspon iluminacije pokriva ogromno područje od 1 lx do 65,535 lx, što znači da ne gubi razlučivost pod prigušenom rasvjetom sobe (obično oko 100-300 lx), ali niti ne ide u saturaciju pod udarom izravne podnevne svjetlosti (koja može dosegnuti nekoliko desetaka tisuća luksa).27 Prijenos se odvija putem I2C protokola na fiksnoj adresi 0x23.27 Njegov utjecaj na baterijsko dno mikrokontrolera je trivijalan s obzirom na potrošnju struje od jedva 143 µA pri naponu od 5V.27

| Parametar (BH1750FVI) | Detaljna Mjerna Vrijednost |
| :---- | :---- |
| **Raspon Iluminacije** | 1 do 65535 lx 27 |
| **Pik Spektralne Osjetljivosti** | 560 nm (Zeleni dio spektra) 27 |
| **Obrada Podataka** | Integrirani 16-bitni AD pretvarač 27 |
| **Sučelje i Adresa** | I2C protokol (Adresa: 0x23) 27 |
| **Energetska Zahtjevnost** | Manje od 143 uA pri nominalnom 5V izvoru 27 |

## **Sustavi Strojnog Vida Niske Potrošnje: ESP32 PSRAM Timer Camera Fisheye**

U sferi sigurnosti i praćenja rasta usjeva, neophodan je sustav daljinskog vida. Dok CoreS3 SE nema ugrađenu optiku, integracija specijaliziranog bežičnog modula pod nazivom **ESP32 PSRAM Timer Camera Fisheye (OV3660)** donosi superiorne karakteristike naspram bilo koje komponente ugrađene na serijske matične ploče.32 Model je označen SKU-om U082-F.32

### **Napredna Senzorska Optika i Procesiranje Slika**

Srž vizualne jedinice je CMOS slikovni senzor **OV3660**, čip veličine 1/5 inča izrađen prema OmniBSI tehnologiji sa stražnjim osvjetljenjem.32 Ovaj dizajn piksela omogućuje dramatično poboljšanje hvatanja fotona uz iznimno nizak prag smetnji. Njegova maksimalna rezolucija od ogromnih 3 Megapiksela (mreža 2048 x 1536 piksela) stavlja ga ispred standardnih VGA senzora zastupljenih u sličnim modulima.32 Format izlaznih slika iznimno je varijabilan, obuhvaćajući ispis fotografija kroz 8-/10-bitni RAW, RGB i komprimirani YCbCr format uz dodatne obrade poput smanjenja šuma.32

Specifična verzija naručene kamere uključuje specijalno leće formata "Riblje Oko" (Fisheye). Njegova optička deformacija dizajna namjerno savija ulaznu sliku kako bi u jednu fotografiju obuhvatila masivno dijagonalno polje vidljivosti (DFOV) od punih 120 stupnjeva (znatno šire od 66.5° DFOV kod standardne verzije uređaja 34).32 Time je dovoljna montaža samo jedne kamere u kut plastenika ili skladišnog objekta za pokrivanje cjelokupnog radnog prostora bez pomičnih elektromotora.

Osim impresivnog senzora okidača, unutar uređaja nalazi se izolirani ESP32-D0WDQ6-V3 kontroler.32 Modul je popraćen vlastitim memorijskim čipom kapaciteta 8 MB PSRAM i 4 MB Flash memorije.32 Tolika alokacija PSRAM-a nužna je za formiranje složenih slikovnih okvira (frame buffering), bez koje ESP32 procesor ne bi imao dovoljno dinamičke memorije za JPEG kompresiranje slike visoke razlučivosti u hodu. Komunikacija s unutrašnjim elementima odvija se preko serijskog sučelja (SCCB) s osnovnom adresom 0x3C, nakon čega slike stižu digitalnim video portom (DVP) u sam čip.32

### **Inženjering Ultra-Low Power Sustava (Koncept Buđenja)**

Ono što izdiže Timer Camera Fisheye iznad konvencionalnih rješenja je njezin genijalan sustav menadžmenta energije koji je u potpunosti posvećen dubokom snu (*deep sleep*) s buđenjem baziranim isključivo na hardverskom prekidaču.32

Unutar sklopa minijaturne tiskane pločice (veličine 48.0 x 24.0 x 23.3 mm, uz masu od 21.4g) integrirana je malena litijska ćelija kapaciteta svega 270 mAh i hardverski čip Real-Time Clock oznake BM8563.32 Umjesto da glavni ESP32 čip troši mrežnu snagu držeći Wi-Fi povezanost kontinuirano aktivnom, BM8563 RTC čip ostaje jedina komponenta pod naponom, povlačeći mikroskopsku struju mirovanja u rangu od oko 2 µA.32 Unutar svog softvera, korisnik zadaje interval očitavanja (npr. svaka 4 sata). Kada brojčanik sekundi u RTC-u dosegne traženu vrijednost, preko integrirane fizičke IRQ (Interrupt Request) sabirnice, šalje se naponski signal prema regulatoru napajanja koji nakratko pobuđuje jezgre ESP32.

Kamera se budi, inicira mrežnu rutinu, automatski pronalazi optimalni spektar pomoću Auto White Balance i Exposure kompenzacija 32, puca fotografiju na 3 megapiksela, prosljeđuje ju HTTP rutama preko Wi-Fi veze na udaljeni poslužitelj, ispisuje log te vraća uređaj nazad u duboki san u roku od nekoliko sekundi. Takva orkestrirana efikasnost garantira da baterija od 270 mAh omogućava kontinuiran autonoman rad uređaja u trajanju dužem od punih mjesec dana uz učestalost okidanja jedne fotografije na sat.32

Prilikom programiranja, sustavi poput ESP-IDF ili Arduino IDE koriste posebne registre za zaobilaženje standardne logike osjetljivosti voltaže. Primjerice, RTC\_CNTL\_BROWN\_OUT\_REG registar se softverski gasi (WRITE\_PERI\_REG) unutar inicijalizacije (setup funkcije) kako trenutni pad napona uslijed buđenja Wi-Fi modema i kamere ne bi prisilio zaštitni mikrokontrolerski mehanizam na kontinuirane softverske *reset* petlje.32 Upravljanje uređajem bitno se razlikuje od M5Stack i Stick sustava; modul ne uključuje sustav kratkih tipki već posjeduje specifičnu PWR tipku (za čije je pokretanje potreban 2-sekundni pritisak), dok resetiranje kontrolira hardverska API naredba ili izolirani mikroprekidač.32

## **Elektromehanička Aktuacija i Vizualna Povratna Veza (Feedback)**

Prikupljanje okolišnih i vizualnih podataka neizostavno završava potrebom za akcijom, što ovaj naručeni sustav kompenzira robusnim preklopnim aktuatorima te distribuiranom logikom brzog svjetlosnog obavještavanja. Riječ je o uređajima **Mini 3A Relay Unit** te kvartetu **RGB LED Unit (SK6812)** \[User Query\].

### **Mini 3A Relay Unit: Sigurnosni Mehanizmi Visokonaponske Tranzicije**

**Mini 3A Relay Unit** preuzima ulogu elektromehaničkog srca sustava. Mikrokontroleri poput CoreS3 SE operiraju na naponima logičke nule i jedinice koji ne prelaze 3.3 Volta s izlaznim limitima struje u rasponu nekoliko desetaka miliampera.1 Kako bi se pokrenuli industrijski elementi poput ventila, solenoida, rasvjetnih tijela i vodenih crpki za poljoprivredu, ovi sitni strujni signali pretvaraju se u kinetičku silu preklapanja putem modula s ugrađenim relejem HK4100F-DC5V-SHG.37

Njegova Single Pole Double Throw (SPDT) arhitektura dopušta spajanje vanjskih krugova u tri konfiguracijske točke: zajednički kontakt COM te suprotne polove ON (Normalno Zatvoreno / Normally Closed \- NC ovisno o polaritetu interpretacije) te OFF (Normalno Otvoreno / Normally Open \- NO).38 Ovakav sustav pruža mogućnost dizajniranja "fail-safe" infrastrukture u slučaju hardverskog zastoja. Maksimalno radno opterećenje releja deklarirano je na masivnih 3 Ampera pod istosmjernim strujama (30V DC) te jednakih 3 Ampera pri mrežnom izmjeničnom naponu (220V AC).37

Elektronički inženjering unutar samog releja iznimno je sofisticiran u cilju zaštite krhkih kontrolera. Podaci preuzeti iz hardverskih rastavljanja (teardown) dokazuju da M5Stack ne prosljeđuje struju izravno na bakrenu zavojnicu elektromagneta. Modul integrira SS8050 NPN tranzistor pojačan stabilizatorima logike kako bi podnio udar.41 Najkritičniji element smješten na tiskanoj pločici je tzv. "flyback" zener dioda 1N4148WT postavljena asimetrično na krajeve naponskog navoja releja.41 Ova dioda poništava masivni reverzni udar indukcijskog strujnog vala (inductive kickback) koji se formira točno u onom rasponu mikrosekundi kada mikrokontroler presječe napajanje elektromagnetske zavojnice.

Kinetička brzina same zavojnice impresivna je za jedan minijaturni uređaj dimenzija 48.0 x 24.0 x 8.0 mm i mase 9.5 g 37: vrijeme reakcije do uspostave fizičkog kontakta leži unutar 6 milisekundi (Coil action time), a vrijeme njenog opuštanja odvija se unutar 4 milisekunde (Coil release time).37 Upravljanje jedinicom putem Grove kabela dizajnirano je iznimno pragmatično kroz slanje visokog ili niskog naponskog stanja samo na jednu logičku žicu priključka, uz ugrađenu LED komponentu za potvrdu stanja aktuacije operaterima s vanjske strane modula.37

### **Osvjetljenje i Optička Komunikacija: RGB LED Unit (SK6812) x 4**

Posljednja, ali ne i najmanje važna komponenta navedene narudžbe su četiri izolirane cjeline poznate pod nazivom **RGB LED Unit** \[User Query\]. One se značajno razlikuju od ugrađenog WS2812 rješenja smještenog u bazu M5GO Bottom3, primarno po korištenju specijaliziranog LED modela u izvedbi **SK6812 (format piksela 3535\)**.8

Svaki modul sadrži tri redom povezane (kaskadne) programabilne RGB žaruljice. Sva 4 modula dizajnirana su za lančano povezivanje (*daisy-chaining*), što inženjerima daje potencijal prenošenja izlaznog pina prvog modula na ulazni pin sljedećega, formirajući povezani vijenac ukupne duljine po potrebi, u ovom slučaju ukupno dvanaest rasvjetnih čvorova kontroliranih s isključivo jednog jedinog GPIO izlaza CoreS3 SE kontrolera.44

Standardni operativni napon je 5V DC, a integrirana elektronika SK6812 upravlja osvjetljenjem dodijelivši nevjerojatno finu prilagodbu od 256 koraka razina sive gradacije svjetline (256-levels grayscale adjustment) unutar svakog kanala boje zasebno (R, G, B), s posljedičnim obuhvaćanjem više milijuna nijansi.44 Kako su moduli povezani serijski, stabilnost podatkovnog transporta mora biti vrhunska kako ne bi došlo do "treperenja" (flicker) boje zbog smetnji u komunikaciji. Zato ti prijemnici prihvaćaju frekvenciju digitalnog protoka mase podataka u brzini od nevjerojatnih 800 Kilobajta po sekundi (800K/s transfer rate).43 Operativna stabilnost zajamčena je u temperaturama od \-40°C do \+80°C, dok se sama pločica dimenzija 32.0 x 24.0 x 8.0 mm i male težine od 4.7 g smatra tehnički "ogoljenom", odnosno nije prekrivena debelim vodonepropusnim epoksidnim premazima (bare board).42

Kontrola ovakvog sustava dubinski leži u platformi izvedbe koda; platforme na bazi ESP32 obično upravljaju brzim protokom za SK6812 putem optimizirane RMT arhitekture ili generičkog I2S protokola, korištenjem moćnih biblioteka kao što je **FastLED**, čime se sprečava nepotrebno zauzeće glavnih LX7 CPU jezgri, koje ostaju slobodne za prikupljanje senzorskih očitanja.8

| Specifikacija RGB LED Serije | Parametri SK6812 modula |
| :---- | :---- |
| **Model Diode i Tehnologija** | Adresabilne Diode SK6812, format čipa 3535 42 |
| **Logika Sinkronizacije** | Kaskadni serijski spoj (daisy-chaining), 800K/s propusnost 42 |
| **Dinamički Raspon Boja** | 256 diskretnih nivoa svjetline po svakom podpikselu 44 |
| **Okolinski Uvjeti (Otpornost)** | Temperatura: \-40\~80°C; Vodootpornost: Nezaštićeni goli PCB 42 |
| **Fizičke Dimenzije i Napon** | 32.0 x 24.0 x 8.0 mm, pogonski napon: 5V DC 44 |

## **Sinteza i Arhitekturalne Implikacije**

Odabir tehničkih rješenja izložene narudžbe \[User Query\] ocrtava precizno koncipiranu arhitekturu rubnog računarstva s usmjerenjem na potpunu modularnost, pouzdanost i minimiziranje energetske potrošnje. Dok se u klasičnim hobi-aplikacijama nerijetko koriste mikrokontroleri "sve u jednom", naručeni sustav preferira **CoreS3 SE** čiji asketski pristup izostanku redundancije kompenzira uvođenjem specijalizirane **M5GO Bottom3** platforme s moćnom baterijom, magnetiziranim Pogo sučeljem i integriranim multiplekserima za napredno upravljanje perifernim vezama na priključcima PORT B i PORT C.

Distribucijska arhitektura utkana je u inteligentni mrežni izbor; dok mehanizam **Unbuckled** Grove kabela i paralelnog **1-to-3 HUB-a** osiguravaju brze prototipske modifikacije i zaštitu tiskanih vodova matične ploče, istovremeno se ostvaruje sofisticirana topološka kohezija I2C sabirnice preko usklađenih adresa. Integracija dvoslojnih mehanizama za nadzor zraka – od temeljnih parametara visoke pouzdanosti na liniji modula **ENV III (SHT30, QMP6988)**, pa sve do dubinske kemijske analitike hlapljivih otrovnih elemenata uz MOX rešetke, algoritme i brzu ekstrakciju HOS čestica na liniji modula **ENV Pro (BME688)** – sugerira vrhunske performanse unutarnjih klimatskih izračuna.

Dodatak analogno-digitalne otporničke kalibracije senzora tla i vizualnog prepoznavanja spektra na 560 nm s modulima **Earth Moisture** i **DLight** ispunjava zahtjeve naprednih hidroponskih i agrikulturnih testova u okolišu niske tolerancije greške. Istodobno, implementacija udaljene kamere s Fisheye objektivom od punih 120 stupnjeva (**Timer Camera OV3660**) bazirane na revolucionarnoj manipulaciji buđenja u ritmu hardverskog takta (RTC BM8563), nadilazi granice trajnosti od tridesetak dana na samo 270 mAh. Sustav vrhunski zatvara krug moćnom **Mini 3A Relay** komponentom poduprtom diodnim zener mehanizmima, uz mrežu asinkronih signalizacijskih lampiona (**RGB LED Unit**), omogućujući korisniku puni opseg mehaničke akcije, kemijsko-fizičke evaluacije i svjetlosne detekcije uz podršku procesorske jezgre ESP32-S3 spremne za isporuku složenih logaritama ravno u oblak.

#### **Works cited**

1. CoreS3-SE, accessed on April 28, 2026, [https://m5stack.oss-cn-shenzhen.aliyuncs.com/resource/docs/static/pdf/static/en/core/M5CoreS3%20SE.pdf](https://m5stack.oss-cn-shenzhen.aliyuncs.com/resource/docs/static/pdf/static/en/core/M5CoreS3%20SE.pdf)  
2. M5Stack-CoreS3, accessed on April 28, 2026, [https://docs.m5stack.com/en/core/CoreS3](https://docs.m5stack.com/en/core/CoreS3)  
3. M5Stack Expands the CoreS3 Family with the Cut-Price, Feature-Packed CoreS3 Lite, accessed on April 28, 2026, [https://www.hackster.io/news/m5stack-expands-the-cores3-family-with-the-cut-price-feature-packed-cores3-lite-a4b429e86aba](https://www.hackster.io/news/m5stack-expands-the-cores3-family-with-the-cut-price-feature-packed-cores3-lite-a4b429e86aba)  
4. M5Stack CoreS3 Lite ESP32S3 IoT Dev Kit, accessed on April 28, 2026, [https://shop.m5stack.com/products/m5stack-cores3-lite-esp32s3-iot-dev-kit](https://shop.m5stack.com/products/m5stack-cores3-lite-esp32s3-iot-dev-kit)  
5. M5Stack CoreS3 SE IoT Controller without Battery Bottom, accessed on April 28, 2026, [https://shop.m5stack.com/products/m5stack-cores3-se-iot-controller-w-o-battery-bottom](https://shop.m5stack.com/products/m5stack-cores3-se-iot-controller-w-o-battery-bottom)  
6. CoreS3-SE \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/products/sku/K128-SE](https://docs.m5stack.com/en/products/sku/K128-SE)  
7. M5GO Battery Bottom3 (for CoreS3 only) \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/m5go-battery-bottom3-for-cores3-only](https://shop.m5stack.com/products/m5go-battery-bottom3-for-cores3-only)  
8. Base M5GO Bottom3 \- m5-docs \- M5Stack, accessed on April 28, 2026, [https://docs.m5stack.com/en/module/M5GO3%20Bottom](https://docs.m5stack.com/en/module/M5GO3%20Bottom)  
9. Base M5GO Bottom3 \- Mouser Electronics, accessed on April 28, 2026, [https://www.mouser.com/datasheet/2/1117/M5GO3\_Bottom-3693604.pdf](https://www.mouser.com/datasheet/2/1117/M5GO3_Bottom-3693604.pdf)  
10. Base M5GO Bottom \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/base/m5go\_bottom](https://docs.m5stack.com/en/base/m5go_bottom)  
11. A Deep Dive into the M5Stack Official Unbuckled Grove Cable 1m \- AliExpress, accessed on April 28, 2026, [https://www.aliexpress.com/s/wiki-ssr/article/M5Stack-Grove-cable-1m](https://www.aliexpress.com/s/wiki-ssr/article/M5Stack-Grove-cable-1m)  
12. M5 atom lite connector. \- M5Stack Community, accessed on April 28, 2026, [https://community.m5stack.com/topic/3824/m5-atom-lite-connector](https://community.m5stack.com/topic/3824/m5-atom-lite-connector)  
13. Unbuckled Grove Cable 1m/2m/50cm/20cm/10cm/5cm \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/4pin-buckled-grove-cable](https://shop.m5stack.com/products/4pin-buckled-grove-cable)  
14. How To Choose The Right Cable | Seeed Studio Wiki, accessed on April 28, 2026, [https://wiki.seeedstudio.com/How\_To\_Choose\_The\_Right\_Cable/](https://wiki.seeedstudio.com/How_To_Choose_The_Right_Cable/)  
15. Unit PbHub \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/pbhub](https://docs.m5stack.com/en/unit/pbhub)  
16. Unit Hub \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/hub](https://docs.m5stack.com/en/unit/hub)  
17. Unit ENV-III \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/envIII](https://docs.m5stack.com/en/unit/envIII)  
18. ENV III Unit with Temperature Humidity Air Pressure Sensor (SHT30+QMP6 \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/env-iii-unit-with-temperature-humidity-air-pressure-sensor-sht30-qmp6988](https://shop.m5stack.com/products/env-iii-unit-with-temperature-humidity-air-pressure-sensor-sht30-qmp6988)  
19. ENV III \- uri=media.digikey, accessed on April 28, 2026, [https://media.digikey.com/pdf/Data%20Sheets/M5Stack%20PDFs/U001-C.pdf](https://media.digikey.com/pdf/Data%20Sheets/M5Stack%20PDFs/U001-C.pdf)  
20. Hat ENV-III \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/hat/hat\_envIII](https://docs.m5stack.com/en/hat/hat_envIII)  
21. Unit ENV-Pro \- m5-docs \- M5Stack, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/ENV%20Pro%20Unit](https://docs.m5stack.com/en/unit/ENV%20Pro%20Unit)  
22. ENV Pro Unit with Temperature, Humidity, Pressure and Gas Sensor (BME688) \- M5Stack, accessed on April 28, 2026, [https://shop.m5stack.com/products/env-pro-unit-with-temperature-humidity-pressure-and-gas-sensor-bme688](https://shop.m5stack.com/products/env-pro-unit-with-temperature-humidity-pressure-and-gas-sensor-bme688)  
23. Unit ENV EOL \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/env](https://docs.m5stack.com/en/unit/env)  
24. Unit Earth \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/earth](https://docs.m5stack.com/en/unit/earth)  
25. M5Stack Earth Moisture Unit \- RobotShop, accessed on April 28, 2026, [https://www.robotshop.com/products/m5stack-earth-moisture-unit](https://www.robotshop.com/products/m5stack-earth-moisture-unit)  
26. M5Stack Earth Moisture Sensor Unit Analog and Digital Output \- The Pi Hut, accessed on April 28, 2026, [https://thepihut.com/products/earth-sensor-unit](https://thepihut.com/products/earth-sensor-unit)  
27. Unit DLight \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/DLight%20Unit](https://docs.m5stack.com/en/unit/DLight%20Unit)  
28. Dlight Unit \- Ambient Light Sensor (BH1750FVI-TR) \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/dlight-unit-ambient-light-sensor-bh1750fvi-tr](https://shop.m5stack.com/products/dlight-unit-ambient-light-sensor-bh1750fvi-tr)  
29. Unit DLight \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/dlight](https://docs.m5stack.com/en/unit/dlight)  
30. AkaDako Grove list | M5Stack Dlight Unit \- Ambient Light Sensor (BH1750FVI-TR), accessed on April 28, 2026, [https://akadako.com/en/grove/detail/?id=TFW-G-0062](https://akadako.com/en/grove/detail/?id=TFW-G-0062)  
31. Unit DLight, accessed on April 28, 2026, [https://m5stack.oss-cn-shenzhen.aliyuncs.com/resource/docs/static/pdf/static/en/unit/dlight.pdf](https://m5stack.oss-cn-shenzhen.aliyuncs.com/resource/docs/static/pdf/static/en/unit/dlight.pdf)  
32. TimerCamera-F \- m5-docs \- M5Stack, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/timercam\_f](https://docs.m5stack.com/en/unit/timercam_f)  
33. ESP32 PSRAM Timer Camera Fisheye (OV3660) \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/esp32-psram-timer-camera-fisheye-ov3660](https://shop.m5stack.com/products/esp32-psram-timer-camera-fisheye-ov3660)  
34. TimerCamera \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/timercam](https://docs.m5stack.com/en/unit/timercam)  
35. ESP32 PSRAM Timer Camera (OV3660)– m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/esp32-psram-timer-camera-ov3660](https://shop.m5stack.com/products/esp32-psram-timer-camera-ov3660)  
36. Timer Camera F | RS Online, accessed on April 28, 2026, [https://docs.rs-online.com/e02c/A700000008182641.pdf](https://docs.rs-online.com/e02c/A700000008182641.pdf)  
37. Unit Relay \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/relay](https://docs.m5stack.com/en/unit/relay)  
38. M5Stack Mini 3A Relay Unit \- The Pi Hut, accessed on April 28, 2026, [https://thepihut.com/products/mini-3a-relay-unit](https://thepihut.com/products/mini-3a-relay-unit)  
39. Mini 3A Relay Unit \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/mini-3a-relay-unit](https://shop.m5stack.com/products/mini-3a-relay-unit)  
40. M5Stack Mini 3A Relay Unit \- RobotShop, accessed on April 28, 2026, [https://www.robotshop.com/products/m5stack-mini-3a-relay-unit](https://www.robotshop.com/products/m5stack-mini-3a-relay-unit)  
41. M5Stack Relay Unit Teardown \- EDN, accessed on April 28, 2026, [https://www.edn.com/m5stack-relay-teardown/](https://www.edn.com/m5stack-relay-teardown/)  
42. SK6812 Digital RGB LED Strip \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/sk6812-rgb-led-flex-strip](https://shop.m5stack.com/products/sk6812-rgb-led-flex-strip)  
43. Unit RGB LED \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/neopixel](https://docs.m5stack.com/en/unit/neopixel)  
44. Unit RGB \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/rgb](https://docs.m5stack.com/en/unit/rgb)  
45. Unit RGB LED Strip \- m5-docs, accessed on April 28, 2026, [https://docs.m5stack.com/en/unit/rgb\_led\_strip](https://docs.m5stack.com/en/unit/rgb_led_strip)  
46. RGB LED Unit (SK6812) \- m5stack-store, accessed on April 28, 2026, [https://shop.m5stack.com/products/rgb-unit](https://shop.m5stack.com/products/rgb-unit)