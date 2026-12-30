# Slog OpenDTK

OpenDTK je vektorska karta iz podatkov OSM in plastnic GURS, ne kopija geometrije državne karte. [Topografski ključ DTK 25](./topografski-znaki-za-dtk25-raster.pdf) pove, kateri znak sodi k objektu. [Originalni raster DTK 25](https://rkj.gitpage.si/rkj-maps/) je referenca za barve, debeline, napise in gostoto prikaza. Starost in generalizacija podatkov se med kartama razlikujeta; cilj je podobna berljivost, ne ujemanje vsake stavbe ali poti.

## Primerjava z originalnim rastrom

Zaženi `docker compose up -d --build` in odpri karto prek `http://localhost/`. Z `↔️` odpreš drugi zemljevid in v izbirniku preklopiš med **Original DTK 25 (GURS)** in **Pregled vektorskih tajlov**. Oba pogleda uporabljata isto kamero. Primerjalni raster uporablja Vite proxy v razvoju in Nginx proxy v produkciji; ne vgrajuje se v OpenDTK. Privzeto je desno prikazan originalni DTK 25.

| Preskusni pogled | Kaj primerjamo |
| --- | --- |
| [Bohinj](http://localhost/?lon=13.8582&lat=46.2814&zoom=13&tandem=true&dtk25=true) | Plastnice na strmem pobočju, gozd in jezero |
| [Idrija](http://localhost/?lon=14.0288&lat=46.0016&zoom=13&tandem=true&dtk25=true) | Mestni napis, cestna hierarhija, vodotok in pobočja |
| [Razdrto](http://localhost/?lon=14.0678&lat=45.7575&zoom=13&tandem=true&dtk25=true) | Vaški napisi, avtocesta A1, hitra cesta H4, priključki in vzporedna glavna cesta |
| [Koper](http://localhost/?lon=13.7302&lat=45.5481&zoom=13&tandem=true&dtk25=true) | Dvojezični napis Koper / Capodistria, obala, pristanišče in stik pozidave z vodo |

## Merilo na zaslonu

Kontrola merila je prilagoditev za MapLibre vtičnika [Leaflet.TopoScale](https://github.com/KomelT/Leaflet.TopoScale), na osnovi revizije [`e91f740127ca77f9d7da0eaa67c969aa586c07a8`](https://github.com/KomelT/Leaflet.TopoScale/tree/e91f740127ca77f9d7da0eaa67c969aa586c07a8); izhodiščni [demo](https://komelt.github.io/Leaflet.TopoScale/) in zaslonska slika sta v dokumentaciji izvornega projekta. Ohranjen je značilni svetli panel s črnim robom, poudarjeno nominalno merilo, 0–4 cm ravnilo z delitvami, oznakami razdalje in izbiro prednastavitev; prilagoditev uporablja SVG/DOM, MapLibre geometrijo in ni odvisna od Leaflet ali dodatnega paketa. MIT licenca in navedba avtorja sta v `app/src/TopoScale/LICENSE`.

Preračun uporablja 96 CSS px/in (37,795 CSS px/cm), ne fizičnega merjenja zaslona; zato je 1 : N nominalno merilo zaslona in je odvisno od nastavitev prikaza/zoom OS. Izbirnik 1 : 5.000, 1 : 10.000, 1 : 25.000 in 1 : 50.000 opravi en sam izračun spremembe zooma. Kontrola je spodaj desno; izbirnik se pri tiskanju skrije.

## Koordinatna mreža

Kilometrska mreža je v koordinatnem sistemu **D48/GK (EPSG:3912)**, kot na referenčnem rastru DTK 25. Ključ ne predpisuje znaka za mrežo; tanko temno črto brez oznak v notranjosti karte prevzamemo kot oblikovno referenco z rastra. Ujemanje poteka črt je preverjeno pri Idriji, Bohinju, Kopru in Ptuju. Izvirni robovi listov in njihove oznake niso del prikaza.

Črte so izračunane iz večkratnikov 1.000 m v D48/GK in s sedemparametrično transformacijo (EPSG:8688) pretvorjene v dolžino in širino WGS 84 za MapLibre. Prikažejo se od povečave 12; ne dodajamo jih v tajle in iz rastra ne prevzemamo geometrije.

## Preslikava ključa v podatke

| Znak | Razpoložljivo v obstoječih MVT | Prvi korak |
| --- | --- | --- |
| Plastnice (str. 2) | `contour`: `equidistance`, `z` | Osnovne 10 m so tanke in polne, poudarjene 50 m debelejše in označene; gostejši prikaz šele pri večji povečavi. Pomožnih plastnic še ne dodajamo: trenutni `equidistance` je razred, izračunan iz višine, ne tip iz vira. |
| Ceste in poti (str. 1–2) | `transportation`: `class`, `subclass`, `surface`, `tracktype`, `brunnel`, `ramp` | Črni robovi, različno široka polnila, tanjši priključki ter ločeni znaki za kolovoz in pešpot. Mostove in predore ločimo, kjer `brunnel` obstaja. Podrobnejša preslikava je spodaj. |
| Vodovje (str. 3) | `water` (poligoni), `waterway` (osi, `class`, `intermittent`, `brunnel`) | Loči ploskovno vodo, ozke vodotoke in občasne struge. Širinski razredi iz ključa zahtevajo še širino ali zanesljivo geometrijo; `class=river` sam po sebi ne pomeni več kot 10 m. |
| Gozd in druge površine (str. 4) | `landcover`: `class`, `subclass` | Najprej ploskve. Vzorce za sadovnjak ali vinograd lahko ločimo že po `subclass`; listnati/iglasti/mešani gozd zahtevajo podatek `leaf_type`. |
| Naselja, objekti in imena (str. 1: »Naselja in objekti«) | `building`, `place` | Črni tlorisi in hierarhija imen naselij (spodaj). Posebni znaki objektov, imena vrhov in vodna imena še niso prikazani. |

Aktivni slog je v `app/src/styles/openDTK.ts`; slog v `tilemaker/static/style.json` je podlaga za pregled podatkov. Najprej umerjamo videz na obstoječih tajlih. Šele kadar za vidno razliko potrebujemo drug atribut ali geometrijo, spremenimo `tilemaker/process.lua` oziroma `tilemaker/config.json` in ponovno zgradimo tajle. Generator preskoči izdelavo, če `tilemaker/data.mbtiles` že obstaja; pred namerno obnovo ga varnostno kopiraj in nastavi vir plastnic, kot je opisano spodaj.

## Imena naselij: OSM → MVT → OpenDTK

**Stran 1** ključa (»Naselja in objekti«) prikazuje znake objektov in pozidave, ne določa pa tipografije imen krajev. Zato dodamo samo črne napise brez točkovnih znakov. Po rastru DTK 25 se zgledujemo pri hierarhiji in velikosti: mesta imajo večje verzalke, vasi in zaselki manjše napise z izvirno velikostjo črk. Uporabimo obstoječi pisavi Noto Sans in tanek bel obris za berljivost nad pozidavo in plastnicami.

V obstoječem sloju `place` je izvorni OSM `name` v nizu `name:latin`. Prazna in manjkajoča imena preskočimo, dvojezična ohranimo. Razredi so kartografski približek po OSM, ne uradna razvrstitev naselij:

| OSM `place=*` → MVT `class` | Napis OpenDTK | Od povečave |
| --- | --- | --- |
| `city` | Največji napis | 5 |
| `town` | Manjši mestni napis | 7 (del imen je v tajlih šele od 8) |
| `village` | Vaški napis | 9 (večina v tajlih od 10) |
| `hamlet`, `suburb`, `quarter`, `neighbourhood` | Manjši napis zaselka ali dela naselja | 12 (soseske `neighbourhood` v tajlih od 13) |

MapLibre pri trkih daje prednost mestom pred vasmi in vasem pred manjšimi napisi. Pri mestih znotraj istega razreda ima prednost nižji številčni `rank`, kjer je na voljo. Osamljene domačije, ledinska imena in upravne enote niso zajeti. Za ta prikaz tajlov ni treba obnoviti.

## Ceste: OSM → OpenDTK

**Stran 1, spodaj desno:** avtocesta, avtocesta z enim izgrajenim voznim pasom in hitra cesta imajo ločene znake. **Stran 2, zgoraj levo:** utrjena cesta (v ključu narisana v treh različicah), avtocesta v gradnji, cesta v gradnji, opuščena cesta, kolovoz, slabši kolovoz, širša steza ter ozka steza oziroma pešpot. »Glavna«, »regionalna« in »lokalna« niso ločeni znaki v tej tabeli.

`highway` opisuje predvsem vlogo ceste v omrežju, ne vrste podlage ali fizične širine. V slogu rang uporabimo za berljivost, ne kot trditev, da poznamo natančno različico znaka »utrjena cesta« iz DTK 25. `surface=paved` je dober signal za tlakovano/asfaltirano površino, `surface=unpaved` vključuje tudi makadam, manjkajoč `surface` pa pomeni neznano podlago. Na dejanskih tajlih DTK 25 so utrjene ceste svetle s temnima robovoma, čeprav so v ključu rumene. Po dogovoru uporabljamo svetlo nevtralno polnilo za vse navadne ceste in priključke, ne glede na `surface=paved`. Rumeno ostane rezervirano za avtocesto in hitro cesto.

ID-ji osnovnih znakov ostanejo kratki in slovenski (`pespot`, `slabsi_kolovoz`, `kolovoz`, `lokalna_cesta`, `hitra_cesta`, `avto_cesta`); robovi, mostovi in predori dobijo pripone. `primary` je `glavna_cesta`, `secondary` je `regionalna_cesta`; `tertiary` ne označujemo kot občinsko cesto, ker v Sloveniji zajema tudi regionalne ceste nižjega ranga. `kolovoz2` ni potreben: isti znak `kolovoz` velja tudi brez `tracktype`.

| OSM / vektorski tajli | OpenDTK pri približno 1 : 25.000 |
| --- | --- |
| `motorway` / `trunk` | Avtocesta / hitra cesta kot slovenska konvencija; v lokalnih tajlih preverjeno za A1, H3 in H4. Hitra cesta ima črn krožni znak pod rumenim pasom; `ramp=1` ostane tanjši brez kroga. |
| `primary` / `secondary` / `tertiary` | V Sloveniji praviloma glavna / regionalna višjega ranga / regionalna nižjega ranga. Primer v tajlih: 102 (`primary`), 614 (`tertiary`). To so vizualne stopnje, ne tri ločene kategorije znaka iz ključa. |
| `minor`, `service` | Lokalna oziroma dostopna cesta; izrecno `unpaved` lokalno ali dostopno cesto trenutno prikažemo s splošno polno črto za kolovoz, ne z rumenim pasom. To je približek, ker `unpaved` združuje makadam in zemeljske površine. Dovozi do objektov in parkirni pasovi niso prikazani. |
| `track` | Kolovoz; `grade3`–`grade5` so približek za slabši kolovoz, ki ima po ključu (str. 2) dolge črte in kratke prekinitve. Če `tracktype` manjka, prikažemo splošni kolovoz. Iz `tracktype` ne sklepamo o širini, dovoljeni uporabi ali prevoznosti. |
| `path` / `footway` in drugi podtipi | Pikčasta pot po znaku »ozka steza, pešpot« (str. 2), s približno 3 px med središči pik pri povečavi 13. Prikaz ne predpostavlja širine ali utrjenosti; peron ni pešpot. Za zanesljiv znak širše steze potrebujemo dodatni podatek. |
| `brunnel=bridge` / OSM `bridge=viaduct` | Most prek površinskih slojev; dve prečni oznaki za most in tri za viadukt (str. 2). Polnilo ohrani barvo ceste. |
| `brunnel=tunnel` | Predor, tudi na avtocesti, ima odprto notranjost med tankima robovoma. Na glavnih cestah so na prehodu iz predora na površino kratke prečne oznake po ključu (str. 2). Znak za galerijo še ni narisan. |

Za zdaj so narisani osnovni cestni razredi, ne vse različice znakov. Avtoceste z enim izgrajenim voznim pasom ne prepoznamo iz `oneway=1`: tako je lahko označeno vsako od dveh že izgrajenih smernih vozišč. Razredi `*_construction` dobijo vzporedna črtkana robova; avtocesta v gradnji ima dodatno polno sredinsko črto. Opuščenih cest obstoječa preslikava ne izvaža kot poseben razred.

Portali se pripravijo v ločenem sloju `cestni-portali.geojson` iz istega OSM izvlečka. Oznako dobi vozlišče na koncu `tunnel=yes`, ki je povezano s površinsko cesto istega ranga in ni stik z drugim pokritim ali podzemnim cestnim odsekom. S tem izpustimo mejo med odsekoma znotraj predora (npr. Ljubelj) in izločimo umetne konce na robovih tajlov. Sloj lahko osvežimo brez izdelave MBTiles.

Oznake mostov se pripravijo v sloju `cestni-mostovi.geojson` iz cestnih odsekov `bridge=*` iz istega OSM izvlečka. V MVT sta most in viadukt oba `brunnel=bridge`; tretjo oznako uporabimo samo pri izrecnem `bridge=viaduct`, ne po imenu ali dolžini. Oznake so kartografski znak, ne lokacije stebrov. Pri [viaduktu Peračica](http://localhost/?lon=14.2413&lat=46.3198&zoom=13&tandem=true&dtk25=true) je avtocesta na referenčnem rastru svetla, v ključu pa rumena. Po dogovoru za avtocestne viadukte ohranimo **rumeno polnilo po ključu**. Navadne ceste tudi na mostu ostanejo svetle.

Vira za interpretacijo oznak: [slovenska primerjava cestnih razredov na OSM Wiki](https://wiki.openstreetmap.org/wiki/International_highway_classification_equivalence) in [pomen `tracktype`](https://wiki.openstreetmap.org/wiki/Key:tracktype).

## Vodovje: OSM → OpenDTK

**Stran 3 (»Vodovje«):** ključ uporablja modrovijolično ploskev in temen modrovijoličen rob. Na rastru pri [Bohinjskem jezeru](http://localhost/?lon=13.85&lat=46.283&zoom=13&tandem=true&dtk25=true) in [Idrijci](http://localhost/?lon=14.03&lat=46.002&zoom=13&tandem=true&dtk25=true) je vodovje bolj modro. Po dogovoru uporabljamo **modrovijolično paleto iz ključa** (`#aab6d7` za polnilo in `#2d2a74` za črto).

| Obstoječi atributi MVT | Prikaz |
| --- | --- |
| `water` s poligonom | Ploskovna voda s temnim robom. Ploskev je nad osjo vodotoka, da ta ne nariše dodatne črte po sredini struge ali jezera. |
| `waterway` → `class=river/stream/canal` | Polna črta zunaj ploskovnega prikaza. Če je `intermittent=1`, je črtkana. Odsekov z `brunnel=tunnel` ne rišemo kot površinsko vodo. |
| `water_name` → poimenovane točke `class=lake` | Ležeči napisi od povečave 14. Imena vodotokov za zdaj odložimo: os Savice v OSM poteka tudi skozi Bohinjsko jezero. |

V tajlih ni širine vodotoka. Z eno črto zato ne trdimo, da je vodotok ožji od 5 m, temveč uporabimo poenostavljen prikaz tam, kjer ni ploskve. Odvodni jarki, posebni znaki za občasno poplavljene površine, morska obala in točkovni vodni znaki ostanejo za ločen korak. Pri sedanjem slogu ni potrebna obnova tajlov.

**Obala (str. 4):** sloj `coastline.geojson` prikaže `natural=coastline` kot neprekinjeno obalno črto. Krajevni tipi obale niso razbrani iz tega taga. Lokalni OSM izvleček ne vsebuje morske ploskve in obala je na robovih odprta; praznega morja ne zapiramo z robom izvlečka. Za morsko polnilo potrebujemo preverjeno ploskovno geometrijo.

## Železnica in preostali promet

- **Železniške postaje in postajališča (str. 2):** železniška postaja ima pravokotnik s črnim vložkom, postajališče pa prazen pravokotnik. Obe oznaki imata kratki prečni črtici. Vir `zelezniske-postaje.geojson` vsebuje vozlišča `railway=station/halt` iz OSM: če vozlišče ni na progi, ga postavimo na najbližji ustrezen glavni tir do 60 m stran. Na nejasnem križanju znak izpustimo. Oznako zasukamo vzdolž proge, postaj vzpenjač pa s tem znakom ne rišemo. Od povečave 12 uporabljamo manjšo različico iz ključa; večjega znaka za tirni razplet ne izpeljujemo iz točkovne geometrije.
- **Str. 1–2:** `transportation` → `class=rail`, `subclass=rail/narrow_gauge/preserved` prikaže osnovno temno os. Servisni in stranski tiri se vključijo pri povečavi 14; predori so brez polnila, mostovi prek površinskih cest. `transit/tram` ima enostranske prečne oznake; metro in vzpenjača nista tramvaj.
- **Prečne oznake na progi (str. 1):** na [ravninskem odseku med Bohinjsko Bistrico in Nomenjem](http://localhost/?lon=13.991&lat=46.284&zoom=13&tandem=true&dtk25=true) se na rastru ponavljajo na približno 4 zaslonske pike pri povečavi 13. Osnovno oznako rišemo na vsaki vrisani osi glavnega tira od povečave 12, tudi če `tracks` ni izvožen. To je prikaz posamezne osi, ne ugotovitev o številu tirov celotne proge. Par prečnih oznak uporabimo le pri izrecnem `tracks=2`. Stranskih tirov in predorov ne opremimo s tem vzorcem; elektrifikacija ostaja ločen znak.
- **Elektrifikacija (str. 1):** po dogovoru sledi [izvirnemu ključu](topografski-znaki-za-dtk25-raster.pdf): enostranska cikcak puščica dopolni običajne prečke. Na [progi pri Notranjih Goricah](http://localhost/?lon=14.4017203&lat=45.9857629&zoom=13&tandem=true&dtk25=true) so na referenčnem rastru razpoznavne samo običajne prečke. Sloj `elektrificirane-proge.geojson` uporablja isti OSM izvleček kot trenutni MVT, ki atributa `electrified` nima. Puščice se izrišejo od povečave 12 (ciljni razmik 90 zaslonskih pik) samo na vrisanih, aktivnih površinskih oseh `railway=rail/narrow_gauge` z izrecnim `electrified=contact_line/rail/yes`, tudi na mostovih. Stranske tire, predore ter odseke brez potrjene elektrifikacije izpustimo. Oznak za število tirov ne spreminjamo.
- **Železniška proga v gradnji (str. 1):** črtkana os s prečno oznako na polnem delu črtice, od povečave 12. `railway=construction` z izrecnim `construction=rail/narrow_gauge` ali `construction:railway=rail/narrow_gauge` se izvozi v `zelezniske-proge-v-gradnji.geojson` iz istega OSM izvlečka, saj obstoječi MVT teh prog ne vsebuje. Most je v sloju nad površinskimi cestami. Podzemnih odsekov ne prikažemo kot površinske; kombinacija znaka s predorom ostaja odprta. [Površinski odsek drugega tira pri Divači](http://localhost/?lon=13.9478&lat=45.667&zoom=13&tandem=true&dtk25=true) in [viadukt Vinjan](http://localhost/?lon=13.817708&lat=45.580271&zoom=13&tandem=true&dtk25=true) sta novejša od referenčnega rastra, zato odsotnost trase na rastru ni razlika v znaku.
- **Kabinske žičnice (str. 1):** `transportation` → `class=aerialway`, `subclass=cable_car/gondola/mixed_lift` prikažemo od povečave 12 z **eno črto na os OSM** in ponavljajočim se znakom kabine po ključu (razmik 55 zaslonskih pik). Dve vidni osi pri [Voglu](http://localhost/?lon=13.832&lat=46.269&zoom=13&tandem=true&dtk25=true) ne pomenita, da črto vsake žičnice podvojimo. Znak je preris iz [vektorske različice ključa](topografski-znaki-za-dtk25-vektor.pdf) (str. 1). V [`kabina_zicnice.svg`](../app/public/sprites/kabina_zicnice.svg) je samo znak brez osnovne črte, ki jo nariše MapLibre; slog uporablja atlas `dtk25` v izvedbah 1× in 2×.
- **Druge naprave:** sedežnice (`chair_lift`) od povečave 12, vlečnice (`drag_lift`, `t-bar`, `j-bar`, `platter`, `rope_tow`) od 13 in tovorne žičnice (`goods`) od 14 imajo isti osnovni znak iz ključa, vendar tanjšo črto in manjše oznake. Smučarski tekoči trak (`magic_carpet`) od 14 dobi samo tanko os, ker ni žičnica in skupni znak zanj ni predpisan. `class=rail/subclass=funicular` prikažemo kot vzpenjačo od povečave 12; v predoru je brez polnila in brez ponavljajočih se oznak. `zip_line`, opuščene in načrtovane naprave niso del tega prikaza. Prikaz uporablja obstoječe tajle.
- V izvornih podatkih obstajata `tunnel=avalanche_protector` (npr. Berebica) in `bridge:structure=simple-suspension` na nekaterih pešpoteh. Galerijam ne določamo odprte strani brez podatka; visečih mostov ne enačimo z brvmi. Posebnih znakov za te objekte in za opuščene proge še ne prikazujemo.

## Letalstvo

- **Letališče (str. 2):** črna silhueta s širokim prečnim krilom iz [izvirnega ključa](topografski-znaki-za-dtk25-raster.pdf) se ujema z rastrskim znakom pri [Brniku](http://localhost/?lon=14.4576&lat=46.2245&zoom=13&tandem=true&dtk25=true) in v [Lescah](http://localhost/?lon=14.175&lat=46.357&zoom=13&tandem=true&dtk25=true); vektorski preris ima drugačno, puščičasto krilo. Uporabimo točko iz obstoječega sloja `aerodrome_label` (`aeroway=aerodrome` → točka ali centroid) in, kjer je na voljo, pripis `name:latin`. Prikaz je od povečave 12.
- **Letališka steza (str. 2):** tanek temen obris. Znak letala je samostojen, zato lahko stoji ob neprekinjenem obrisu (kot pri Brniku in v Lescah). Ker `aeroway` v trenutnih MVT ne vsebuje širine, sloj `letaliske-steze.geojson` iz istega OSM izvlečka daje prednost vrisanim ploskvam `area:aeroway=runway` oziroma zaprtim `aeroway=runway`. Kjer ploskve ni, iz skoraj ravne osi `aeroway=runway` in izrecno vpisanega `width` izpeljemo obris v merilu. Osi brez širine ne širimo na pamet. V izvlečku ni večpoligonskih relacij za steze; podprte so zaključene OSM poti. Svetilniki in heliporti niso vključeni.

- **Vozne steze in ploščadi (str. 2, znak »letališče«):** kot na [rastru pri Brniku](http://localhost/?lon=14.4576&lat=46.2245&zoom=13&tandem=true&dtk25=true) dopolnjujejo vzletno-pristajalno stezo. Od povečave 12 uporabljamo obstoječi MVT `aeroway`: `class=apron` in `class=taxiway` s ploskovno geometrijo dobita svetlo polnilo in tanek temen rob. `class=taxiway` z linijsko geometrijo brez potrjene širine ima tanko os. Polnilo ploščadi in vzletno-pristajalne steze prekrije podvojene vozne osi v notranjosti, stavbe in ceste pa so še vedno nad letališko geometrijo. Oznak za posamezna parkirna mesta (`parking_position`) ne rišemo.

- **Objavljene širine voznih stez na Brniku (LJLJ):** po potrditvi uporabnika uporabljamo [AIP Slovenija, AD 2.8, točka 2, str. AD 2 LJLJ-3](https://aim.sloveniacontrol.si/aim/AIP/LJ_AD_2_LJLJ_en.pdf), izdajatelj Slovenia Control, AIRAC AMDT 09/2026, stran veljavna od 1. 10. 2026, preverjeno 30. 12. 2026. Uporabljene širine v metrih in podatki o viru so v [`app/src/data/brnik-aip.ts`](../app/src/data/brnik-aip.ts). Iz OSM/MVT prevzamemo samo osi in `ref`; povezava z AIP velja le znotraj območja letališča Brnik in za popolnoma ujemajoče se oznake. Iz objavljene širine in osi izrišemo svetel trak z dvema temnima robovoma v merilu. Širina je iz AIP, robova in zavoji pa so kartografsko izpeljani, ne geodetsko vrisana robova. Odseki brez zanesljivega ujemanja (npr. notranje steze E3 ali neoznačene osi) ostanejo tanke črte. Vir je naveden na karti, pregled pod kazalcem pa loči širino AIP od atributov OSM. Tajlov ni treba obnoviti.

## Hitrejše iteracije tajlov

- Sprememba barve, znaka ali filtra nad obstoječim atributom je sprememba sloga: brez regeneracije. Za nov atribut najprej izdelaj in preveri majhen vhodni vzorec (npr. Idrija/Razdrto); obdrži povezane OSM geometrije in relacije.
- Pri optimizaciji najprej meri ločeno izvoz OSM, branje plastnic in zapis MBTiles. Plastnice so nespremenljiv vir; njihove nastavitve prikaza so v MapLibre slogu. Generator lahko preskoči uvoz shapefila: uporabi arhiv `tilemaker/tmp/contours.mbtiles`, če obstaja, ali pot `CONTOUR_MBTILES` znotraj kontejnerja. Arhiv je lahko prejšnji komplet OpenDTK; iz njega se prenese samo že kodirani sloj `contour`. Izvorni shapefile je potreben le pri prvi izdelavi brez obstoječega arhiva.
- Za razvojni profil so prvi kandidati za izpust hišne številke, višine 3D-stavb in splošne interesne točke, ki jih aktivni slog ne riše (npr. trgovine, gostinstvo). Ohrani topografske POI (cerkve, koče, izviri ipd.), ceste, vodovje, rabo tal, naselja in podatke, ki jih potrebujemo za naslednje znake. Preden zožiš produkcijski izvoz, preveri tudi pregledovalni slog in izmeri vpliv na čas, velikost ter referenčne poglede.

## Višinske točke in vrhovi

- **Kota (str. 2):** črna pika z višinskim napisom pri `visinske_tocke: vrsta=kota`. Prikazana je preverjena lega proste kote s starega lokalnega lista DTK 25 ali lega potrjenega istega objekta, če je napis vezan nanj. Vpisane višine prostih kot so odčitki GURS DMR 1 m na izbrani koordinati; stare številke so samo referenca. Pregledani začetni izbor pokriva Bohinj in eno točko pri Kopru, ne vse Slovenije.
- **Trigonometrična točka (str. 4):** črn obris trikotnika s sredinsko piko in črnim napisom višine iz vektorskega GURS DTM, `VRSTA_TOC=7` → `visinske_tocke: vrsta=trigonometricna_tocka`. Vir višine je `Z_TOC`, nikoli DMR. Posebni znaki reperjev, cerkva kot trigonometrov in višin podnožij imajo druge vire in v tem sloju niso predstavljeni kot ločeni znaki. Sloj prikazuje kartografsko kategorijo, ne statusa geodetskega znamenja.
- **Prelaz ali sedlo (str. 2):** znak `)(` po ključu ter črn napis višine neposredno pod njim, iz GURS DTM `VRSTA_TOC=4` → `visinske_tocke: vrsta=sedlo`. Uporabljamo geometrijo, `EL_DTM_ID`, `Z_TOC` in `DVIR`; `KOT` v vseh 222 zapisih je 1, vendar zanj nimamo dokumentirane semantike, zato ga ne uporabljamo za sukanje znaka. Vrsta 4 je potrjena tudi v ključu DTM 5 (razred `702,004`, sedlo). Imena lokacij ne izpeljujemo iz bližnjih cestnih objektov.
- Oba znaka sta vidna od povečave 12. Črni napisi brez obrobe prikazujejo cele metre neposredno pod znakom; neokrnjena izvorna vrednost in vir sta v pregledu točke. Ločeni GeoJSON je neodvisen od OSM in plastnic. [Postopek, viri in primerjave](visinske-tocke.md).
- **Vrhovi (napis):** OSM `natural=peak` → obstoječi MVT `mountain_peak`, `class=peak` → `imena_vrhov` iz `name:latin` in `visine_vrhov` iz veljavnega številskega `ele>0`. V obstoječem tajlu 13/4410/2901 je npr. `Triglav` z `ele=2864`. Ime je od povečave 11, višina od 12. Ime je sredinsko nad lokacijo, pod njim je pri znani višini znak kote (polna pika), pod znakom številka. Napisa sta črna brez obrobe. Kadar se znaka prekrivata, ima prednost znak in višina GURS (npr. trigonometer); ime vrha se postavlja neodvisno, med imeni imajo prednost višji vrhovi. Pri Triglavu je v primerjavi pri približno 1 : 25.000 viden en trikotnik z višino GURS; Mali Triglav ima prikaz kote (pika z višino).
