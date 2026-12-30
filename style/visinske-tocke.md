# Višinski napisi DTK 25 — preverjanje virov

[Ključ DTK 25](topografski-znaki-za-dtk25-vektor.pdf) razlikuje znak reliefa na str. 2 od znakov geodetskih točk na str. 4. Nadmorska višina je pripis k ustreznemu znaku, ne samostojen dokaz, da gre za koto.

| Znak DTK 25 | Kandidat za vektorski vir | Kaj še preveriti pred prikazom |
| --- | --- | --- |
| Kota (str. 2) | Preverjena lega objekta ali ocena središča proste kote na lokalnem DTK 25; GURS DMR 1 m za višino tal na tej lokaciji | Ne premikamo znaka na najbližjo točko DTM. Enakost stare in nove številke ni pogoj. |
| Prelaz ali sedlo (str. 2) | GURS DTM, `VRSTA_TOC=4`, `Z_TOC`; dodatni kandidat DTK 50V | Preveriti lego in vrsto. Stara višina ni filter; ne obravnavati kot navadno koto. |
| Objekt z nadmorsko višino podnožja (str. 2) | Preverjena vektorska lega istega objekta (npr. kataster ali OSM); višina podnožja na isti lokaciji | Prednost ima znana referenčna točka ob podnožju. `H3` iz katastra je višina terena praviloma ob glavnem vhodu, zato preverimo mesto zajema. DMR poda višino tal, ne višine strehe ali geodetske oznake. |
| Trigonometrična točka (str. 4) | GURS DTM, `VRSTA_TOC=7`, `Z_TOC`; [zbirka geodetskih točk GURS](https://www.e-prostor.gov.si/podrocja/drzavni-koordinatni-sistem/zbirka-podatkov-drzavnih-geodetskih-tock/) | Kjer se vira prekrivata, prikažemo le en znak z eno višino in preverimo višinski datum. |
| Nivelmanska točka/reper ali cerkev kot trigonometrična točka (str. 4) | Zbirka geodetskih točk GURS ali [DTK 50V](https://podatki.gov.si/dataset/drzavna-topografska-karta-merila-1-50-000-vektorska) | Potreben je podatek o vrsti in višini geodetske točke. Cerkev sama po sebi ni trigonometer. Višina reperja je višina njegove oznake, ne višina tal. |

Za DTK 50V [redakcijski načrt](https://gis.si/wp-content/uploads/2022/04/P5_RN_DTK_VTK50_2016.pdf) loči točke `1000_t` in `4000_t` od višinskih napisov `4000_n` (`TEXT`). To je kandidat za že redigiran izbor, ne neposredna zamenjava za DTK 25. Pred uporabo preveriti povezavo napisa s točko ter aktualne atribute v izvozu iz JGP. Kode DTM za vzorec se ujemajo s skupinami znakov `702,002`, `702,004` in `702,007` v [ključu DTK 5](https://www.e-prostor.gov.si/fileadmin/Podrocja/DTS/Topografski_podatki/DTM/Karto_kljuc_DTK5.pdf); pri produkcijskem uvozu potrditi šifrant aktualnega izvoza.

## Lokalni vzorec

Dogovor za preverjanje: pri višinskem napisu, ki je nedvoumno vezan na znani objekt, ima njegova preverjena vektorska lokacija prednost pred lego simbola na stari karti. Pri prosti koti ocenimo središče pike na lokalnem georeferenciranem listu in na tej lokaciji odčitamo višino tal iz GURS DMR 1 m. Stara številka ni filter. Pri trigonometrskih in nivelmanskih točkah uporabimo lego in višino uradnega znamenja iz geodetskega vira; višine tal iz DMR ne uporabimo kot nadomestilo.

- Referenca: Geodetska uprava Republike Slovenije, stari raster DTK 25, sloj NPI, lista `112310A` (Bohinj) in `111210A` (Vršič), D96/TM. Raster je podlaga za kontrolo; iz njega nismo uvozili nobene geometrije.
- Vektor: Geodetska uprava Republike Slovenije, DTM – višinske točke, `DVIR` 2019–2020, [posnetek izvoza, arhiviran leta 2024](https://doi.org/10.5281/zenodo.11192340), ne aktualni izvoz JGP. Za višino v vzorcu uporabimo `Z_TOC`, ne višinske koordinate geometrije ali `Z_NAPIS`.
- Primerjava z najbližjimi zapisi vektorskega DTM (ločena kontrola): pri stari koti **631** je najbližja kota DTM približno **68 m** stran in ima `Z_TOC=633,2 m`. Pri stari koti **885** je zapis DTM z `Z_TOC=900 m` približno **23 m** stran, a je `VRSTA_TOC=8`, ne `2`; potrditi je treba pomen tipa 8, preden ga obravnavamo kot kandidat za koto. Najbližja kota tipa 2 je približno **232 m** stran. Razlog za odprto oznako ni razlika v višini. Trigonometrični točki **529** in **533** imata ustreznici približno 10 m stran (528,5 m in 532,6 m). Na Vršiču se položaj sedla ujema vizualno; raster navaja **1611 m**, DTM **1612 m**.
- Lokalni, neobjavljeni pregled: `tilemaker/tmp/kote-bohinj/visinske-tocke-vzorec.gpkg` (154 izvornih točk DTM v dveh oknih, EPSG:3794) ter `primerjava-bohinj-blizina.png` in `primerjava-vrsic.png` v isti mapi. Vzorec ni kartografski izbor za objavo. Aktivni slog, plastnice in obstoječi tajli ostajajo nespremenjeni.

### Odčitek višine na izbrani koordinati

Za prosti koti je uporabljen centroid črnih pikslov ločene pike na listu `NPI/112310A.TIF`, ne napis. Datoteka `112310A.TFW` preslika središča pikslov v EPSG:3794 (2,116667 m/piksel). Višino smo odčitali na tej koordinati prek `identify` v [GURS DMR 1 m / GeoHub](https://geohub.gov.si/image/rest/services/TEMELJNI_RASTRI/DMR1/ImageServer), s `pixelSize=1,1`. To je izpeljana višina tal; decimalke v tabeli niso zagotovljena natančnost. Pri koti 885 se vzorci za zamik enega piksla stare karte v štiri smeri gibljejo približno med 888 in 893 m.

| Napis na DTK 25 | E, N (D96/TM, m) | Širina, dolžina (WGS 84) | DMR 1 m |
| --- | --- | --- | --- |
| 631 | 411739,71; 126859,64 | 46.275734, 13.854799 | 629,44 m |
| 885 | 410894,18; 126244,47 | 46.270090, 13.843946 | 890,14 m |
| Sv. Duh (531) | 412486,30; 127155,70 | 46.278494, 13.864429 | 531,66 m |

Za cerkev Sv. Duha v Ribčevem Lazu ([EŠD 2299](http://giskd2s.situla.org/rkd/Opis.asp?Esd=2299)) je uporabljeno središče tlorisa [OpenStreetMap way 426944781](https://www.openstreetmap.org/way/426944781) (različica 5, 2026-08-18, geometrija označena z virom GURS), izračunano v D96/TM. To je približek reprezentativne lege objekta in odčitek višine tal, ne izmerjena višina pri vhodu, višina zvonika ali dokaz, da je cerkev trigonometrična točka. Koordinate iz lokalnega rastra so v tej fazi samo kontrolni odčitki; v OpenDTK ni dodan noben nov sloj.

## Sloj OpenDTK

`tilemaker/visinske-tocke.csv` je redakcijski seznam (ne izvorni državni izvleček): **16** ročno preverjenih prostih kot s treh listov, 15 v Bohinju (`112310A`, `112410A`) in ena pri Kopru (`284310A`). Pika je bila identificirana vizualno; koordinate so iz središča črnega simbola in TFW. Višine so odčitki GURS DMR 1 m prek GeoHub; datum stanja celic v metapodatkih storitve ni naveden. Ne klasificiramo drugih pik, napisov ali objektov s samodejnim prepoznavanjem in ne trdimo, da je pokrit celoten DTK 25. Dva preverjena trigonometra na istem seznamu sta zasilni vzorec, ne druga meritev.

Za državno pokritost trigonometrov se uporabi [GURS DTM – višinske točke](https://www.e-prostor.gov.si/podrocja/drzavni-topografski-sistem/topografski-podatki/), tip 7; za prelaze/sedla tip 4. Na voljo je preizkušen [arhiv izvoza na Zenodo](https://doi.org/10.5281/zenodo.11192340), izvoz arhiviral Filip Štamcar (2024). Arhiv vsebuje **8.456** zapisov tipa 7 in **222** tipa 4; pri tipu 4 imajo vsi `DVIR=2019-12-31`, pri tipu 7 je datum preverjen v izvozu. Uporabimo koordinati točke, `EL_DTM_ID`, `Z_TOC` in `DVIR`, izbiramo po `VRSTA_TOC`. Pri tipu 4 je `KOT=1` pri vseh zapisih, vendar katalog ne potrjuje pomena atributa; znaka zato ne vrtimo in ga rišemo nevtralno. Vir višine je `Z_TOC`, ne višinska koordinata ali `Z_NAPIS`. GURS navaja licenco [CC BY 4.0](https://www.e-prostor.gov.si/dostopi/javni-dostop/); izbor, pretvorba v WGS 84 in zaokrožitev napisa so OpenDTK. Prikaza ne enačimo s sedanjo uradno evidenco in ne sklepamo o višinskem datumu.

Generator združi ročno preverjen izbor in izbirni `tilemaker/tmp/trigonometri-dtm.geojson` (zgodovinsko ime ostaja združljivo, datoteka vsebuje obe vrsti). Pri istem `EL_DTM_ID` obdrži vektorsko geometrijo, višino in datum iz uvoza; stare napise hrani le za sledljivost. Objavi `visinske-tocke.geojson` ločeno od osnovnih tajlov. OSM imena in višine vrhov se berejo iz že izdelanega `mountain_peak` in ne spreminjajo geometrije višinskih točk. Vršič (ID 70) in Soriška planina (ID 183; 1278 m) sta preverjena kontrolna primera. Pri Soriški planini ne pripisujemo imena bližnjemu AMZS cestnemu objektu z višino 1277 m.
