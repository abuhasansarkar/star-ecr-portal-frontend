import { serverErrorPatternsDa, serverErrorsDa } from "./serverErrors";

/**
 * Danish text for the API's most common error messages. The server answers in English; the portal
 * shows these instead when Danish is chosen. Messages not listed here are shown as the server sent them.
 */
export const serverMessagesDa: Record<string, string> = {
  ...serverErrorsDa,

  // Sign-in and access
  "Unauthorized. Please sign in to access this resource.": "Du er ikke logget ind. Log ind for at fortsætte.",
  "Invalid or expired session": "Din session er udløbet. Log ind igen.",
  "Your access to this company has been removed. Ask the account owner.": "Din adgang til virksomheden er fjernet. Kontakt kontoens ejer.",
  "Your access has been temporarily disabled. Contact the account owner.": "Din adgang er midlertidigt slået fra. Kontakt kontoens ejer.",
  "Your access to this company has expired. Contact the account owner.": "Din adgang til virksomheden er udløbet. Kontakt kontoens ejer.",
  "Your company requires two-factor sign-in. Set it up under Settings before you continue.":
    "Din virksomhed kræver totrinslogin. Slå det til under Indstillinger, før du fortsætter.",
  "Only the owner or an administrator can change the two-factor rule for the team.": "Kun ejeren eller en administrator kan ændre reglen om totrinslogin for teamet.",
  "Invalid or expired verification code. Please check your email or request a new code.": "Koden er forkert eller udløbet. Tjek din e-mail, eller bed om en ny kode.",
  "Too many wrong attempts. Request a new code.": "For mange forkerte forsøg. Bed om en ny kode.",
  "Validation failed": "Nogle felter er ikke udfyldt korrekt",
  "Failed to deliver verification email. Please try again shortly.": "Bekræftelsesmailen kunne ikke sendes. Prøv igen om lidt.",
  "Failed to deliver the email. Please try again shortly.": "E-mailen kunne ikke sendes. Prøv igen om lidt.",
  "CVR registry service is currently unreachable.": "CVR-registret kan ikke nås lige nu. Prøv igen senere.",
  "This email already has a StarPay account.": "Denne e-mail har allerede en StarPay-konto.",
  "This email already has a StarPay account. Invite a different email address.": "Denne e-mail har allerede en StarPay-konto. Inviter en anden e-mailadresse.",

  // Team invitations
  "This invitation link is not valid.": "Invitationslinket er ikke gyldigt.",
  "This invitation has expired. Ask for a new one.": "Invitationen er udløbet. Bed om en ny.",
  "This invitation was withdrawn. Ask for a new one.": "Invitationen er trukket tilbage. Bed om en ny.",
  "This invitation has already been used.": "Invitationen er allerede brugt.",
  "This invitation has already been used. Sign in instead.": "Invitationen er allerede brugt. Log ind i stedet.",
  "Choose a valid role.": "Vælg en gyldig rolle.",

  // Catalog, stock and settings
  "Product not found.": "Varen blev ikke fundet.",
  "Category not found.": "Kategorien blev ikke fundet.",
  "Branch not found.": "Butikken blev ikke fundet.",
  "POS register not found.": "Kassen blev ikke fundet.",
  "Staff account not found.": "Medarbejderen blev ikke fundet.",
  "Turn on stock tracking for this product first.": "Slå lagerstyring til for varen først.",
  "VAT rates cannot be deleted. Deactivate it instead.": "Momssatser kan ikke slettes. Deaktiver den i stedet.",
  "Revenue accounts cannot be deleted. Deactivate it instead.": "Omsætningskonti kan ikke slettes. Deaktiver den i stedet.",
  "A correction cannot be zero.": "En rettelse kan ikke være nul.",

  // e-conomic
  "e-conomic is not set up on this StarPay server yet.": "e-conomic er endnu ikke sat op på denne StarPay-server.",
  "Connect e-conomic first.": "Forbind e-conomic først.",
  "e-conomic no longer accepts this connection. Connect again.": "e-conomic accepterer ikke længere forbindelsen. Forbind igen.",
  "e-conomic is not answering right now. Try again in a few minutes.": "e-conomic svarer ikke lige nu. Prøv igen om et par minutter.",
  "This Z-report has already been sent to e-conomic.": "Z-rapporten er allerede sendt til e-conomic.",
  "This Z-report is already being sent.": "Z-rapporten er ved at blive sendt.",
  "This Z-report has no sales to book.": "Z-rapporten har intet salg at bogføre.",
  "Sales and payments on this Z-report do not add up, so it was not sent. Contact StarPay support.": "Salg og betalinger på Z-rapporten stemmer ikke, så den blev ikke sendt. Kontakt StarPay.",
  "Choose e-conomic accounts for everything on this Z-report first.": "Vælg først konti i e-conomic til alt på Z-rapporten.",
  "Choose a journal from e-conomic.": "Vælg en kassekladde fra e-conomic.",
  "The connection was changed. Reload the page and try again.": "Forbindelsen er ændret. Genindlæs siden, og prøv igen.",
  "Start the connection again from the portal.": "Start forbindelsen igen fra portalen.",

  // Dinero
  "Dinero is not set up on this StarPay server yet.": "Dinero er endnu ikke sat op på denne StarPay-server.",
  "Connect Dinero first.": "Forbind Dinero først.",
  "Dinero no longer accepts this connection. Connect again.": "Dinero accepterer ikke længere forbindelsen. Forbind igen.",
  "Dinero is not answering right now. Try again in a few minutes.": "Dinero svarer ikke lige nu. Prøv igen om et par minutter.",
  "Dinero did not answer, so StarPay cannot tell whether the voucher was created. Look for it in Dinero before you send the Z-report again.":
    "Dinero svarede ikke, så StarPay kan ikke se, om bilaget blev oprettet. Se efter det i Dinero, før du sender Z-rapporten igen.",
  "This Z-report has already been sent to Dinero.": "Z-rapporten er allerede sendt til Dinero.",
  "Choose Dinero accounts for everything on this Z-report first.": "Vælg først konti i Dinero til alt på Z-rapporten.",
  "StarPay cannot tell whether an earlier attempt reached Dinero. Look for the Z-report in Dinero first.":
    "StarPay kan ikke se, om et tidligere forsøg nåede frem til Dinero. Se efter Z-rapporten i Dinero først.",
  "Only a Z-report whose arrival in Dinero is uncertain can be marked as sent.": "Kun en Z-rapport, hvor det er uvist, om den kom frem til Dinero, kan markeres som sendt.",
  "Visma did not give StarPay lasting access. Connect again and accept all the access StarPay asks for.":
    "Visma gav ikke StarPay varig adgang. Forbind igen, og accepter al den adgang, StarPay beder om.",
  "This Visma login has no Dinero company.": "Dette Visma-login har ingen Dinero-virksomhed.",
  "This Dinero company does not have Dinero Pro or Total. StarPay needs one of them to send vouchers.":
    "Denne Dinero-virksomhed har ikke Dinero Pro eller Total. StarPay skal bruge et af dem for at sende bilag.",
  "Choose one of the companies from Dinero.": "Vælg en af virksomhederne fra Dinero.",

  // Customers
  "A customer with this email already exists.": "Der findes allerede en kunde med denne e-mail.",
  "A customer with this phone number already exists.": "Der findes allerede en kunde med dette telefonnummer.",
  "This customer was erased and can no longer be edited.": "Kunden er slettet og kan ikke længere redigeres.",
  "Set a reward threshold in the loyalty settings first.": "Angiv en pointgrænse for belønning i loyalitetsindstillingerne først.",

  // Sales, shifts and payments
  "Transaction has already been refunded.": "Salget er allerede refunderet.",
  "Shift is already closed.": "Vagten er allerede lukket.",
  "This POS register already has an open shift. Close it before opening a new one.": "Kassen har allerede en åben vagt. Luk den, før du åbner en ny.",
  "Pay the overdue invoice before changing plan.": "Betal den forfaldne faktura, før du skifter abonnement.",
};

