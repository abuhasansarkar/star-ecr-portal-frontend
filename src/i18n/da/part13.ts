/** Danish: Z-reports to Dinero, and texts shared by e-conomic and Dinero. */
export const part13: Record<string, string> = {
  // Panel and connecting
  "Send each Z-report to Dinero as a draft voucher. Your accountant checks and books it there.":
    "Send hver Z-rapport til Dinero som et kladdebilag. Din bogholder kontrollerer og bogfører det dér.",
  "Connect Dinero": "Forbind Dinero",
  "Dinero is not set up on this StarPay server yet.": "Dinero er endnu ikke sat op på denne StarPay-server.",
  "You sign in at Visma and give StarPay access. Nothing is sent until you press Send. The company needs Dinero Pro or Total.":
    "Du logger ind hos Visma og giver StarPay adgang. Intet sendes, før du trykker på Send. Virksomheden skal have Dinero Pro eller Total.",
  "Only the owner or an administrator can connect Dinero.": "Kun ejeren eller en administrator kan forbinde Dinero.",
  "The Dinero connection could not be loaded.": "Forbindelsen til Dinero kunne ikke hentes.",
  "Dinero is connected. Now choose which accounts to book on.": "Dinero er forbundet. Vælg nu, hvilke konti der skal bogføres på.",
  "Your Visma login opens several companies. Choose the one StarPay should send Z-reports to.":
    "Dit Visma-login giver adgang til flere virksomheder. Vælg den, StarPay skal sende Z-rapporter til.",
  "Access was not given in Visma, so Dinero was not connected.": "Der blev ikke givet adgang hos Visma, så Dinero blev ikke forbundet.",
  "Dinero was not connected: the company needs Dinero Pro or Total.": "Dinero blev ikke forbundet: virksomheden skal have Dinero Pro eller Total.",
  "The connection to Dinero took too long or was already used. Press Connect Dinero again.":
    "Forbindelsen til Dinero tog for lang tid eller var allerede brugt. Tryk på Forbind Dinero igen.",
  "Visma refused the connection to Dinero. Contact StarPay support.":
    "Visma afviste forbindelsen til Dinero. Kontakt StarPay support.",
  "Visma did not accept StarPay's request for access to Dinero. Try again, and contact StarPay support if it continues.":
    "Visma accepterede ikke StarPays anmodning om adgang til Dinero. Prøv igen, og kontakt StarPay support, hvis det fortsætter.",
  "Visma did not give StarPay lasting access to Dinero. Contact StarPay support.":
    "Visma gav ikke StarPay varig adgang til Dinero. Kontakt StarPay support.",
  "You signed in, but Dinero did not show StarPay your companies. Try again, and contact StarPay support if it continues.":
    "Du loggede ind, men Dinero viste ikke StarPay dine virksomheder. Prøv igen, og kontakt StarPay support, hvis det fortsætter.",
  "This Visma login has no Dinero company. Sign in with the login you use for Dinero.":
    "Dette Visma-login har ingen Dinero-virksomhed. Log ind med det login, du bruger til Dinero.",
  "You were signed out while connecting Dinero. Try again.": "Du blev logget ud, mens Dinero blev forbundet. Prøv igen.",
  "Dinero was not connected. Try again.": "Dinero blev ikke forbundet. Prøv igen.",
  "Dinero is disconnected.": "Forbindelsen til Dinero er afbrudt.",
  "Dinero could not be disconnected.": "Forbindelsen til Dinero kunne ikke afbrydes.",
  "Disconnect Dinero?": "Vil du afbryde forbindelsen til Dinero?",
  "StarPay deletes its access and stops sending. Vouchers already sent stay in Dinero. You can also remove StarPay's access in your Visma account.":
    "StarPay sletter sin adgang og holder op med at sende. Bilag, der allerede er sendt, bliver i Dinero. Du kan også fjerne StarPays adgang i din Visma-konto.",
  "CVR {cvr}": "CVR {cvr}",
  "No Dinero Pro": "Ingen Dinero Pro",
  Choose: "Vælg",
  "Choose {name}": "Vælg {name}",
  "Company ID {number}": "Firma-ID {number}",
  "Dinero no longer accepts StarPay's access. Connect again to send Z-reports.": "Dinero accepterer ikke længere StarPays adgang. Forbind igen for at sende Z-rapporter.",
  "This Dinero company has a different CVR number than your StarPay account. Check that it is the right company before you send anything.":
    "Denne Dinero-virksomhed har et andet CVR-nummer end din StarPay-konto. Kontrollér, at det er den rigtige virksomhed, før du sender noget.",

  // Z-reports whose arrival is uncertain
  "Check in Dinero": "Tjek i Dinero",
  "Look in Dinero for a voucher with the reference {reference}.": "Se efter et bilag med referencen {reference} i Dinero.",
  "It is in Dinero": "Den er i Dinero",
  "{name} is in Dinero": "{name} er i Dinero",
  "Mark {name} as sent?": "Vil du markere {name} som sendt?",
  "Only do this if you found the voucher with the reference {reference} in Dinero. StarPay will then not send it again.":
    "Gør det kun, hvis du har fundet bilaget med referencen {reference} i Dinero. StarPay sender den så ikke igen.",
  "Mark as sent": "Markér som sendt",
  "{name} is marked as sent.": "{name} er markeret som sendt.",

  // Sending
  "Send {name} to Dinero": "Send {name} til Dinero",
  "Booked on {date}. Nothing is final until your accountant books the draft in Dinero.":
    "Bogføringsdato {date}. Intet er endeligt, før din bogholder bogfører kladden i Dinero.",
  "StarPay cannot tell whether an earlier attempt reached Dinero. Look in Dinero under Bilagsoversigt for a voucher with the reference {reference} before you send it again.":
    "StarPay kan ikke se, om et tidligere forsøg nåede frem til Dinero. Se efter et bilag med referencen {reference} under Bilagsoversigt i Dinero, før du sender den igen.",
  "I have looked in Dinero, and the Z-report is not there.": "Jeg har kigget i Dinero, og Z-rapporten er der ikke.",
  "{name} was sent to Dinero as draft voucher {number}.": "{name} er sendt til Dinero som kladdebilag {number}.",
  "{name} was sent to Dinero as a draft.": "{name} er sendt til Dinero som kladde.",
  "It could not be sent to Dinero.": "Den kunne ikke sendes til Dinero.",
  "Sales are shown including VAT. Dinero works out the VAT from the VAT code.": "Salg vises inkl. moms. Dinero beregner momsen ud fra momskoden.",

  // Accounts
  "Accounts in Dinero": "Konti i Dinero",
  "The accounts could not be fetched from Dinero.": "Kontiene kunne ikke hentes fra Dinero.",
  Accounts: "Konti",
  "Cash and bank accounts": "Kasse- og bankkonti",
  "Dinero has no sales VAT code with this rate.": "Dinero har ingen momskode for salg med denne sats.",

  // Alerts
  "Z-report {number} was not sent to Dinero": "Z-rapport {number} blev ikke sendt til Dinero",
  "Check in Dinero whether Z-report {number} arrived": "Tjek i Dinero, om Z-rapport {number} kom frem",
  "The connection to Dinero has stopped working": "Forbindelsen til Dinero virker ikke længere",

  // Activity log (e-conomic and Dinero)
  "Bookkeeping connection": "Forbindelse til regnskabsprogram",
  "Bookkeeping accounts": "Konti i regnskabsprogram",
  "Z-reports to bookkeeping": "Z-rapporter til regnskabsprogram",
  "Marked as sent": "Markeret som sendt",
};
