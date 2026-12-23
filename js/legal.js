/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * legal.js — strony informacyjne: „Polityka prywatności” (#/prywatnosc)
 * i „Prawa autorskie i informacje prawne” (#/prawa-autorskie).
 *
 *   ELM.legal.parseRoute(hash) → { kind: "privacy" | "copyright" } albo null
 *   ELM.legal.render(route)    rysuje stronę w #view (działa bez profilu, także w trybie gościa)
 *
 * Stopka z linkami do tych stron jest w index.html (statyczna, pod #view).
 * Nic tu nie czyta ani nie zapisuje localStorage.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;

  const AUTHOR = "Adam Bogacz";
  const EMAIL = "bogaczadam19@gmail.com";
  const SINCE = "Obowiązuje od: 23 grudnia 2026";
  const HASH = { privacy: "#/prywatnosc", copyright: "#/prawa-autorskie" };
  const GITHUB_PRIVACY = "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement";

  const parseRoute = ELM.trasy.prawne; // js/trasy.js

  // Fragmenty akapitu: zwykły tekst albo { mail: true } / { url }
  const MAIL = { mail: true };

  function inline(parts) {
    return parts.map(function (p) {
      if (typeof p === "string") return p;
      if (p.mail) return el("a", { href: "mailto:" + EMAIL, text: EMAIL });
      if (p.url) return el("a", { href: p.url, target: "_blank", rel: "noopener noreferrer", text: p.url });
      return null;
    });
  }

  const PRIVACY = {
    title: "Polityka prywatności – English Levels Map",
    docTitle: "Polityka prywatności",
    sections: [
      ["1. Kto prowadzi aplikację", [["Aplikację English Levels Map tworzy i prowadzi " + AUTHOR + ", osoba prywatna. Kontakt: ", MAIL, "."]]],
      ["2. Twoje dane zostają u Ciebie", [["Aplikacja nie ma kont ani własnego serwera. Wszystko, co w niej robisz – nazwy profili, zaznaczenia „Umiem”, wyniki ćwiczeń i testów, fiszki, notatki, dziennik błędów, stemple i pocztówki z paszportu, wybraną wyprawę tygodnia, teksty z kapsuły czasu i ustawienia – zapisuje się wyłącznie w pamięci Twojej przeglądarki (localStorage) na tym urządzeniu. Te dane nie są wysyłane do autora ani nikomu innemu i autor nie ma do nich dostępu."], ["Kapsuła czasu przechowuje tekst, który sam napiszesz. Nikt go nie ocenia ani nie czyta. Pocztówka powstaje w Twojej przeglądarce i trafia tylko do pobranego pliku, a Twoje imię jest na niej wyłącznie wtedy, gdy to zaznaczysz."]]],
      ["3. Nazwa profilu", [["Profil może mieć dowolną nazwę, np. pseudonim. Nie musisz podawać imienia, nazwiska, adresu e-mail ani żadnych innych danych osobowych."]]],
      ["4. Hosting", [["Strona jest udostępniana przez GitHub Pages (GitHub, Inc.). Jak każdy serwer, GitHub może przetwarzać techniczne dane połączenia, np. adres IP, żeby dostarczyć stronę i chronić ją przed nadużyciami. Zasady tego przetwarzania opisuje polityka prywatności GitHub: ", { url: GITHUB_PRIVACY }]]],
      ["5. Cookies, analityka i zasoby zewnętrzne", [["Aplikacja nie używa cookies śledzących, narzędzi analitycznych ani reklam. Aplikacja nie pobiera zasobów z innych serwerów."]]],
      ["6. Odtwarzanie nagrań", [["Ćwiczenia ze słuchania korzystają z syntezy mowy wbudowanej w Twoją przeglądarkę lub system. Niektóre przeglądarki mogą przetwarzać odtwarzany tekst (treść ćwiczenia, nie Twoje dane) na serwerach swojego dostawcy."]]],
      ["7. Kopia i usuwanie danych", [["Dane możesz w każdej chwili zapisać do pliku (menu profilu → Eksportuj dane) i usunąć (menu profilu → Resetuj dane). Wyczyszczenie danych przeglądarki, tryb prywatny albo zmiana urządzenia oznacza utratę postępów, jeśli nie zrobisz eksportu. Autor nie ma kopii Twoich danych i nie może ich odtworzyć."]]],
      ["8. Twoje prawa", [["Ponieważ autor nie przechowuje Twoich danych, masz nad nimi pełną kontrolę na swoim urządzeniu. W sprawach prywatności napisz na ", MAIL, ". Masz też prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych."]]],
      ["9. Zmiany", [["O zmianach tej polityki poinformuje data na górze tej strony."]]]
    ]
  };

  const COPYRIGHT = {
    title: "Prawa autorskie i informacje prawne",
    docTitle: "Prawa autorskie",
    intro: ["© 2026 " + AUTHOR + ". Wszelkie prawa zastrzeżone."],
    sections: [
      ["Autor i właściciel", [["Aplikacja English Levels Map – w tym kod źródłowy, treści (opisy poziomów, wyjaśnienia, przykłady, ćwiczenia, testy, fiszki, ściągi), struktura, układ, grafika i nazwa – jest utworem w rozumieniu ustawy z dnia 4 lutego 1994 r. o prawie autorskim i prawach pokrewnych. Jej autorem i właścicielem jest " + AUTHOR + "."]]],
      ["Co wolno", [["Możesz bezpłatnie korzystać z aplikacji do własnej nauki. Możesz cytować krótkie fragmenty z podaniem źródła, w granicach prawa cytatu."]]],
      ["Czego nie wolno bez pisemnej zgody autora", [["Kopiowania, rozpowszechniania, modyfikowania ani sprzedawania aplikacji lub jej części, tworzenia na jej podstawie innych aplikacji, materiałów lub kursów oraz wykorzystywania jej komercyjnie, w tym w szkołach językowych i na płatnych zajęciach. Udostępnienie kodu w publicznym repozytorium nie oznacza udzielenia licencji. W sprawie współpracy lub licencji napisz na ", MAIL, "."]]],
      ["Niezależność", [["English Levels Map to projekt niezależny, niezwiązany z Cambridge University Press & Assessment, Centralną Komisją Egzaminacyjną ani British Council. Nazwy egzaminów służą wyłącznie do opisu, do jakiego egzaminu przygotowują materiały. Wszystkie zadania i ćwiczenia są autorskie i nie są oficjalnymi arkuszami egzaminacyjnymi. Poziomy A1–C2 opisano własnymi słowami na podstawie europejskiego standardu CEFR."]]],
      ["Charakter aplikacji", [["Aplikacja jest narzędziem pomocniczym do nauki. Wynik testu poziomu jest orientacyjny i nie zastępuje oficjalnego egzaminu ani certyfikatu. Informacje o egzaminach (format, terminy, opłaty) mogą się zmieniać, dlatego przed egzaminem sprawdź je u organizatora."]]],
      ["Zgłoś błąd", [["Jeśli zauważysz błąd w treści, napisz na ", MAIL, "."]]]
    ]
  };

  function render(route) {
    const doc = route && route.kind === "copyright" ? COPYRIGHT : PRIVACY;
    const view = document.getElementById("view");
    view.className = "view tool-view legal-view";
    view.dataset.file = route && route.kind === "copyright" ? HASH.copyright : HASH.privacy;
    view.replaceChildren();
    document.title = doc.docTitle + " · English Levels Map";

    const body = el("div", { class: "md legal-body" });
    if (doc.intro) body.appendChild(el("p", { class: "legal-intro" }, inline(doc.intro)));
    doc.sections.forEach(function (s) {
      const sec = el("section", { class: "legal-section" }, [el("h2", { text: s[0] })]);
      s[1].forEach(function (para) { sec.appendChild(el("p", null, inline(para))); });
      body.appendChild(sec);
    });

    view.appendChild(el("article", { class: "legal-page" }, [
      ELM.ui.pageHead({ title: doc.title }),
      el("p", { class: "legal-since" }, el("time", { datetime: "2026-12-23", text: SINCE })),
      body
    ]));
  }

  ELM.legal = { HASH: HASH, AUTHOR: AUTHOR, EMAIL: EMAIL, parseRoute: parseRoute, render: render };
})(window.ELM);
