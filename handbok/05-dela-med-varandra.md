---
titel: 'Dela med varandra'
ordning: 5
---

Min sajt och Erics kan skicka saker till varandra: en egen analys, en förstudie, en djupdykning, en one-pager eller en fri tanke. Den andra får en egen kopia på sin sajt – märkt "Delat av …" – och en rad i nästa morgonbrief. Ingen av oss loggar in på den andras sajt.

## Så delar jag

- **En sak:** öppna analysen, förstudien, djupdykningen eller one-pagern och tryck **Dela med Eric** under rubriken. Skriv gärna en rad till honom ("Kolla grafen över marginalen") och tryck **Dela med Eric**. En one-pager delas som sin delningslänk – har den ingen säger knappen det (delningslänken: kapitlet om one-pagern).
- **En tanke:** sidan **Delat** (Övrigt → Delat, `/delat-med-mig/`) → **Skicka en tanke till Eric**.
- **Det som delats med mig** står överst på sidan Delat, nyast först, och i morgonbriefen under *Delat med mig*. Det delade är hans, inte mitt: det står på sajten som vanligt men läses aldrig in i Tes-banken eller som min analys.
- **Kom det fram?** Under det jag delat på sidan Delat står *skickat*, *väntar på att skickas*, *stoppat* (ett ord som inte får lämna sajten) eller *gick inte att skicka* med orsaken. Det tar ett par minuter.

## Ställa in delningen – en gång

Båda gör samma sak, var och en för sin sajt.

1. **Nyckeln till den andras repo.** Den som äger mottagarens repo skapar den på GitHub: profilbilden → *Settings* → *Developer settings* → *Personal access tokens* → *Fine-grained tokens* → *Generate new token*. *Repository access*: *Only select repositories* → mottagarens repo. *Permissions* → *Repository permissions* → **Contents: Read and write** – inget annat. *Expiration*: ett år, med en påminnelse i kalendern. Nyckeln lämnas direkt (AirDrop, en lapp) – aldrig i chatten, i ett mail eller i repot.
2. **Lägg in nyckeln** i avsändarens repo: *Settings* → *Secrets and variables* → *Actions* → *New repository secret*, namnet `DELA_TOKEN`.
3. **Fyll i `delning.yaml`** – eller säg till Claude: *ställ in delningen med Eric, hans repo är ELilliestrom/noterat*. Fälten: `med` (hans namn), `repo` (hans repo), `fran` (mitt namn), `adress` (min sajts adress) och `stoppord` – ord som aldrig får lämna sajten, t.ex. fondernas interna namn.

Efter nästa bygge syns knapparna. Går nyckeln ut står det som *gick inte att skicka* på sidan Delat; lägg in en ny och kör Actions → **Dela** → *Run workflow* – det som fastnat skickas då.

**Fonderna:** det som delas lämnar min sajt. Fondernas innehav och affärer delas bara i den mån arbetsgivaren tillåter det; stopporden är ett skydd, inte en prövning. Detaljerna: `docs/delning.md`.
