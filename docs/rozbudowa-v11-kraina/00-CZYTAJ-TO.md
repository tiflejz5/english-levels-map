# Paczka v11 „Kraina”

Nowy wygląd, lekcja w krokach i system nagród. Baza: wersja na main z 22.12.2026 (v10).

```
makieta/makieta.html, podglad.png   wzór wyglądu
spec/15-wyglad-kraina.md            kolory, kroje, ekrany
spec/16-lekcja-w-krokach.md         przebieg przystanku
spec/17-motywacja.md                stemple, paszport, wyprawa, powroty
assets/krainy, wzory, stemple       18 plików SVG
assets/krainy-tokens.css            kolory scen (jasny i ciemny motyw)
assets/fonts                        National Park, Atkinson Hyperlegible Next (OFL)
scripts/                            generatory grafik i makiety
```

Zasady dla wszystkich etapów: jedna gałąź `feature/v11-kraina`, commit na krok. Bez zmian w istniejących kluczach localStorage. Bez zewnętrznych CDN. AA w obu motywach, `prefers-reduced-motion`. Grafiki kopiuj, nie rysuj od nowa. Treści lekcji się nie zmieniają. Merge i push dopiero po ostatnim „OK”.