/** Messages with a name, date or number in them. */
export const serverPatternsDa: [RegExp, (...groups: string[]) => string][] = [
  [/^Your role \((\w+)\) does not allow this\. Ask the account owner\.$/, (role) => `Din rolle (${role}) giver ikke adgang til dette. Spørg kontoens ejer.`],
  [/^This staff account expired on (.+)\.$/, (date) => `Medarbejderkontoen udløb den ${date}.`],
  [/^This PIN is too easy to guess/, () => "Denne PIN-kode er for let at gætte (f.eks. 0000 eller 1234). Vælg en anden."],
  [/^e-conomic refused: (.+)$/, (reason) => `e-conomic afviste: ${reason}`],
  [/^e-conomic has no open accounting year for (.+)\.$/, (date) => `e-conomic har intet åbent regnskabsår for ${date}.`],
  [/^Account (\d+) cannot be used in e-conomic\.$/, (n) => `Konto ${n} kan ikke bruges i e-conomic.`],
  [/^Choose a sales VAT code with the rate (.+)%\.$/, (rate) => `Vælg en momskode for salg med satsen ${rate}%.`],
  [/^Dinero refused: (.+)$/, (reason) => `Dinero afviste: ${reason}`],
  [/^Account (\d+) cannot be used in Dinero\.$/, (n) => `Konto ${n} kan ikke bruges i Dinero.`],
  [/^Disconnect (e-conomic|Dinero) before you connect (e-conomic|Dinero)\.$/, (current, next) => `Afbryd forbindelsen til ${current}, før du forbinder ${next}.`],
  ...serverErrorPatternsDa,
];

export function translateServerMessageDa(message: string): string {
  const exact = serverMessagesDa[message];
  if (exact) return exact;
  for (const [re, build] of serverPatternsDa) {
    const m = message.match(re);
    if (m) return build(...m.slice(1));
  }
  return message;
}
