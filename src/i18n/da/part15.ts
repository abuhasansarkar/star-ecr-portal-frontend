/** Danish: Dinero with Bilag, booking, closed years, corrections and stock days (plan 2). */
export const part15: Record<string, string> = {
  // Panel
  "Send each Z-report to Dinero as a voucher with its Bilag. Your accountant checks and books it there, or StarPay books it for you.":
    "Send hver Z-rapport til Dinero som et bilag med vedhæftet bilagsdokument. Din bogholder kontrollerer og bogfører det dér, eller StarPay bogfører det for dig.",
  "{name} was booked in Dinero as voucher {number}.": "{name} blev bogført i Dinero som bilag {number}.",
  "{name} was sent to Dinero.": "{name} blev sendt til Dinero.",
  "{name}: the draft was deleted in Dinero and sent again.": "{name}: kladden blev slettet i Dinero og sendt igen.",
  "The voucher is marked as sent.": "Bilaget er markeret som sendt.",
  "StarPay looks for it in Dinero again after {time}.": "StarPay leder efter det i Dinero igen efter {time}.",
  "Send {name} again?": "Send {name} igen?",
  "Only do this if there is no voucher with the reference {reference} in Dinero. StarPay then makes it again.":
    "Gør kun dette, hvis der ikke er et bilag med referencen {reference} i Dinero. StarPay laver det så igen.",

  // Send dialog
  "{name} was booked in Dinero as voucher {number}, and the booking checked.": "{name} blev bogført i Dinero som bilag {number}, og bogføringen er kontrolleret.",
  "Booked on {date}. StarPay puts the Bilag in Dinero, books the voucher and checks what was booked.":
    "Bogføres {date}. StarPay lægger bilagsdokumentet i Dinero, bogfører bilaget og kontrollerer, hvad der blev bogført.",
  "The till rounds VAT per item and Dinero per line. The difference of {ore} øre is booked on the VAT rounding account, so the VAT matches the receipts.":
    "Kassen afrunder moms pr. vare og Dinero pr. linje. Forskellen på {ore} øre bogføres på kontoen til momsafrunding, så momsen svarer til kvitteringerne.",
  "StarPay first looks for an earlier attempt in Dinero by its Bilag, so it is not booked twice.":
    "StarPay leder først efter et tidligere forsøg i Dinero ud fra bilagsdokumentet, så det ikke bogføres to gange.",

  // Status and notes
  "Draft in Dinero": "Kladde i Dinero",
  "Dinero would calculate {ore} øre more or less VAT than the receipts. Choose an account for VAT rounding differences.":
    "Dinero ville beregne {ore} øre mere eller mindre moms end kvitteringerne. Vælg en konto til momsafrunding.",
  "The Bilag is not attached in Dinero. Download the Bilag and attach it to the voucher in Dinero.":
    "Bilagsdokumentet er ikke vedhæftet i Dinero. Hent det og vedhæft det til bilaget i Dinero.",
  "Dinero has no open accounting year for {date}. Choose a day to book it on, for example {suggested}.":
    "Dinero har intet åbent regnskabsår for {date}. Vælg en dag at bogføre på, fx {suggested}.",
  "Dinero refused {date}: its accounting year is closed. Choose a day to book it on.": "Dinero afviste {date}: regnskabsåret er lukket. Vælg en dag at bogføre på.",
  "VAT: expected {expected}, booked {booked}": "Moms: forventet {expected}, bogført {booked}",
  "Not finished: press Correct to carry it on.": "Ikke færdig: tryk Ret for at fortsætte.",

  // Actions
  "There is no accounting year for this date in Dinero.": "Der er intet regnskabsår for denne dato i Dinero.",
  "Dinero refused this date: its accounting year is closed.": "Dinero afviste denne dato: regnskabsåret er lukket.",
  "The voucher is still a draft. StarPay deletes the draft in Dinero and sends it again with the accounts chosen now.":
    "Bilaget er stadig en kladde. StarPay sletter kladden i Dinero og sender det igen med de konti, der er valgt nu.",
  "I have looked in Dinero, and the reversal is not there.": "Jeg har kigget i Dinero, og tilbageførslen er der ikke.",

  // Optional accounts
  "The till rounds VAT per item, Dinero per voucher line. A difference of a few øre is booked on this output VAT account. Not chosen: such a Z-report is held back.":
    "Kassen afrunder moms pr. vare, Dinero pr. bilagslinje. En forskel på få øre bogføres på denne salgsmomskonto. Ikke valgt: sådan en Z-rapport holdes tilbage.",

  // Notifications
  "Check in Dinero whether the stock adjustments of {day} arrived": "Tjek i Dinero, om lagerreguleringerne {day} er kommet frem",
  "Stock adjustments of {day} were not sent to Dinero": "Lagerreguleringer {day} blev ikke sendt til Dinero",
  "Stock adjustments of {day} were not booked: the period is closed in Dinero": "Lagerreguleringer {day} blev ikke bogført: perioden er lukket i Dinero",
  "Z-report {number} was not booked: the period is closed in Dinero": "Z-rapport {number} blev ikke bogført: perioden er lukket i Dinero",
  "Choose Dinero accounts for Z-report {number}": "Vælg konti i Dinero til Z-rapport {number}",
};
