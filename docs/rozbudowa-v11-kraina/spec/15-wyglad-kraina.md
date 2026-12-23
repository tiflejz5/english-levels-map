# Specyfikacja 15: wygląd „Kraina”

Wzór do naśladowania: `makieta/makieta.html` (otwórz w przeglądarce) i `makieta/podglad.png`. Makieta ma pierwszeństwo przed domysłami. Gdy opis i makieta się różnią, zapytaj.

## 1. Co zmieniamy i dlaczego

Przegląd wersji z 22.12.2026 (desktop 1024 px, telefon 375 px, oba motywy):

- Każdy ekran to ten sam granat albo krem, te same karty z cienką ramką i szeryfowy nagłówek. Szlak, Dziś, Statystyki i Pisanie wyglądają jak jeden szablon.
- Metafora podróży jest tylko w ikonach 24 px i warstwicach. Kraina po rozwinięciu to małe kółka na pustym tle.
- `DESIGN.md` sam to nakazuje: „chrom interfejsu jest neutralny”, „grywalizacja tylko przy kamieniach milowych”. **Te zasady świadomie zmieniamy** (sekcja 6).

## 2. Kierunek

**Plakat turystyczny i polski szlak.** Płaskie, warstwowe krajobrazy jak na sitodrukowych plakatach parków, pełne kolory zamiast ramek, a jako znak rozpoznawczy **oznaczenie szlaku pieszego: trzy poziome pasy, biały, kolor krainy, biały**.

Pora dnia biegnie razem z poziomem: A1 poranek, A2 południe, B1 złota godzina, B2 zmierzch, C1 ostatnie słońce, C2 noc.

Znak szlaku pojawia się w pięciu miejscach i nigdzie więcej, żeby się nie opatrzył:
1. przystanek na Szlaku (kwadrat 64 px, promień 14 px);
2. pasek postępu lekcji i sesji (odcinki w trzech pasach);
3. zaliczenie: środkowy pas **zamalowuje się** od lewej do prawej;
4. słupek w ilustracjach (już narysowany);
5. ikona aplikacji i ekran startowy PWA (etap 4).

## 3. Tokeny

Każda kraina ma cztery nowe kolory UI. Kontrasty policzone, tekst zwykły ≥ 4,5:1.

| Kraina | `--lvl-btn` | `--lvl-edge` | `--lvl-tint` | biały na btn | btn na tint |
| --- | --- | --- | --- | --- | --- |
| A1 | `#1c7438` | `#0f4d23` | `#e3f3dc` | 5,8 | 5,0 |
| A2 | `#1a5f88` | `#0e3f60` | `#dcf0fa` | 6,9 | 5,9 |
| B1 | `#6133a2` | `#3d2069` | `#efe4f8` | 8,4 | 6,8 |
| B2 | `#a02a5c` | `#5c1a45` | `#fde3e6` | 7,1 | 5,8 |
| C1 | `#a94a12` | `#6d2c0a` | `#ffecd0` | 5,7 | 4,9 |
| C2 | `#0b6b70` | `#06323b` | `#d8f1f0` | 6,3 | 5,3 |

- Żółty drogowskazu `--sign: #ffd34d` z tekstem `#14261f` (11:1): „tu jesteś”, aktywna zakładka, pułapka w lekcji. Nic więcej nie jest żółte.
- Tekst `--ink: #14261f`, drugorzędny `#4c5f56`. Tło stron bez krainy `#dfe7e1`, karty białe. **Krem znika** jako tło aplikacji.
- Ciemny motyw: te same sceny o zmroku (`krainy-tokens.css`, blok dark). Tło stron `#0d1a15`, karty `#16261f`, `--lvl-tint` to ciemny odcień krainy. Dobierz i sprawdź w `tools/kontrast.js`.
- Obecne `--lvl-xx`, `-soft`, `-ink` zostają tam, gdzie są używane (wykresy, plakietki).
- Moduły egzaminów zachowują własne kolory.

**Kroje** (`assets/fonts`, licencja OFL, polskie znaki sprawdzone, brak strzałki „→”, więc strzałki tylko jako ikony SVG):
- nagłówki, przyciski, liczby: **National Park** (krój wzorowany na frezowanych tablicach szlaków), grubość 650–750;
- tekst: **Atkinson Hyperlegible Next**, 17 px. Rozróżnia I, l i 1, co przy nauce języka ma znaczenie.
- Usuń Fraunces i Inter z preloadu i z `tools/zbuduj-zasoby.js`, przytnij nowe fonty tym samym narzędziem i popraw metryki fontu zastępczego (`fonty-po-starcie`).

**Kształt:** karty bez ramek i bez cienia, oddziela je kolor tła. Promień 14 px. Przycisk główny w kolorze krainy ma krawędź 5 px (`box-shadow: 0 5px 0 var(--lvl-edge)`) i po wciśnięciu opada o 4 px. Poza krainą przycisk jest atramentowy.

## 4. Grafiki w paczce

