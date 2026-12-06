// En rad i rapportkalendern (bevakning/rapporter.yaml): en rapport eller en kapitalmarknadsdag. Egen modul utan
// beroenden, så att allt som läser kalendern – tabellen Rapporter, kalendersidan, startsidan, bolagssidan, påminnelserna
// och kalender.ics – kan skilja dem åt utan att importera varandra.

/** En kapitalmarknadsdag – också investerar-, analytiker- och strategidagar ('Kapitalmarknadsdag', 'Kapitalmarknadsdag
 *  (Investor Day)', agenten Rapportkalendern) – och inte en rapport. Samma test som KAPITALMARKNADSDAG i
 *  scripts/kontroll.py. */
export function arKapitalmarknadsdag(rapport: string | null | undefined): boolean {
  return /kapitalmarknad|capital markets?|\bCMD\b|investor (day|days|update)|investerardag|analysts?[' ]?s? day|analytikerdag|strategidag|strategy day|teknikdag|technology day|innovation day/i.test(rapport ?? '');
}
