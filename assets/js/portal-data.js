/* Voorbeelddata voor het partnerportaal. Live bronnen: Moneybird + WooCommerce via adapters. */
(function(w){
  var KEY = "thhePortalSample";
  function clone(x){ return JSON.parse(JSON.stringify(x)); }

  var seed = {
    partner: {
      company: "Atlas Nutrition B.V.",
      no: "THHE-10482",
      contact: "Sanne de Vries",
      email: "partner@demo.thheurope.com",
      kvk: "81234567",
      vat: "NL812345678B01",
      phone: "020-1234567",
      level: 2,
      yearTurnover: 18640,
      nextLevelAt: 25000,
      creditLimit: 7500,
      openAmount: 2148.50,
      overdueAmount: 640.00,
      payment: "vooruit",
      role: "Beheerder",
      street: "Keizersgracht 120",
      postcode: "1015 CW",
      city: "Amsterdam",
      country: "NL"
    },
    addresses: [
      { id: "a1", label: "Hoofdmagazijn", name: "Atlas Nutrition B.V.", street: "Keizersgracht 120", postcode: "1015 CW", city: "Amsterdam", country: "NL", default: true },
      { id: "a2", label: "Winkel Rotterdam", name: "Atlas Nutrition Rotterdam", street: "Meent 88", postcode: "3011 JP", city: "Rotterdam", country: "NL", default: false }
    ],
    users: [
      { id: "u1", name: "Sanne de Vries", email: "partner@demo.thheurope.com", role: "Beheerder", status: "actief" },
      { id: "u2", name: "Milan Bakker", email: "inkoop@atlasnutrition.example", role: "Inkoper", status: "actief" },
      { id: "u3", name: "Noor Jansen", email: "facturen@atlasnutrition.example", role: "Alleen facturen", status: "uitgenodigd" }
    ],
    orders: [
      { no: "THHE-26091", date: "2026-12-18", source: "portal", status: "shipped", items: 18, total: 1260.40, tracking: { code: "3STHHE26091", url: "https://jouw.postnl.nl/track-and-trace/3STHHE26091" }, invoices: ["F-2026-1182"] },
      { no: "THHE-26077", date: "2026-12-11", source: "portal", status: "delivered", items: 9, total: 842.10, tracking: { code: "3STHHE26077", url: "https://jouw.postnl.nl/track-and-trace/3STHHE26077" }, invoices: ["F-2026-1164"] },
      { no: "WC-88421", date: "2026-12-04", source: "extern", status: "delivered", items: 24, total: 1988.00, tracking: { code: "3SWC88421NL", url: "https://jouw.postnl.nl/track-and-trace/3SWC88421NL" }, invoices: ["F-2026-1140"] },
      { no: "THHE-26040", date: "2026-11-21", source: "portal", status: "awaiting_payment", items: 12, total: 640.00, tracking: null, invoices: ["F-2026-1102"] }
    ],
    invoices: [
      { id: "i1", no: "F-2026-1182", orderNo: "THHE-26091", date: "2026-12-18", due: "2026-12-18", amount: 1260.40, open: 1260.40, status: "open" },
      { id: "i2", no: "F-2026-1164", orderNo: "THHE-26077", date: "2026-12-11", due: "2026-12-11", amount: 842.10, open: 0, status: "paid" },
      { id: "i3", no: "F-2026-1140", orderNo: "WC-88421", date: "2026-12-04", due: "2026-12-04", amount: 1988.00, open: 0, status: "paid" },
      { id: "i4", no: "F-2026-1102", orderNo: "THHE-26040", date: "2026-11-21", due: "2026-11-21", amount: 640.00, open: 640.00, status: "overdue" },
      { id: "i5", no: "F-2026-1090", orderNo: "MB-5521", date: "2026-11-12", due: "2026-11-12", amount: 248.10, open: 248.10, status: "open" }
    ],
    orderLines: {
      "THHE-26091": [{ sku: "ON-WHEY-2KG", name: "Optimum Nutrition Gold Standard Whey 2 kg", qty: 6, unit: 42.50 }, { sku: "USN-CREA-500", name: "USN Creatine 500 g", qty: 12, unit: 11.20 }],
      "THHE-26077": [{ sku: "QNT-BAR", name: "QNT Protein Bar mix", qty: 9, unit: 18.40 }],
      "WC-88421": [{ sku: "BIO-ISO", name: "BioTechUSA Iso Whey Zero 908 g", qty: 24, unit: 22.10 }],
      "THHE-26040": [{ sku: "NOW-D3", name: "NOW Foods D3 2000 IU", qty: 12, unit: 8.90 }],
      "MB-5521": [{ sku: "ADMIN-CORR", name: "Correctie eerdere levering", qty: 1, unit: 248.10 }]
    },
    claims: [
      { id: "c1", ref: "THHE-26077", line: "QNT Protein Bar mix", reason: "Beschadigde omdoos", status: "in behandeling", photo: true }
    ],
    lists: [
      { id: "l1", name: "Wekelijkse whey-aanvulling", items: [{ name: "Optimum Nutrition Gold Standard Whey 2 kg", qty: 6 }, { name: "USN Creatine 500 g", qty: 12 }] },
      { id: "l2", name: "Balie / impulse", items: [{ name: "QNT Protein Bar mix", qty: 10 }] }
    ],
    documents: [
      { id: "d1", name: "COA BioTechUSA Iso Whey Zero", type: "Certificaat", date: "2026-11-02" },
      { id: "d2", name: "Specificatie NOW Foods D3", type: "Specificatie", date: "2026-10-18" },
      { id: "d3", name: "THH Europe leveringsvoorwaarden 2026", type: "Voorwaarden", date: "2026-01-08" }
    ],
    incoming: [
      { sku: "BIO-ISO", name: "BioTechUSA Iso Whey Zero 908 g", eta: "2026-12-30", qty: 240 },
      { sku: "1ST-WHEY", name: "1st Phorm Level-1 Whey", eta: "2027-01-06", qty: 80 }
    ],
    preorders: [
      { id: "p1", name: "Applied Nutrition ABE Pre-Workout 375 g", eta: "2027-01-12", qty: 24 }
    ],
    requests: [
      { id: "r1", name: "Ghost Energy drink 12-pack", status: "in beoordeling" }
    ],
    notifications: [
      { id: "n1", text: "Factuur F-2026-1102 is vervallen. Betaal vooruit om nieuwe orders vrij te geven.", date: "2026-12-22", read: false },
      { id: "n2", text: "Order THHE-26091 is verzonden. Track & trace staat klaar.", date: "2026-12-19", read: false },
      { id: "n3", text: "BioTechUSA Iso Whey Zero komt 30 december binnen.", date: "2026-12-16", read: true }
    ],
    adminPartners: [
      { id: "ap1", company: "Atlas Nutrition B.V.", email: "partner@demo.thheurope.com", status: "goedgekeurd", level: 2, creditLimit: 7500 },
      { id: "ap2", company: "Noord Gym Retail", email: "inkoop@noordgym.example", status: "wachtend", level: 1, creditLimit: 0 },
      { id: "ap3", company: "Aegean Sports Ltd", email: "orders@aegeansports.example", status: "goedgekeurd", level: 3, creditLimit: 15000 }
    ]
  };

  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      if(raw) return JSON.parse(raw);
    }catch(e){}
    return clone(seed);
  }
  function save(data){
    try{ localStorage.setItem(KEY, JSON.stringify(data)); }catch(e){}
  }

  w.THHEPortalData = {
    demoPassword: "PortalDemo2026!",
    demoUsers: {
      "partner@demo.thheurope.com": { role: "Beheerder", admin: false },
      "inkoop@demo.thheurope.com": { role: "Inkoper", admin: false },
      "facturen@demo.thheurope.com": { role: "Alleen facturen", admin: false },
      "beheer@demo.thheurope.com": { role: "Beheerder", admin: true }
    },
    load: load,
    save: save,
    reset: function(){ save(clone(seed)); return load(); },
    seed: seed
  };
})(window);
