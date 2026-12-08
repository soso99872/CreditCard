// Google Analytics：只在正式站送資料，預覽站、本機、測試不送（免得數字被灌）
if (location.hostname === "creditcardpick.pages.dev") {
  const id = "G-JC8BJV7K63";
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.append(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag("js", new Date());
  gtag("config", id);
}
