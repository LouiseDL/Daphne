// Aktieförslag – redigera listan nedan för att uppdatera sidan.
// betyg: "kop" (Köp) eller "behall" (Behåll). risk: 1 (låg) – 5 (hög).
const stocks = [
  {
    namn: "Investor",
    ticker: "INVE B · Stockholm",
    betyg: "kop",
    risk: 2,
    kategorier: ["sverige", "utdelning"],
    motivering: "Investmentbolag med ägande i flera av Sveriges största industribolag. Ger bred spridning i ett enda innehav och har en lång historik av stigande utdelning."
  },
  {
    namn: "Atlas Copco",
    ticker: "ATCO A · Stockholm",
    betyg: "kop",
    risk: 3,
    kategorier: ["sverige", "tillvaxt"],
    motivering: "Världsledande inom kompressorer och vakuumteknik. Hög lönsamhet, stark marknadsposition och en stor serviceaffär som ger stabila intäkter."
  },
  {
    namn: "Assa Abloy",
    ticker: "ASSA B · Stockholm",
    betyg: "behall",
    risk: 2,
    kategorier: ["sverige"],
    motivering: "Global ledare inom lås och passersystem. Växer genom förvärv och gradvis övergång till digitala lösningar."
  },
  {
    namn: "Novo Nordisk",
    ticker: "NOVO B · Köpenhamn",
    betyg: "behall",
    risk: 3,
    kategorier: ["global", "tillvaxt"],
    motivering: "Ledande inom diabetes- och fetmabehandling. Stor efterfrågan men ökande konkurrens – ett bolag att följa noga."
  },
  {
    namn: "Microsoft",
    ticker: "MSFT · Nasdaq",
    betyg: "kop",
    risk: 2,
    kategorier: ["global", "tillvaxt"],
    motivering: "Molntjänster, mjukvara och AI. Återkommande intäkter från företagskunder och mycket stark balansräkning."
  },
  {
    namn: "Johnson & Johnson",
    ticker: "JNJ · NYSE",
    betyg: "behall",
    risk: 1,
    kategorier: ["global", "utdelning"],
    motivering: "Defensivt hälsovårdsbolag med decennier av höjda utdelningar. Passar som stabil grund i en portfölj."
  },
  {
    namn: "ASML",
    ticker: "ASML · Amsterdam",
    betyg: "kop",
    risk: 4,
    kategorier: ["global", "tillvaxt"],
    motivering: "Enda leverantören av de mest avancerade maskinerna för chiptillverkning. Unik position men cykliskt och känsligt för handelspolitik."
  },
  {
    namn: "Handelsbanken",
    ticker: "SHB A · Stockholm",
    betyg: "behall",
    risk: 2,
    kategorier: ["sverige", "utdelning"],
    motivering: "Försiktig och kostnadseffektiv bank med stark kapitalisering. Generös utdelning men begränsad tillväxt."
  }
];

const betygText = { kop: "Köp", behall: "Behåll" };

function riskDots(n) {
  return "●".repeat(n) + "○".repeat(5 - n);
}

function render(filter) {
  const grid = document.getElementById("stocks");
  const list = filter === "alla" ? stocks : stocks.filter(s => s.kategorier.includes(filter));
  grid.innerHTML = list.map(s => `
    <article class="card">
      <div class="card-head">
        <div>
          <h3>${s.namn}</h3>
          <div class="ticker">${s.ticker}</div>
        </div>
        <span class="badge ${s.betyg}">${betygText[s.betyg]}</span>
      </div>
      <p>${s.motivering}</p>
      <div class="risk">Risk: <span aria-label="${s.risk} av 5">${riskDots(s.risk)}</span></div>
      <div class="tags">${s.kategorier.map(k => `<span class="tag">${k}</span>`).join("")}</div>
    </article>
  `).join("");
}

document.querySelectorAll(".filter").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    render(btn.dataset.filter);
  });
});

render("alla");
