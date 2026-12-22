# Specyfikacja 17: nagrody i powroty

## 1. Zasady

- **Nagroda mówi, co uczeń już umie.** Każda jest za naukę albo pamiętanie, nigdy za samo otwarcie aplikacji.
- **Bez kar:** żadnych serc, energii, odejmowania, rankingów, straszenia utratą serii i odliczania.
- **Zawsze jest wyjście.** Obok „Dalej” stoi „Na dziś wystarczy”.
- Teksty krótkie i konkretne. Bez „Świetna robota!” i wykrzykników w seriach.

## 2. Trzy wielkości nagrody

| Kiedy | Co widać | Czas |
| --- | --- | --- |
| Przystanek | środkowy pas znaku zamalowuje się, zdanie „Umiesz już: *She knows him.*”, wynik, „Dalej: … · 4 min” | do 1,2 s |
| Odcinek (24) | pełna scena krainy, **stempel** opada z obrotem i lekkim odbiciem, podsumowanie odcinka | do 1,8 s |
| Kraina (6) | scena na cały ekran, słońce zachodzi i widać następną krainę, pocztówka do pobrania | do 3 s |

Zdanie „Umiesz już” bierz z pierwszego przykładu przystanku (kolumna angielska). Animacje da się przeskoczyć dotknięciem. Dotychczasowe celebracje za liczbę „Umiem” (10, 25, 50, 100) i poziom 25/50/75% wyłącz, bo nakładałyby się na nowe. Zapisów w `elm_celebrated_v1` nie usuwaj.

## 3. Paszport (`#/paszport`)

- Strona na krainę: stemple odcinków, stempel krainy po teście końcowym, stemple egzaminów po ukończeniu wszystkich zestawów modułu. Puste miejsca widać jako jasny odcisk.
- Na górze „N stempli · M dni na szlaku” (dni łącznie, ta liczba nigdy nie maleje).
- Drugi widok: pocztówki. Pozycja w dolnym pasku na telefonie zamiast „Ćwiczenia” (Ćwiczenia przechodzą do „Więcej”), na desktopie w panelu.
- Stempel przyznaje czysta funkcja z danych Szlaku. Profil z dotychczasowym postępem dostaje stemple przy pierwszym uruchomieniu bez animacji, z jednym komunikatem „W paszporcie czeka N stempli”.

## 4. Blaknące stemple

Paszport pokazuje, co uczeń **nadal pamięta**, a nie tylko co kiedyś kliknął.

- Odcinek ma `strength` (0–4) i `lastAt`. Stempel jest wyraźny przez odpowiednio 3, 7, 21, 60 i 120 dni, potem blaknie (krycie 45% i tekst „blaknie”).
- „Odśwież stempel”: 6 pytań z odcinka wymieszanych między przystankami, około 2 minuty. Od 4 dobrych: kolor wraca i `strength + 1`. Poniżej: kolor wraca, `strength` bez zmian, błędy trafiają do dziennika.
- **Stempla nie da się stracić.** Najwyżej jedna propozycja odświeżenia dziennie, w planie na Dziś.
- Krainy pominięte testem nie blakną i nie mają pustych miejsc. Mają przycisk „Zdobądź stempel testem końcowym”.

## 5. Seria, która wybacza

- Dwa dni przerwy w tygodniu kalendarzowym (pn–nd) nie przerywają serii. Nie zwiększają jej też. Liczone czystą funkcją z istniejącej aktywności, bez zmiany jej formatu.
- Na Dziś tydzień to siedem śladów butów. Dzień wolny ma namiot i podpis „odpoczynek”.
- Po przerwaniu: „Razem 23 dni na szlaku”, bez wzmianki o utracie.

## 6. Wyprawa tygodnia

W poniedziałek (albo przy pierwszym wejściu w tygodniu) uczeń wybiera: **Spacer** (2 przystanki, 2 sesje powtórek), **Wycieczka** (4 i 3) albo **Wyprawa** (6 i 5). Domyślna wynika z planu minut dziennie. Postęp widać na Dziś i obok Szlaku. Ukończona daje **pocztówkę tygodnia**: scena krainy, data, trzy zdania, których uczeń się nauczył. Nieukończona znika bez komentarza. Dane: `elm.<id>.wyprawa`.

**Pobierz pocztówkę** zapisuje PNG 1080 × 1350 (canvas, wszystko lokalnie) z nazwą aplikacji i adresem. Imię profilu tylko po zaznaczeniu.

## 7. Powrót po przerwie

Po 4 lub więcej dniach bez nauki Dziś pokazuje jeden kafel: „Dobrze Cię widzieć. Rozgrzewka: 5 pytań z tego, co już znasz.” Zaległe powtórki są porcjowane do 15 dziennie, a reszta czeka bez licznika. Terminów fiszek nie zmieniaj.

## 8. Kapsuła czasu

Na starcie krainy: „Napisz 3 zdania o swoim dniu. Otworzysz je na końcu Polany.” Temat zależy od krainy (A1 mój dzień, A2 ostatni weekend, B1 moje plany, B2 opinia o pracy zdalnej, C1 list do siebie za rok, C2 recenzja ulubionej książki). Można pominąć. Po teście końcowym uczeń pisze na ten sam temat i widzi oba teksty obok siebie. Bez oceny i bez wysyłania. Dane: `elm.<id>.kapsula`, do 1500 znaków, wyświetlane wyłącznie jako tekst.

## 9. Dźwięk

Trzy krótkie dźwięki (dobrze, zamalowanie, stempel) z WebAudio, bez plików. **Domyślnie wyłączone**, przełącznik w sesji i w menu profilu.

## 10. Dane i odbiór

Nowe klucze `elm.<id>.paszport`, `elm.<id>.wyprawa`, `elm.<id>.kapsula`: `version: 1`, try/catch, eksport, import, reset, usuwanie profilu. Uzupełnij o nie tekst polityki prywatności (nadal tylko przeglądarka).

- [ ] Testy czystych funkcji: stemple, blaknięcie (granice dni, zmiana czasu), seria z odpoczynkiem (przełom roku), cel tygodnia, powrót po przerwie.
- [ ] Stary eksport importuje się bez błędu. Profil z postępem dostaje stemple jednorazowo.
- [ ] Zamknięcie karty w trakcie animacji nie gubi nagrody.
