# Instrukcja dla nauczyciela

## 1. Jak otworzyć stronę

1. Otwórz folder `english-levels-map`.
2. Kliknij dwukrotnie plik **`index.html`**. Strona otworzy się w domyślnej przeglądarce. Internet ani żaden program nie są potrzebne.

Najlepiej działają aktualne wersje przeglądarek Chrome, Edge, Firefox i Safari. Strona działa na komputerze, tablecie i telefonie.

### Lista bazowa „Niezbędnik do rozmowy”

Przy pierwszym otwarciu strona ma już wczytaną listę umiejętności dla wszystkich poziomów. Lista nie jest edytowana w aplikacji (zmiany wprowadza się w plikach strony, patrz README).

Do tej listy wraca opcja **Dane → Resetuj dane…** w menu profilu.

Lista ma trzy kategorie:
- **Gramatyka i czasy**: punkty z bloków „Czasy” i „Gramatyka”,
- **Funkcje komunikacyjne**,
- **Słownictwo**: zasób słów oraz każdy obszar tematyczny jako osobny punkt.

„Cel” i nazwa każdego poziomu (np. „Początkujący”) trafiają do opisu poziomu.

## 2. Jak zbudowana jest strona

- **Strona główna** (po otwarciu strony albo po kliknięciu „English Levels Map” w lewym górnym rogu): opis, tabela poziomów z linkami i orientacyjny czas nauki.
- **Strona poziomu** (np. `#/a1`): lista umiejętności, a pod nią **podsumowanie poziomu**.
- **Lewy pasek:** poziomy A1–C2. Przy każdym poziomie jest pasek postępu i licznik „X / Y umiem” dla aktualnie wybranej kategorii.
- **Prawy górny róg:** przycisk **motywu** (Automatycznie / Jasny / Ciemny) i **menu profilu**: wybór osoby lub grupy, której postęp śledzisz, oraz sekcja **Dane** (kopie zapasowe).
- **Prawa część:** wybrany poziom, czyli opis, kategorie, **Essentials** (lista umiejętności z polem „Umiem”) i **podsumowanie poziomu**.

Na stronie zaznacza się „Umiem” i odkrywa odpowiedzi do ćwiczeń. Na telefonie i tablecie lewy pasek otwierasz przyciskiem **☰ Menu**.

### Podstrony z wyjaśnieniami (Niezbędnik)
Przy punktach, które mają podstronę, tekst jest linkiem ze strzałką **›** (wszystkie poziomy A1–C2). Po kliknięciu otwiera się podstrona z zasadą, tabelami, przykładami, typowymi błędami i ćwiczeniem.
- **← Wróć do listy** przenosi z powrotem do tego samego miejsca na liście. Działa też przycisk Wstecz w przeglądarce.
- Przełącznik **Umiem** na podstronie to ten sam stan co na liście, dla wybranego profilu.
- **Pokaż odpowiedzi** odkrywa odpowiedzi do ćwiczenia.
- Treść podstron pochodzi z plików `.md` w folderze `niezbednik/` i nie jest edytowana w aplikacji. Opis dodawania kolejnych poziomów jest w README.

### Profile
Przy pierwszym otwarciu strona nie ma żadnych profili. **Zacznij naukę** na stronie głównej zadaje cztery krótkie pytania (nazwa, cel, poziom, minuty dziennie; każde można pominąć), zakłada profil i otwiera pierwszą lekcję. Przy pracy z klasą szybciej dodać same profile w menu profilu. Każdy profil ma **własne zaznaczenia „Umiem”**. Treść jest wspólna dla wszystkich profili. Profile i postęp zapisują się tylko w tej przeglądarce.
- Kliknij przycisk profilu w prawym górnym rogu i wybierz profil z listy. Przy każdym widać, ile punktów ma zaznaczonych.
- Paski postępu i liczniki zawsze pokazują postęp **wybranego** profilu.
- W tym samym menu możesz dodać profil (**+ Dodaj profil**, Enter zatwierdza, Esc anuluje), zmienić jego nazwę (**✎**) albo go usunąć (**✕**, razem z jego postępem, po potwierdzeniu). Nazwa może mieć do 30 znaków i nie może się powtarzać. Po usunięciu ostatniego profilu znowu pojawia się ekran powitalny.

