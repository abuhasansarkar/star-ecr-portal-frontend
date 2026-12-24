/** Danish: bookkeeping with Bilag, automatic sending, booking and corrections (e-conomic first, shared with Dinero later). */
export const part14: Record<string, string> = {
  // Panel
  "Send each Z-report to e-conomic as a voucher with its Bilag. Your accountant checks and books it there, or StarPay books it for you.":
    "Send hver Z-rapport til e-conomic som et bilag med vedhæftet bilagsdokument. Din bogholder kontrollerer og bogfører det dér, eller StarPay bogfører det for dig.",
  "The settings are saved.": "Indstillingerne er gemt.",
  "The settings could not be saved.": "Indstillingerne kunne ikke gemmes.",
  "Stock adjustments could not be loaded.": "Lagerreguleringerne kunne ikke hentes.",
  "{name} was sent to e-conomic as voucher {number}.": "{name} blev sendt til e-conomic som bilag {number}.",
  "{name}: the voucher was reversed. Send it again with the right accounts.": "{name}: bilaget blev tilbageført. Send det igen med de rigtige konti.",
  "{name}: the draft was deleted and sent again as voucher {number}.": "{name}: kladden blev slettet og sendt igen som bilag {number}.",
  "{name}: the draft was deleted, but sending it again failed: {reason}": "{name}: kladden blev slettet, men den kunne ikke sendes igen: {reason}",

  // Settings
  "How vouchers are sent": "Sådan sendes bilag",
  "Send new Z-reports automatically": "Send nye Z-rapporter automatisk",
  "On since {time}. Z-reports made before are sent by hand.": "Slået til siden {time}. Z-rapporter fra før sendes manuelt.",
  "Off: you send each Z-report by hand.": "Slået fra: du sender hver Z-rapport manuelt.",
  "Choose the day it starts. Z-reports made before are sent by hand.": "Vælg den dag, det starter. Z-rapporter fra før sendes manuelt.",
  "Send Z-reports made from": "Send Z-rapporter lavet fra",
  "Choose a day.": "Vælg en dag.",
  "Choose a day from 2020 to a year from now.": "Vælg en dag fra 2020 til et år frem.",
  "Z-reports made since {date} that are not sent yet are sent to {provider} shortly after you save.":
    "Z-rapporter lavet siden {date}, som ikke er sendt endnu, sendes til {provider}, kort efter du gemmer.",
  "Z-reports made since {date} that are not sent yet are sent and booked in {provider} shortly after you save.":
    "Z-rapporter lavet siden {date}, som ikke er sendt endnu, sendes og bogføres i {provider}, kort efter du gemmer.",

  // Z-reports by status
  "Z-reports by status": "Z-rapporter efter status",
  Drafts: "Kladder",
  "Needs attention": "Kræver handling",
  "No sales": "Intet salg",
  "Every Z-report with sales has been sent.": "Alle Z-rapporter med salg er sendt.",
  "No drafts are waiting for your accountant.": "Ingen kladder venter på din bogholder.",
  "StarPay has not booked any Z-reports yet.": "StarPay har ikke bogført nogen Z-rapporter endnu.",
  "Nothing needs your attention.": "Intet kræver din handling.",
  "No Z-reports without sales.": "Ingen Z-rapporter uden salg.",

  Booking: "Bogføring",
  "As a draft": "Som kladde",
  "Your accountant checks and books the voucher in {provider}.": "Din bogholder kontrollerer og bogfører bilaget i {provider}.",
  "Book and check": "Bogfør og kontrollér",
  "StarPay books the voucher with its Bilag and checks what {provider} booked. Ask your accountant first.":
    "StarPay bogfører bilaget med bilagsdokumentet og kontrollerer, hvad {provider} bogførte. Spørg din bogholder først.",
  "Book stock": "Bogfør lager",
  "The cost of goods sold with each Z-report, and waste and counts as a voucher per day, at the buy price. Needs stock accounts.":
    "Vareforbrug med hver Z-rapport, og svind og optællinger som ét bilag pr. dag, til indkøbsprisen. Kræver lagerkonti.",
  "Save settings": "Gem indstillinger",

  // Steps and status
  Voucher: "Bilag",
  Bilag: "Bilag",
  Booked: "Bogført",
  Checked: "Kontrolleret",
  Steps: "Trin",
  "Draft in e-conomic": "Kladde i e-conomic",
  "Period closed": "Periode lukket",
  "Booking differs": "Bogføring afviger",
  "Booked on {date} (sales {original})": "Bogført {date} (salg {original})",
  "Booked in e-conomic before StarPay could attach the Bilag. Download the Bilag and attach it to voucher {number} in e-conomic.":
    "Bogført i e-conomic, før StarPay kunne vedhæfte bilagsdokumentet. Hent det og vedhæft det til bilag {number} i e-conomic.",
  "The period of {date} is closed in e-conomic. Choose a day to book it on, for example {suggested}.":
    "Perioden for {date} er lukket i e-conomic. Vælg en dag at bogføre på, fx {suggested}.",
  "The period of {date} is closed in e-conomic. Choose a day to book it on.": "Perioden for {date} er lukket i e-conomic. Vælg en dag at bogføre på.",
  "Account {account}: expected {expected}, booked {booked}": "Konto {account}: forventet {expected}, bogført {booked}",
  "Reversal: voucher {number}": "Tilbageførsel: bilag {number}",
  "Replaced: voucher {number}": "Erstattet: bilag {number}",

  // Actions
  "The Bilag could not be downloaded.": "Bilagsdokumentet kunne ikke hentes.",
  "Download the Bilag of {name}": "Hent bilagsdokumentet for {name}",
  "Choose a day": "Vælg dag",
  "Book {name} on another day": "Bogfør {name} på en anden dag",
  "Book on this day": "Bogfør på denne dag",
  "Book on": "Bogfør den",
  "There is no accounting year for this date in e-conomic.": "Der er intet regnskabsår for denne dato i e-conomic.",
  "The accounting year of this date is closed in e-conomic.": "Regnskabsåret for denne dato er lukket i e-conomic.",
  "The accounting period of this date is locked in e-conomic.": "Regnskabsperioden for denne dato er låst i e-conomic.",
  "The sales of {date} can be booked on the first open day instead. The voucher and its Bilag say which day the sales were.":
    "Salget fra {date} kan i stedet bogføres på første åbne dag. Bilaget og bilagsdokumentet viser, hvilken dag salget var.",
  "Ask your accountant first: VAT is then reported in the period of the day you choose.": "Spørg din bogholder først: momsen indberettes så i perioden for den dag, du vælger.",
  "The voucher could not be corrected.": "Bilaget kunne ikke rettes.",
  "Correct {name}": "Ret {name}",
  "Reverse voucher": "Tilbagefør bilag",
  "Delete draft and send again": "Slet kladden og send igen",
  "The voucher is booked, so it is not changed. StarPay books a reversal with the same accounts and opposite amounts, with its own Bilag. Then you can send the Z-report again with the right accounts.":
    "Bilaget er bogført, så det ændres ikke. StarPay bogfører en tilbageførsel med de samme konti og modsatte beløb og sit eget bilagsdokument. Derefter kan du sende Z-rapporten igen med de rigtige konti.",
  "The voucher is still a draft. StarPay deletes the draft in e-conomic and sends it again with the accounts chosen now.":
    "Bilaget er stadig en kladde. StarPay sletter kladden i e-conomic og sender det igen med de konti, der er valgt nu.",
  Reason: "Begrundelse",
  "Kept in the activity log and on the Bilag.": "Gemmes i aktivitetsloggen og på bilagsdokumentet.",

  // Send dialog
  "Preview Bilag": "Se bilagsdokument",
  "Send and book": "Send og bogfør",
  "{name} was booked in e-conomic as voucher {number}, and the booking checked.": "{name} blev bogført i e-conomic som bilag {number}, og bogføringen er kontrolleret.",
  "Booked on {date}. StarPay attaches the Bilag, books the voucher in e-conomic and checks what was booked.":
    "Bogføres {date}. StarPay vedhæfter bilagsdokumentet, bogfører bilaget i e-conomic og kontrollerer, hvad der blev bogført.",
  "The till rounds VAT per item and e-conomic per line. The difference of {ore} øre is booked on the VAT rounding account, so the VAT matches the receipts.":
    "Kassen afrunder moms pr. vare og e-conomic pr. linje. Forskellen på {ore} øre bogføres på kontoen til momsafrunding, så momsen svarer til kvitteringerne.",

  // What is missing
  "Choose a discount account for {rate}% VAT.": "Vælg en rabatkonto til {rate} % moms.",
  "Choose a refund account for {rate}% VAT.": "Vælg en konto til returvarer med {rate} % moms.",
  "Choose an account for {what}.": "Vælg en konto til {what}.",
  "the cash drawer": "kasseskuffen",
  "cash put in": "indbetalte kontanter",
  "cash taken out": "udtagne kontanter",
  "cash differences": "kassedifferencer",
  "A payment in another currency than DKK cannot be booked yet. Contact StarPay support.": "En betaling i anden valuta end DKK kan endnu ikke bogføres. Kontakt StarPay support.",
  "Choose the stock accounts.": "Vælg lagerkonti.",
  "Add a buy price to {products} and {more} more.": "Tilføj en indkøbspris til {products} og {more} mere.",
  "Add a buy price to {products}.": "Tilføj en indkøbspris til {products}.",
  "e-conomic would calculate {ore} øre more or less VAT than the receipts. Choose an account for VAT rounding differences.":
    "e-conomic ville beregne {ore} øre mere eller mindre moms end kvitteringerne. Vælg en konto til momsafrunding.",
  "The receipts do not add up to the Z-report. Contact StarPay support.": "Kvitteringerne stemmer ikke med Z-rapporten. Kontakt StarPay support.",

  // Stock days
  "Stock adjustments": "Lagerreguleringer",
  "Waste, counts and corrections, one voucher per day once the day is over. Goods received are booked from the supplier's invoice.":
    "Svind, optællinger og rettelser, ét bilag pr. dag, når dagen er slut. Varemodtagelse bogføres fra leverandørens faktura.",
  "No stock adjustments since stock bookkeeping was turned on.": "Ingen lagerreguleringer, siden lagerbogføring blev slået til.",
  "Stock adjustments of {date}": "Lagerreguleringer {date}",
  "{count} movements": "{count} bevægelser",
  "Stock adjustments of {date} were sent to e-conomic as voucher {number}.": "Lagerreguleringer {date} blev sendt til e-conomic som bilag {number}.",

  // Optional accounts
  "Sales per revenue account (optional)": "Salg pr. omsætningskonto (valgfrit)",
  "Products with a revenue account can be booked on their own sales account, for example food and drinks apart. Not chosen: the account for the VAT rate is used.":
    "Varer med en omsætningskonto kan bogføres på deres egen salgskonto, fx mad og drikke hver for sig. Ikke valgt: kontoen for momssatsen bruges.",
  "{name}: sales with {rate}% VAT": "{name}: salg med {rate} % moms",
  "Discounts and refunds": "Rabatter og returvarer",
  "Book discounts on their own account (sales are then booked before discount)": "Bogfør rabatter på egen konto (salg bogføres så før rabat)",
  "Discounts with {rate}% VAT": "Rabatter med {rate} % moms",
  "Book refunds on their own account": "Bogfør returvarer på egen konto",
  "Refunds with {rate}% VAT": "Returvarer med {rate} % moms",
  "Cash in the drawer": "Kontanter i kasseskuffen",
  "Cash drawer": "Kasseskuffe",
  "Usually the same account as cash payments.": "Som regel samme konto som kontantbetalinger.",
  "Cash put in comes from": "Indbetalte kontanter kommer fra",
  "Cash taken out goes to": "Udtagne kontanter går til",
  "Shortages and surpluses when a shift is closed.": "Mangler og overskud, når en vagt lukkes.",
  "VAT rounding differences": "Momsafrunding",
  "The till rounds VAT per item, e-conomic per voucher line. A difference of a few øre is booked on this output VAT account. Not chosen: such a Z-report is held back.":
    "Kassen afrunder moms pr. vare, e-conomic pr. bilagslinje. En forskel på få øre bogføres på denne salgsmomskonto. Ikke valgt: sådan en Z-rapport holdes tilbage.",
  Stock: "Lager",
  "Cost of goods sold": "Vareforbrug",
  "Stock (balance sheet)": "Varelager (balance)",
  "Stock adjustments (waste and counts)": "Lagerregulering (svind og optælling)",

  // Notifications
  "Stock adjustments of {day} were not sent to e-conomic": "Lagerreguleringer {day} blev ikke sendt til e-conomic",
  "Stock adjustments of {day} were not booked: the period is closed in e-conomic": "Lagerreguleringer {day} blev ikke bogført: perioden er lukket i e-conomic",
  "Z-report {number} was not booked: the period is closed in e-conomic": "Z-rapport {number} blev ikke bogført: perioden er lukket i e-conomic",
  "Choose e-conomic accounts for Z-report {number}": "Vælg konti i e-conomic til Z-rapport {number}",
};
