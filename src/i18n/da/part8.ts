// Danish UI text, part 8: production polish (admin invoices, international merchants without CVR).
export const part8: Record<string, string> = {
  // Admin: subscription invoices
  "Subscription Invoices": "Abonnementsfakturaer",
  "Merchant invoices, bank transfers & overdue accounts": "Forhandlerfakturaer, bankoverførsler og forfaldne konti",
  "Could not load invoices.": "Kunne ikke hente fakturaer.",
  "Invoice {number} is marked as paid.": "Faktura {number} er markeret som betalt.",
  "Could not mark the invoice as paid.": "Kunne ikke markere fakturaen som betalt.",
  "Open invoices": "Åbne fakturaer",
  "Outstanding incl. VAT": "Udestående inkl. moms",
  "Subscription invoices": "Abonnementsfakturaer",
  "Mark an invoice as paid when the bank transfer has arrived. The merchant's subscription becomes active again straight away.":
    "Marker en faktura som betalt, når bankoverførslen er modtaget. Forhandlerens abonnement bliver straks aktivt igen.",
  "Filter invoices": "Filtrer fakturaer",
  "Due": "Forfald",
  "No open invoices": "Ingen åbne fakturaer",
  "No invoices": "Ingen fakturaer",
  "Every issued invoice has been paid.": "Alle udstedte fakturaer er betalt.",
  "Paid {date}": "Betalt {date}",
  "Mark paid": "Marker som betalt",
  "Mark invoice {number} as paid?": "Marker faktura {number} som betalt?",
  "Only do this when {amount} from {company} has arrived in the bank account. This is recorded in the audit log with your name.":
    "Gør det kun, når {amount} fra {company} er gået ind på bankkontoen. Det registreres i revisionsloggen med dit navn.",

  // Admin: international merchants (no Danish CVR)
  "International Merchants": "Internationale forhandlere",
  "International Merchant": "International forhandler",
  "Businesses approved to sign up without a Danish CVR": "Virksomheder godkendt til oprettelse uden dansk CVR",
  "Enter the country as a 2-letter code, e.g. SE or DE.": "Angiv landet som en kode på 2 bogstaver, fx SE eller DE.",
  "Enter the business's national registration number.": "Angiv virksomhedens nationale registreringsnummer.",
  "Approve businesses without a Danish CVR. Check the company registry extract and the owner's identity before approving. They sign up with code":
    "Godkend virksomheder uden dansk CVR. Kontroller udskrift fra virksomhedsregistret og ejerens identitet før godkendelse. De opretter sig med koden",
  "Check if an applicant email is approved for signup with CVR 00000000.": "Kontroller, om en ansøgers e-mail er godkendt til oprettelse med CVR 00000000.",
  "Approved for signup without CVR": "Godkendt til oprettelse uden CVR",
  "Approve International Merchant": "Godkend international forhandler",
  "Record the business's country and national registration number. Your approval is logged with your name and the time.":
    "Registrer virksomhedens land og nationale registreringsnummer. Din godkendelse logges med dit navn og tidspunktet.",
  "Country": "Land",
  "Registration number": "Registreringsnummer",
  "Registration": "Registrering",
  "Evidence checked, e.g. registry extract and owner ID": "Kontrolleret dokumentation, fx registerudskrift og ejers ID",
  "No approved international merchants yet. Add one above.": "Ingen godkendte internationale forhandlere endnu. Tilføj en ovenfor.",
  "Missing: add country and registration number": "Mangler: tilføj land og registreringsnummer",
  "Remove {email} ({merchantName}) from the approved list? They will no longer be able to sign up without a CVR.":
    "Fjern {email} ({merchantName}) fra listen over godkendte? De kan herefter ikke oprette sig uden CVR.",

  // Merchant-facing labels for accounts without a Danish CVR
  "Approved international merchant (no CVR)": "Godkendt international forhandler (uden CVR)",
  "International (approved without CVR)": "International (godkendt uden CVR)",
  "Your Google email ({email}) is not approved for signup without a CVR. Enter a Danish 8-digit CVR, or ask StarPay to approve your business.":
    "Din Google-e-mail ({email}) er ikke godkendt til oprettelse uden CVR. Indtast et dansk CVR-nummer på 8 cifre, eller bed StarPay om at godkende din virksomhed.",
  "Approved international merchant?": "Godkendt international forhandler?",
  "Use 00000000 (no Danish CVR)": "Brug 00000000 (uden dansk CVR)",
  "No Danish CVR (00000000)": "Uden dansk CVR (00000000)",
  "This email is not approved for signup without a Danish CVR (00000000).": "Denne e-mail er ikke godkendt til oprettelse uden dansk CVR (00000000).",
  "Could not check whether this email is approved.": "Kunne ikke kontrollere, om denne e-mail er godkendt.",
  "International merchant without a Danish CVR?": "International forhandler uden dansk CVR?",
  "Enter CVR": "Indtast CVR",
  "if StarPay has approved your business.": "hvis StarPay har godkendt din virksomhed.",
  "No-CVR mode": "Uden CVR",
  "Onboard your Danish business with instant CVR verification, or as an approved international merchant.":
    "Opret din danske virksomhed med øjeblikkelig CVR-verifikation, eller som godkendt international forhandler.",
  "Businesses without a Danish CVR can onboard with code 00000000 after StarPay has checked and approved them.":
    "Virksomheder uden dansk CVR kan oprette sig med koden 00000000, når StarPay har kontrolleret og godkendt dem.",

  // Payments: card terminal attempts
  "Card payment attempts": "Kortbetalingsforsøg",
  "Every card terminal attempt, including declined, cancelled and expired ones that never became a receipt.":
    "Alle forsøg på kortterminalen, også afviste, annullerede og udløbne, der aldrig blev til en kvittering.",
  "Could not load card payment attempts.": "Kunne ikke hente kortbetalingsforsøg.",
  "Time": "Tidspunkt",
  "Card": "Kort",
  "No card payments yet": "Ingen kortbetalinger endnu",
  "Card sales started at a till or in New POS Sale appear here.": "Kortsalg startet ved en kasse eller under Nyt POS-salg vises her.",
  "Auth code {code}": "Godkendelseskode {code}",
  "Waiting for card": "Venter på kort",
  "Approved": "Godkendt",
  "Declined": "Afvist",
  "Expired": "Udløbet",
};