### Motyw
Przycisk obok menu profilu przełącza po kolei: **Automatycznie** (jak w systemie) → **Jasny** → **Ciemny**. Wybór obowiązuje na tym urządzeniu dla wszystkich profili.

### Certyfikat C1
W pasku bocznym, pod poziomami, jest zakładka **Certyfikat C1** do przygotowania do egzaminu C1 Advanced. Na telefonie otwierasz ją przyciskiem **☰ Menu**. Zakładka ma kilka sekcji:
- **Start:** przegląd egzaminu z polem **Data egzaminu** i odliczaniem dni oraz plan powtórki.
- **Reading & Use of English, Writing, Listening, Speaking:** strategie, pułapki i zwroty do każdej części.
- **Ćwiczenia Use of English:** 19 zestawów, które sprawdzają się same (**Sprawdź**, **Pokaż odpowiedzi**, **Spróbuj ponownie**). W Part 4 punkty liczą się jak na egzaminie, a najlepszy wynik każdego zestawu widać w menu.
- **Trening Writing:** polecenie, licznik słów, timer 45 minut jak w wersji komputerowej i pole bez sprawdzania pisowni. Szkic zapisuje się sam, a po kliknięciu **Skończyłem** pojawia się checklista egzaminatora.
- **Trening Speaking:** karty Part 2 i Part 3 z timerami. Możesz się też nagrać: nagranie zostaje tylko w przeglądarce.
- **Dzień egzaminu:** lista rzeczy do odhaczenia.

Na podstronach poziomów, które często wracają na egzaminie, pojawia się ramka **Na egzaminie C1** z linkami do ćwiczeń.

## 3. Zadania dla uczniów

Zadajesz pracę z materiałów aplikacji i zbierasz wyniki bez zakładania kont. Całe zadanie jest zapisane w linku, a wynik w kodzie, który uczeń wysyła Ci w wiadomości.

> **Nie wystawiaj ocen na podstawie tych wyników.** Aplikacja nie ma serwera, więc uczeń może podrobić kod albo podać cudzy. Wyniki pokazują, nad czym warto popracować na lekcji.

### Jak utworzyć zadanie
Twórz zadania na opublikowanej stronie w internecie (rozdział 7). Link utworzony na stronie uruchomionej lokalnie pod adresem `localhost` otworzy się tylko na Twoim komputerze.

1. Kliknij przycisk profilu w prawym górnym rogu i wybierz **Dla nauczyciela**. Profil nie jest do tego potrzebny.
2. Wpisz **tytuł**. Jest częścią linku, więc nie podawaj w nim danych uczniów.
3. Jeśli chcesz, ustaw **termin** i **próg zaliczenia** w procentach. Próg dotyczy każdego zestawu, quizu i talii osobno, a liczy się najlepszy wynik ucznia.
4. Znajdź materiały wyszukiwarką albo filtrami i kliknij je, żeby dodać. Zadanie może mieć do 20 elementów: lekcje, zestawy, Use of English, quizy i talie fiszek.
5. Strzałkami ustaw kolejność.
6. Kliknij **Skopiuj link** i wyślij go klasie albo pokaż **kod QR** (kliknięcie go powiększa).

**Zobacz jako uczeń** otwiera podgląd. Postęp w podglądzie nie zapisuje się w Twoim profilu.

Zachowaj link, jeśli chcesz wrócić do zadania. Aplikacja nie przechowuje listy Twoich zadań. Żeby coś zmienić, wklej link w części **Zmień zadanie, które już masz**. Po zmianie powstaje nowy link, a wyniki ze starego trafią do osobnej tabeli.

