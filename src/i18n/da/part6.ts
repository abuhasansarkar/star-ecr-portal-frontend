// Danish UI text, part 6: phase 4 UI refactor (payments components, shared primitives, page titles).
export const part6: Record<string, string> = {
  // Browser tab titles
  "Sign in": "Log ind",
  "Create account": "Opret konto",
  "Reset password": "Nulstil adgangskode",
  "Accept invitation": "Accepter invitation",
  "Company details": "Virksomhedsoplysninger",

  // Shared primitives
  "Training": "Træning",
  "Pagination": "Sidenavigation",
  "Page {page} of {totalPages}": "Side {page} af {totalPages}",

  // Payments page and ledger
  "Filter by branch": "Filtrer efter afdeling",
  "Filter by status": "Filtrer efter status",
  "Filter by mode": "Filtrer efter tilstand",
  "Tender types synced to POS terminals. Cash (non-digital) methods are reconciled against cash drawer shifts.":
    "Betalingsmidler, der synkroniseres til kasseapparaterne. Kontante (ikke-digitale) metoder afstemmes mod kasseskuffens vagter.",
  "Edit payment method {code}": "Rediger betalingsmetode {code}",
  "Code and the digital/cash type cannot change once the method has been used in a sale (it would rewrite fiscal history). Create a new method instead and deactivate this one.":
    "Kode og type (digital/kontant) kan ikke ændres, når metoden er brugt i et salg (det ville omskrive den skattemæssige historik). Opret i stedet en ny metode, og deaktiver denne.",
  "Click \"+ New POS Sale\" to record a receipt or adjust your filters.": "Klik på \"+ Nyt salg\" for at registrere en kvittering, eller juster dine filtre.",
  "paid {amount} (rounding {rounding})": "betalt {amount} (afrunding {rounding})",

  // Receipt drawer
  "Receipt #{receiptNumber}": "Kvittering nr. {receiptNumber}",
  "{n} returned": "{n} returneret",
  "Payments & Change": "Betalinger og byttepenge",
  "{left} of {quantity} refundable": "{left} af {quantity} kan refunderes",
  "Fully returned": "Fuldt returneret",
  "Refund all units of {productName}": "Refunder alle enheder af {productName}",

  // Sale modal
  "Product, line {n}": "Vare, linje {n}",
  "Quantity, line {n}": "Antal, linje {n}",
  "Test mode, no money moves. Amounts ending in ,51 or ,52 are declined; ,53 never gets a card.":
    "Testtilstand, ingen penge flyttes. Beløb, der ender på ,51 eller ,52, afvises; ved ,53 præsenteres der aldrig et kort.",
  "Record as Training Mode receipt (excluded from SAF-T totals)": "Registrer som træningskvittering (udelades af SAF-T-totaler)",
};