| Plik | Użycie |
| --- | --- |
| `assets/krainy/scena-XX.svg` | nagłówek krainy na Szlaku, strona poziomu, ekran końca odcinka, pocztówka |
| `assets/wzory/wzor-XX.svg` | kafelek 120 px, maska podłoża w kolorze `--sc-detal`, krycie 0,38 |
| `assets/stemple/stempel-XX.svg` | stempel krainy, `currentColor` |
| `assets/krainy-tokens.css` | kolory scen, jasne i ciemne, klasa `.kraina-a1` … `.kraina-c2` |

- Sceny wstawiaj **inline** (kolory to zmienne CSS), przez `DOMParser` z własnego pliku. Scena B1 ma `clipPath` z id, więc przy kilku kopiach na stronie dodaj przyrostek do id.
- Maska z pliku jest blokowana przy `file://` (wiesz to z sekcji 3 DESIGN.md), więc wzory jako `data:`.
- Sceny ładuj leniwie: tylko rozwinięta kraina ma pełną scenę.

## 5. Ekrany

### 5.1 Szlak (najważniejszy)

- Kraina to **pełna szerokość kolumny**: scena 210 px (desktop 300 px) z nazwą krainy, pod nią podłoże w `--sc-grunt` ze wzorem. Koniec małych kółek na pustym tle.
- Droga: jedna wijąca się ścieżka (obrys 30 px `--lvl-edge`, wypełnienie 22 px w kolorze piasku). Przebyta część ma kropki w kolorze krainy.
- Węzły: przystanek = znak szlaku (niezaliczony ma szary środek, zaliczony pomalowany z ptaszkiem). Bieżący 78 px z żółtą obwódką i drogowskazem „Idziemy dalej”. Powtórka = namiot. Koniec krainy = biały okrąg z kolorową kropką (tak oznacza się koniec szlaku). Egzamin = drogowskaz w bok.
- Zwinięta kraina: pasek sceny 96 px z nazwą i „3 z 22”. Pominięta testem: scena w 60% nasycenia i napis „Znasz to z testu”. **Nie pokazuj przy niej „0 z 22 (0%)”**, bo wygląda jak porażka.
- Wejście na `#/szlak`: bieżący przystanek w połowie ekranu, a nad nim widoczna cała nazwa krainy. Dziś strona ląduje na uciętym nagłówku poprzedniej krainy.
- Na desktopie obok drogi (od 1000 px) stoi kolumna z odcinkiem, celem tygodnia i ostatnim stemplem. Droga nie jest rozciągana.
- W DOM dalej `ol` z przyciskami i stanem w tekście.

### 5.2 Dziś

Jedna duża scena bieżącej krainy z powitaniem i **jednym** przyciskiem („Zaimki · 4 min”). Pod nią plan dnia, potem cel tygodnia. Mapa sześciu krain przenosi się na stronę główną i do Paszportu. Pytanie o minuty dziennie pojawia się raz przy starcie, później tylko jako „Zmień”.

### 5.3 Strona poziomu, temat, fiszki, statystyki

- Strona poziomu: scena w nagłówku, lista na białym tle. Pierścień „0%” zastępuje zdanie „30 umiejętności do zebrania”, dopóki wynik to 0.
- Fiszka: tło `--lvl-tint` talii, karta biała bez ramki, treść wyśrodkowana w pionie i większa (24–28 px).
- Statystyki: zamiast siedmiu równych kafli jedno zdanie z najważniejszym wnioskiem i wykres. Kafle „za mało danych” ukryte.
- W sesji (lekcja, zadania, fiszki) znika panel boczny i stopka. Zostaje krzyżyk i pasek.

## 6. DESIGN.md

Przepisz sekcje 1, 2.1, 2.2, 2.5, 3 (karta, przycisk), 3.2a, 3.3 i 3.19 zgodnie z tą specyfikacją. Usuń zasady, które jej przeczą. Dopisz listę zakazów:

- bez kart w kartach, bez cienkich ramek wokół wszystkiego;
- bez tej samej siatki trzech kafli z ikoną na kolejnych ekranach;
- bez gradientów fioletowo-niebieskich, poświat i rozmytych plam;
- bez etykiet wersalikami nad każdym nagłówkiem;
- bez emoji i symboli ✓ ✗ → jako ikon;
- bez półpauz łączących dwa zdania w tekstach interfejsu.

## 7. Odbiór

- [ ] Szlak, Dziś, temat, sesja i strona poziomu zgodne z makietą w obu motywach (1280, 768, 375, 360 px).
- [ ] Sześć krain da się rozpoznać na zrzucie bez czytania nazwy.
- [ ] `tools/kontrast.js` przechodzi z nowymi parami. Stan nigdy nie jest samym kolorem.
- [ ] LCP na Szlaku nie gorszy niż przed zmianą o więcej niż 10% (podaj oba pomiary).
- [ ] `prefers-reduced-motion`: bez malowania pasa i ruchu, od razu stan końcowy.