### Co widzi uczeń
- Po otwarciu linku: listę kroków, termin, próg i swój postęp.
- Z profilem postęp się zapisuje, a zadanie pojawia się na stronie **Dziś**. Wszystkie zadania są w menu profilu → **Zadania od nauczyciela**.
- Bez profilu też można pracować, ale postęp znika po zamknięciu albo odświeżeniu strony. Przycisk **Zapisz w profilu** go zachowuje.
- Lekcję uczeń sam oznacza jako przeczytaną. Pozostałe kroki sprawdza aplikacja.
- Talia ma do 20 kart w jednej próbie. Kolejne próby zaczynają od kart, których jeszcze nie było.

### Jak uczeń oddaje zadanie
1. Na dole strony zadania wpisuje **pseudonim**. Ustalcie go wcześniej, na przykład numer z dziennika albo wymyślone słowo, bez imienia i nazwiska.
2. Klika **Skopiuj wynik dla nauczyciela**.
3. Wkleja skopiowany tekst w wiadomości do Ciebie. Musi wysłać go w całości, razem z kodem zaczynającym się od `W1.`

Można oddać niedokończone zadanie i oddawać je ponownie po kolejnych próbach.

### Jak zebrać wyniki
1. Wejdź w **Dla nauczyciela → Wyniki klasy**.
2. Wklej wiadomości od uczniów, najlepiej wszystkie naraz (do 200 kodów). Aplikacja sama znajdzie kody w tekście.
3. Kliknij **Pokaż wyniki**. Zobaczysz:
   - tabelę klasy: zrobione kroki, średni wynik, liczbę prób, dzień ostatniej pracy i wynik każdego kroku,
   - tematy z największą liczbą błędów,
   - najtrudniejsze pytania.
4. **Pobierz CSV** zapisuje tabelę do pliku, który otworzysz w Excelu lub Arkuszach Google.

Wyniki znikają po zamknięciu strony. Kody z różnych zadań trafiają do osobnych tabel. Gdy ten sam pseudonim pojawia się dwa razy, tabela pokazuje oba wyniki i to zaznacza.

### Tryb lekcji (rzutnik)
Przycisk **Tryb lekcji** pokazuje zadanie na cały ekran, dużym tekstem, po jednym pytaniu lub fragmencie lekcji. Nic nie zapisuje się w profilu.

| Klawisz | Co robi |
|---|---|
| **Spacja**, **Enter** albo **Page Down** | odsłania odpowiedź, a potem przechodzi dalej (działa też większość pilotów do prezentacji) |
| **→** | dalej bez odsłaniania |
| **←** albo **Page Up** | wstecz |
| **+** i **−** | większy i mniejszy tekst |
| **F** | pełny ekran |
| **Esc** | zamyka pełny ekran, a naciśnięty ponownie kończy lekcję |

Klikając tytuł na pierwszym slajdzie, przejdziesz od razu do wybranej części.

### Gdy coś nie działa
- **„Kod jest uszkodzony albo skopiowany tylko w części”:** uczeń nie skopiował całości. Poproś o ponowne skopiowanie wyniku.
- **„Ten element nie istnieje w tej wersji aplikacji”:** materiał usunięto albo uczeń ma starą wersję strony. Niech ją odświeży. Taki krok nie liczy się do postępu.
- **„Ten kod pochodzi z innej wersji aplikacji”:** odśwież stronę i spróbuj ponownie.

## 4. Kopie zapasowe (menu profilu → Dane)

> **Dane zapisują się tylko w tej przeglądarce na tym urządzeniu.** Wyczyszczenie danych przeglądarki, inna przeglądarka albo inny komputer oznaczają brak profili i postępu. Dlatego **rób eksport co jakiś czas**.

