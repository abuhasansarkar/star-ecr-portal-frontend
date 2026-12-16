self.addEventListener("push", event => {
  const da = self.navigator.language?.startsWith("da");
  event.waitUntil(self.registration.showNotification("StarPay", {
    body: da ? "Du har nye beskeder i StarPay." : "You have new notifications in StarPay.",
    tag: "starpay-merchant-alerts"
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/dashboard"));
});
