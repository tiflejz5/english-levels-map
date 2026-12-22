# Specyfikacja 16: lekcja w krokach

## 1. Problem

Przystanek otwiera dziś całą podstronę. „Present Simple” ma na telefonie 5133 px, czyli ponad sześć ekranów, a przycisk „Sprawdź się” jest na samym dole. Uczeń najpierw długo czyta, potem dostaje cztery pytania i kończy. Pomyłka nie wraca w tej samej lekcji.

## 2. Przebieg (4–6 minut)

`#/szlak/a1-03`, pełny ekran, pasek kroków u góry, jeden przycisk na dole.

1. **Zgadnij** (1 pytanie, nie liczy się): pierwsze pytanie quizu przed teorią. Tekst: „Jeszcze tego nie było. Strzelaj.” Po odpowiedzi od razu wyjaśnienie.
2. **Zasada** (1–3 karty): najważniejsza reguła i dwa przykłady na karcie. Bez przewijania na 375 × 667 px albo z minimalnym.
3. **Pułapka** (1 karta): pierwszy wpis z „Typowe błędy Polaków”.
4. **Sprawdzam się** (4 pytania): pozostałe pytania quizu i pytanie z kroku 1 zadane ponownie.
5. **Z wcześniejszej drogi** (1 pytanie): losowe z zaliczonego przystanku tej samej krainy, z pierwszeństwem dawno niewidzianych. Nie wpływa na zaliczenie. Pomijane, gdy brak źródeł.
6. **Poprawka**: każde pytanie z błędem wraca na końcu, aż padnie dobra odpowiedź, najwyżej 2 razy. **Do zaliczenia (3 z 4) liczy się pierwsza próba.** Wpis do dziennika błędów jak dotąd, bez dubli za powtórkę.
7. **Koniec przystanku** (spec 17, sekcja 2).

Przerwana lekcja zapamiętuje krok do końca dnia (`sessionStorage`).

## 3. Skąd treść kart

Z istniejących plików Markdown, bez ich zmiany. Czysta funkcja `lessonCards(ast)` z testami korzysta z rozpoznawania nagłówków w `js/callouts.js`:

| Sekcja | Karta |
| --- | --- |
| „Kiedy używamy”, „Kluczowe zwroty”, „Kluczowe myśli” | Zasada: do 4 punktów, reszta na kolejnej karcie |
| „Budowa” (tabela) | Zasada: do 6 wierszy, tabela przewijana w ramce |
| „Przykłady”, „Przykładowy dialog” | 2–3 pary angielski i polski |
| „Typowe błędy Polaków” | Pułapka |

Pozostałe sekcje pomija. Na każdej karcie link **„Cała lekcja”** otwiera pełną podstronę, która zostaje bez zmian i dalej jest w wyszukiwarce. Gdy podstrona nie ma pasujących sekcji, krok 2 pokazuje jej wstęp i ten link. Wypisz w podsumowaniu wszystkie takie strony.

## 4. Przystanki bez quizu

Quizy mają dziś A1, A2 i B1 (64 przystanki). **B2, C1 i C2 nie mają żadnego (54 przystanki).** Do czasu dodania quizów krok 4 korzysta kolejno z: zestawu `set`, sekcji „Ćwiczenie” z podstrony z samooceną („Wyszło mi” / „Jeszcze nie”). Samoocena „Wyszło mi” zalicza przystanek z `via: "self"`. Nie zmieniaj znaczenia istniejących wartości `via`. Nowe quizy to później tylko pliki, bez zmian w kodzie.

## 5. Odbiór

- [ ] Lekcja A1 od wejścia do końca bez przewijania na 375 × 667 px (dopuszczalne na kartach z tabelą).
- [ ] Błędne pytanie wraca i nie zmienia wyniku pierwszej próby (test).
- [ ] Klawiatura jak w obecnych zadaniach, fokus po zmianie kroku na nagłówku karty.
- [ ] Stare odnośniki do podstron i quizów działają.