| Opcja | Co robi |
|---|---|
| **Eksportuj dane** | pobiera jeden plik `english-levels-dane-RRRR-MM-DD.json` z listą oraz wszystkimi profilami i ich zaznaczeniami „Umiem” oraz danymi zakładki „Certyfikat C1” (data egzaminu, wyniki, szkice) |
| **Importuj dane…** | wczytuje taki plik (także starsze pliki treści lub postępu). Najpierw pokazuje, co zawiera, i prosi o potwierdzenie. |
| **Resetuj dane…** | usuwa profile i postęp, przywraca listę bazową (wymaga dwóch potwierdzeń). Dane zakładki Certyfikat C1 zostają. |

Przechowuj pliki kopii w bezpiecznym miejscu, np. na dysku w chmurze albo na pendrivie.

## 5. Przenoszenie danych na inny komputer lub do innej przeglądarki

1. Na starym komputerze: menu profilu → **Dane → Eksportuj dane**.
2. Skopiuj plik `.json` na nowy komputer.
3. Na nowym komputerze otwórz stronę i wybierz menu profilu → **Dane → Importuj dane…**.

Profile i postęp są zapisane w przeglądarce, w której je zaznaczasz. Jeśli uczniowie korzystają z własnych komputerów, każdy ma u siebie osobny zestaw profili.

## 6. Gdy coś pójdzie nie tak

- Jeśli zapisane dane są uszkodzone, strona pokaże komunikat z przyciskiem importu kopii. Wybierz ostatni plik eksportu.
- Jeśli pojawi się ostrzeżenie, że pamięć przeglądarki jest niedostępna (np. w trybie prywatnym), zmiany nie będą zapisywane. Otwórz stronę w zwykłym oknie przeglądarki.

## 7. Publikacja na GitHub Pages

Dzięki temu strona będzie dostępna pod adresem internetowym, np. `https://twoja-nazwa.github.io/english-levels-map/`.

### Krok 1: konto i Git
1. Załóż darmowe konto na <https://github.com>.
2. Zainstaluj Git: <https://git-scm.com/downloads>.

### Krok 2: repozytorium lokalne
W tym projekcie repozytorium jest już zainicjowane, a pierwszy commit już istnieje. Gdybyś zaczynać od zera, otwórz terminal w folderze `english-levels-map` i wpisz:

```bash
git init
git add .
git commit -m "Pierwsza wersja"
```

### Krok 3: repozytorium na GitHubie
1. Na GitHubie kliknij **New repository**.
2. Nazwa: `english-levels-map`. Widoczność: **Public** (darmowe GitHub Pages wymaga publicznego repozytorium).
3. **Nie** zaznaczaj „Add a README”. Kliknij **Create repository**.

### Krok 4: wysłanie plików
W terminalu, w folderze projektu (zamień `TWOJA-NAZWA` na swoją nazwę użytkownika):

```bash
git branch -M main
git remote add origin https://github.com/TWOJA-NAZWA/english-levels-map.git
git push -u origin main
```

### Krok 5: włączenie Pages
1. W repozytorium na GitHubie wejdź w **Settings → Pages**.
2. W polu **Source** wybierz **Deploy from a branch**.
3. Branch: **main**, folder: **/ (root)**. Kliknij **Save**.
4. Po 1–2 minutach strona będzie dostępna pod adresem pokazanym na górze tej zakładki.

### Krok 6: aktualizacje kodu
Po zmianach w plikach strony:

```bash
git add .
git commit -m "Opis zmiany"
git push
```

> ⚠️ **Ważne: dane w `localStorage` są osobne dla każdej przeglądarki i każdego adresu strony.**
> Profile i postęp z wersji otwartej z dysku (`file://…`) **nie pojawią się automatycznie** na GitHub Pages (`https://…github.io/…`) i odwrotnie.
> Po przeniesieniu strony zrób **Dane → Eksportuj dane** w starej wersji, a potem **Dane → Importuj dane…** w nowej.
>
> Pliki eksportu nie są wysyłane na GitHub (blokuje to `.gitignore`). Każda osoba, która otwiera stronę na swoim komputerze, zaczyna od listy bazowej (niezbędnik A1–C2).
