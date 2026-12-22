# Prompty do Claude Code: paczka v11 „Kraina”

Rozpakuj `rozbudowa-v11-kraina.zip` do `docs/rozbudowa-v11-kraina/` i obejrzyj `makieta/podglad.png`. Wklejaj po kolei. „OK” pisz dopiero po obejrzeniu zrzutów.

## PROMPT 1: wygląd

```
Zmieniamy wygląd aplikacji na kierunek „Kraina”. Przeczytaj docs/rozbudowa-v11-kraina/00-CZYTAJ-TO.md i spec/15-wyglad-kraina.md, otwórz makieta/makieta.html w przeglądarce i zrób jej zrzut na 1720 px. To jest wzór: trzymaj się go, a nie dotychczasowych zasad z DESIGN.md. Specyfikacja świadomie zmienia część tych zasad.

Zasady: nowa gałąź feature/v11-kraina od main, commit na krok. Nie zmieniaj kluczy ani formatów localStorage, logiki nauki ani treści. Bez zewnętrznych CDN. Grafiki i fonty kopiuj z paczki, nie rysuj od nowa.

1. Zapisz zrzuty „przed” (Szlak, Dziś, temat, sesja zadania, fiszka, poziom, statystyki; 1280 i 375 px, oba motywy) oraz LCP na Szlaku.
2. Fonty i tokeny (sekcja 3): National Park i Atkinson Hyperlegible Next zamiast Fraunces i Inter, przycięte narzędziem repo, metryki fontu zastępczego, tokeny krain, żółty drogowskazu, tła w obu motywach. Nowe pary w tools/kontrast.js.
3. Grafiki (sekcja 4): sceny inline z kolorami ze zmiennych, wzory jako data:, stemple. Generowane pliki .js tak jak reszta zasobów, ładowanie leniwe.
4. Szlak (5.1). To najważniejszy ekran. Po nim zrób zrzut, porównaj obok makiety i popraw różnice, zanim przejdziesz dalej.
5. Dziś (5.2), potem strona poziomu, temat, fiszki, statystyki i pełnoekranowa sesja (5.3).
6. Pozostałe ekrany (strona główna, Ćwiczenia, Lab czasów, Pisanie, nauczyciel, menu profilu): nowe fonty, kolory, karty bez ramek. Moduły egzaminów zachowują własne barwy.
7. Przepisz DESIGN.md według sekcji 6, razem z listą zakazów.
8. Przejrzyj własne zrzuty krytycznie: gdzie nadal widać siatkę jednakowych kart, cienkie ramki albo puste tło? Popraw i napisz, co poprawiłeś.

Na końcu: build, validate, testy, kontrast, zrzuty „przed” i „po” obok siebie, LCP przed i po. POCZEKAJ NA MOJE "OK". Bez merge i push.
```

## PROMPT 2: lekcja w krokach

```
Kontynuuj na gałęzi feature/v11-kraina. Przeczytaj docs/rozbudowa-v11-kraina/spec/16-lekcja-w-krokach.md i obejrzyj ekran „Lekcja w krokach” w makiecie.

1. Czyste funkcje z testami: lessonCards(ast) z podstron Markdown, kolejka pytań (zgadywanka, 4 pytania, pytanie z wcześniejszej drogi, poprawka błędów), zaliczenie liczone z pierwszej próby.
2. Widok lekcji #/szlak/<id> według sekcji 2, na istniejącym silniku zadań. Wejście z węzła Szlaku, z Dziś i z paska na stronie tematu. Pełna podstrona zostaje pod linkiem „Cała lekcja”.
3. Przystanki bez quizu (B2, C1, C2) według sekcji 4.
4. Uruchom lessonCards na wszystkich podstronach i wypisz te, z których nie dało się zrobić kart, oraz karty, które nie mieszczą się na 375 × 667 px.
5. Przejdź sam pięć lekcji (A1, A2, B1, C1 i jedną z tabelą), w każdej popełnij jeden błąd i sprawdź, że pytanie wraca, a wynik i dziennik błędów są poprawne.

Na końcu: build, validate, testy, zrzuty każdego kroku (375 px i 1280 px, oba motywy). POCZEKAJ NA MOJE "OK". Bez merge i push.
```

## PROMPT 3: nagrody i powroty

```
Kontynuuj na gałęzi feature/v11-kraina. Przeczytaj docs/rozbudowa-v11-kraina/spec/17-motywacja.md i obejrzyj ekrany „Koniec odcinka” i „Paszport” w makiecie.

1. Czyste funkcje z testami (sekcja 10): stemple z danych Szlaku, blaknięcie, seria z dwoma dniami odpoczynku, cel tygodnia, powrót po przerwie. Czas zawsze jako parametr.
2. Magazyny elm.<id>.paszport, .wyprawa i .kapsula z version, w eksporcie, imporcie, resecie i usuwaniu profilu.
3. Trzy wielkości nagrody (sekcja 2). Nagroda zapisuje się przed animacją. Wyłącz stare celebracje wskazane w specyfikacji.
4. Paszport (3) z odświeżaniem stempli (4) i jednorazowym nadaniem stempli za dotychczasowy postęp.
5. Seria (5), wyprawa tygodnia z pocztówką PNG (6), powrót po przerwie (7), kapsuła czasu (8), dźwięk domyślnie wyłączony (9).
6. Uzupełnij politykę prywatności o nowe dane w przeglądarce.
7. Przeklikaj z podstawionym czasem trzy scenariusze i opisz, co widzi uczeń: codzienna nauka przez 10 dni, nauka co drugi dzień przez 2 tygodnie, powrót po 3 tygodniach.

Na końcu: build, validate, testy, zrzuty (koniec przystanku, odcinka i krainy, paszport, wyprawa, pocztówka, powrót, kapsuła; 375 i 1280 px, oba motywy). POCZEKAJ NA MOJE "OK". Bez merge i push.
```

## PROMPT 4: kontrola, ikona, publikacja

```
Kontynuuj na gałęzi feature/v11-kraina.

1. Nowa ikona aplikacji i favicon ze znakiem szlaku (biały, zielony A1, biały) na ciemnozielonym tle, wersje 192, 512, maskable i 180. Kolory manifestu i obrazek podglądu linku (1200 × 630) ze sceną Polany.
2. Pełne przejście jako nowa osoba: strona główna, profil, test poziomu, pierwsza lekcja, pierwszy stempel. Zapisz każde miejsce, w którym nie wiadomo, co kliknąć, i popraw je.
3. QA: klawiatura, czytnik ekranu na Szlaku i w lekcji, AA w obu motywach, 1280, 768, 375, 360 i 320 px, prefers-reduced-motion, offline, aktualizacja service workera, import starego eksportu, reset. Bez regresji: egzaminy, fiszki, Lab czasów, zadania od nauczyciela.
4. Usuń nieużywane fonty, style i grafiki. Podaj wagę pierwszego wejścia przed i po.
5. Sprawdź adres kontaktowy w stopce, polityce prywatności i LICENSE i wypisz go, żebym potwierdził, że jest poprawny.

Na końcu krótka lista zmian i zrzuty. POCZEKAJ NA MOJE "OK". DOPIERO PO MOIM "OK": merge do main i git push, sprawdź, że GitHub Pages się zbudowało i że nowa wersja działa na opublikowanej stronie.
```
