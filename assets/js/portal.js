/* Partnerportaal: uitbreiding van het bestaande #account-gedeelte. */
(function(w){
  var SECTIONS = [
    ["dashboard","Dashboard"],
    ["bestellingen","Bestellingen"],
    ["facturen","Facturen en betalen"],
    ["claims","Retouren en claims"],
    ["lijsten","Bestellijsten"],
    ["documenten","Documenten en certificaten"],
    ["niveau","Partnerniveau"],
    ["preorder","Pre-orderen"],
    ["voorraad","Inkomende voorraad"],
    ["aanvragen","Product aanvragen"],
    ["bedrijf","Bedrijfsgegevens"],
    ["adressen","Afleveradressen"],
    ["gebruikers","Gebruikers en rechten"],
    ["meldingen","Meldingen"],
    ["wachtwoord","Wachtwoord"],
    ["admin","Beheer THH"]
  ];
  var LEVELS = {
    1: { name: "Partner", min: 0, benefits: ["Groothandelsprijzen na goedkeuring", "Bestellen vanaf € 500", "Levering uit eigen voorraad"] },
    2: { name: "Preferred", min: 10000, benefits: ["Vaste accountmanager", "Prioriteit bij nieuwe launches", "Maandelijkse voorraadupdate"] },
    3: { name: "Select", min: 25000, benefits: ["Extra 2% partnerkorting", "Pre-order op schaarse artikelen", "Marketingkit per kwartaal"] },
    4: { name: "Elite", min: 50000, benefits: ["Extra 4% partnerkorting", "Eigen prijsafspraken per merk", "Gezamenlijke retailacties"] }
  };

  function eur(n){
    var x = Number(n || 0);
    var s = Math.abs(x).toFixed(2).split(".");
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (x < 0 ? "- " : "") + "€ " + s[0] + "," + s[1];
  }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function session(){
    try{
      var raw = localStorage.getItem("thheAccount") || sessionStorage.getItem("thheAccount");
      return raw ? JSON.parse(raw) : null;
    }catch(e){ return null; }
  }
  function data(){ return w.THHEPortalData.load(); }
  function save(d){ w.THHEPortalData.save(d); }
  function hashSection(){
    var h = (location.hash || "").split("?")[1] || "";
    var p = new URLSearchParams(h);
    return p.get("sectie") || "dashboard";
  }
  function statusPill(s){
    var map = { paid:["ok","Betaald"], open:["warn","Open"], overdue:["bad","Vervallen"], shipped:["warn","Verzonden"], delivered:["ok","Geleverd"], awaiting_payment:["bad","Wacht op betaling"], processing:["warn","In behandeling"] };
    var m = map[s] || ["", s];
    return '<span class="pill ' + m[0] + '">' + esc(m[1]) + '</span>';
  }
  function canSee(role, section){
    if(section === "admin") return !!(session() && session().portalAdmin);
    if(role === "Alleen facturen") return ["dashboard","facturen","documenten","bedrijf","meldingen","wachtwoord"].indexOf(section) > -1;
    if(role === "Inkoper") return section !== "gebruikers" && section !== "admin";
    return true;
  }

  var adapters = {
    mode: "sample",
    dashboard: function(){ return Promise.resolve(data()); },
    payInvoice: function(inv){
      return fetch("https://thehealthhouse.nl/wp-json/thhe/v1/portal/invoices/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-THHE-Token": (localStorage.getItem("thheToken") || sessionStorage.getItem("thheToken") || "") },
        body: JSON.stringify({ invoice: inv.no, amount: inv.open })
      }).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; })
        .then(function(live){
          if(live && live.checkout && live.provider !== "sample") return live;
          return { provider: "sample", checkout: "#account?sectie=facturen&voorbeeld=1&factuur=" + encodeURIComponent(inv.no), message: "Voorbeeld-betaallink via de Mollie/Stripe-adapter." };
        });
    }
  };

  function navHtml(role, current){
    return SECTIONS.filter(function(s){ return canSee(role, s[0]); }).map(function(s){
      return '<button type="button" data-sectie="' + s[0] + '" class="' + (s[0] === current ? "active" : "") + '">' + s[1] + "</button>";
    }).join("");
  }

  function dashboardHtml(d){
    var p = d.partner;
    var avail = Math.max(0, p.creditLimit - p.openAmount);
    var recent = d.orders.slice(0, 4).map(function(o){
      return "<tr><td><a href=\"#account?sectie=bestellingen\">" + esc(o.no) + "</a></td><td>" + esc(o.date) + "</td><td>" + eur(o.total) + "</td><td>" + statusPill(o.status) + "</td></tr>";
    }).join("");
    return '<div class="kpi-grid">' +
      '<div class="kpi"><div class="lbl">Openstaand</div><div class="val">' + eur(p.openAmount) + "</div></div>" +
      '<div class="kpi warn"><div class="lbl">Vervallen</div><div class="val">' + eur(p.overdueAmount) + "</div></div>" +
      '<div class="kpi"><div class="lbl">Kredietlimiet</div><div class="val">' + eur(p.creditLimit) + "</div></div>" +
      '<div class="kpi"><div class="lbl">Beschikbaar krediet</div><div class="val">' + eur(avail) + "</div></div>" +
      "</div>" +
      '<div class="portal-card"><h3>Partnerniveau ' + p.level + " · " + esc(LEVELS[p.level].name) + "</h3>" +
      "<p class=\"muted\">Betaling altijd vooruit. Minimum bestelbedrag € 500. Vanaf € 4.000 extra 5% korting. Gemengde orders en fulfilment zijn mogelijk. Levering ca. 1 werkdag in Amsterdam en ca. 5 werkdagen naar Griekenland.</p>" +
      '<div class="portal-actions"><a class="btn-navy" href="#catalogus">Naar de catalogus</a><a class="btn-line" href="#account?sectie=facturen">Facturen betalen</a></div></div>' +
      '<div class="portal-card"><h3>Recente bestellingen</h3><div class="table-wrap"><table class="portal-table"><thead><tr><th>Order</th><th>Datum</th><th>Bedrag</th><th>Status</th></tr></thead><tbody>' + recent + "</tbody></table></div></div>";
  }

  function ordersHtml(d){
    var rows = d.orders.map(function(o){
      var inv = (o.invoices || []).map(function(no){ return '<a href="#account?sectie=facturen&factuur=' + encodeURIComponent(no) + '">' + esc(no) + "</a>"; }).join(", ") || "—";
      var track = o.tracking ? '<a href="' + esc(o.tracking.url) + '" target="_blank" rel="noopener">' + esc(o.tracking.code) + "</a>" : "—";
      var src = o.source === "extern" ? "Buiten portaal" : "Portaal";
      return "<tr><td>" + esc(o.no) + '<div class="muted">' + src + "</div></td><td>" + esc(o.date) + "</td><td>" + o.items + "</td><td>" + eur(o.total) + "</td><td>" + statusPill(o.status) + "</td><td>" + track + "</td><td>" + inv + "</td><td><button type=\"button\" class=\"btn-line\" data-reorder=\"" + esc(o.no) + "\">Herbestellen</button></td></tr>";
    }).join("");
    return '<div class="portal-card"><h3>Bestellingen</h3><p class="muted">Ook orders die buiten het portaal zijn geplaatst staan hier, inclusief de bijbehorende facturen.</p><div class="table-wrap"><table class="portal-table"><thead><tr><th>Order</th><th>Datum</th><th>Artikelen</th><th>Bedrag</th><th>Status</th><th>Track &amp; trace</th><th>Facturen</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
  }

  function invoicesHtml(d){
    var params = new URLSearchParams((location.hash.split("?")[1] || ""));
    var focus = params.get("factuur");
    var note = params.get("voorbeeld") ? '<div class="notice">Voorbeeld-betaallink voor ' + esc(params.get("factuur") || "") + ". Live gebruikt de Mollie- of Stripe-adapter; er staan geen betaalsleutels in de website.</div>" : "";
    function block(title, list){
      if(!list.length) return "";
      var rows = list.map(function(inv){
        var pay = inv.open > 0 ? '<button type="button" class="btn-navy" data-pay-inv="' + esc(inv.no) + '">Betaal nu</button>' : "";
        return "<tr" + (focus === inv.no ? ' style="background:#EAF0FA"' : "") + "><td>" + esc(inv.no) + "</td><td><a href=\"#account?sectie=bestellingen\">" + esc(inv.orderNo) + "</a></td><td>" + esc(inv.date) + "</td><td>" + esc(inv.due) + "</td><td>" + eur(inv.amount) + "</td><td>" + eur(inv.open) + "</td><td>" + statusPill(inv.status) + '</td><td><button type="button" class="btn-line" data-pdf="' + esc(inv.no) + '">PDF</button> ' + pay + "</td></tr>";
      }).join("");
      return '<div class="portal-card"><h3>' + title + '</h3><div class="table-wrap"><table class="portal-table"><thead><tr><th>Factuur</th><th>Order</th><th>Datum</th><th>Vervaldatum</th><th>Bedrag</th><th>Open</th><th>Status</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
    }
    return note +
      block("Open facturen", d.invoices.filter(function(i){ return i.status === "open"; })) +
      block("Vervallen facturen", d.invoices.filter(function(i){ return i.status === "overdue"; })) +
      block("Betaalde facturen", d.invoices.filter(function(i){ return i.status === "paid"; }));
  }

  function claimsHtml(d){
    var opts = d.orders.map(function(o){ return '<option value="' + esc(o.no) + '">' + esc(o.no) + "</option>"; }).join("");
    var rows = d.claims.map(function(c){
      return "<tr><td>" + esc(c.ref) + "</td><td>" + esc(c.line) + "</td><td>" + esc(c.reason) + "</td><td>" + statusPill(c.status === "in behandeling" ? "processing" : "delivered") + "</td><td>" + (c.photo ? "Foto toegevoegd" : "—") + "</td></tr>";
    }).join("");
    return '<div class="portal-card"><h3>Nieuwe claim</h3><form id="claimForm" class="form-grid"><div><label>Order of factuur</label><select name="ref">' + opts + d.invoices.map(function(i){ return '<option value="' + esc(i.no) + '">' + esc(i.no) + "</option>"; }).join("") + '</select></div><div><label>Orderregel</label><input name="line" required placeholder="Productnaam" /></div><div><label>Reden</label><input name="reason" required /></div><div><label>Foto</label><input name="photo" type="file" accept="image/*" /></div><div><button class="btn-navy" type="submit">Claim indienen</button></div></form></div>' +
      '<div class="portal-card"><h3>Lopende claims</h3><div class="table-wrap"><table class="portal-table"><thead><tr><th>Referentie</th><th>Regel</th><th>Reden</th><th>Status</th><th>Foto</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
  }

  function listsHtml(d){
    return d.lists.map(function(l){
      var items = l.items.map(function(i){ return "<li>" + esc(i.name) + " · " + i.qty + " stuks</li>"; }).join("");
      return '<div class="portal-card"><h3>' + esc(l.name) + "</h3><ul>" + items + '</ul><div class="portal-actions"><button type="button" class="btn-navy" data-reorder-list="' + esc(l.id) + '">In één klik herbestellen</button></div></div>';
    }).join("") + '<div class="portal-card"><h3>Nieuwe lijst</h3><form id="listForm" class="form-grid"><div><label>Naam</label><input name="name" required /></div><div><label>Product</label><input name="item" required /></div><div><button class="btn-navy" type="submit">Lijst opslaan</button></div></form></div>';
  }

  function docsHtml(d){
    var rows = d.documents.map(function(doc){
      return "<tr><td>" + esc(doc.name) + "</td><td>" + esc(doc.type) + "</td><td>" + esc(doc.date) + '</td><td><button type="button" class="btn-line" data-doc="' + esc(doc.id) + '">Download</button></td></tr>';
    }).join("");
    return '<div class="portal-card"><h3>Documenten en certificaten</h3><div class="table-wrap"><table class="portal-table"><thead><tr><th>Document</th><th>Type</th><th>Datum</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
  }

  function levelHtml(d){
    var p = d.partner, cur = LEVELS[p.level], next = LEVELS[p.level + 1];
    var pct = next ? Math.min(100, Math.round(p.yearTurnover / next.min * 100)) : 100;
    var cards = [1,2,3,4].map(function(n){
      return '<div class="tile"><strong>Niveau ' + n + " · " + LEVELS[n].name + "</strong><p class=\"muted\">Vanaf " + eur(LEVELS[n].min) + " jaaromzet</p><ul>" + LEVELS[n].benefits.map(function(b){ return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></div>";
    }).join("");
    return '<div class="portal-card"><h3>Uw niveau: ' + p.level + " · " + esc(cur.name) + "</h3><p>Jaaromzet " + eur(p.yearTurnover) + (next ? " · nog " + eur(Math.max(0, next.min - p.yearTurnover)) + " tot niveau " + (p.level + 1) : " · hoogste niveau") + '</p><div class="level-bar"><span style="width:' + pct + '%"></span></div></div><div class="tile-grid">' + cards + "</div>";
  }

  function preorderHtml(d){
    var rows = d.preorders.map(function(p){ return "<tr><td>" + esc(p.name) + "</td><td>" + esc(p.eta) + "</td><td>" + p.qty + "</td></tr>"; }).join("");
    return '<div class="portal-card"><h3>Pre-order plaatsen</h3><form id="preForm" class="form-grid"><div><label>Product</label><input name="name" required /></div><div><label>Aantal</label><input name="qty" type="number" min="1" value="12" /></div><div><button class="btn-navy" type="submit">Pre-order opslaan</button></div></form></div>' +
      '<div class="portal-card"><h3>Open pre-orders</h3><table class="portal-table"><thead><tr><th>Product</th><th>Verwacht</th><th>Aantal</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }

  function stockHtml(d){
    var rows = d.incoming.map(function(p){ return "<tr><td>" + esc(p.sku) + "</td><td>" + esc(p.name) + "</td><td>" + esc(p.eta) + "</td><td>" + p.qty + "</td></tr>"; }).join("");
    return '<div class="portal-card"><h3>Inkomende voorraad</h3><table class="portal-table"><thead><tr><th>SKU</th><th>Product</th><th>Verwacht</th><th>Aantal</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }

  function requestHtml(d){
    var rows = d.requests.map(function(r){ return "<tr><td>" + esc(r.name) + "</td><td>" + esc(r.status) + "</td></tr>"; }).join("");
    return '<div class="portal-card"><h3>Product aanvragen</h3><form id="reqForm" class="form-grid"><div><label>Merk en product</label><input name="name" required /></div><div><label>Toelichting</label><input name="note" /></div><div><button class="btn-navy" type="submit">Aanvraag versturen</button></div></form></div>' +
      '<div class="portal-card"><h3>Eerdere aanvragen</h3><table class="portal-table"><thead><tr><th>Product</th><th>Status</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }

  function companyHtml(d){
    var p = d.partner;
    return '<div class="portal-card"><h3>Bedrijfsgegevens</h3><form id="companyForm" class="form-grid">' +
      "<div><label>Bedrijf</label><input name=\"company\" value=\"" + esc(p.company) + "\" /></div>" +
      "<div><label>KVK</label><input name=\"kvk\" value=\"" + esc(p.kvk) + "\" /></div>" +
      "<div><label>Btw</label><input name=\"vat\" value=\"" + esc(p.vat) + "\" /></div>" +
      "<div><label>Telefoon</label><input name=\"phone\" value=\"" + esc(p.phone) + "\" /></div>" +
      "<div><label>Straat</label><input name=\"street\" value=\"" + esc(p.street) + "\" /></div>" +
      "<div><label>Postcode</label><input name=\"postcode\" value=\"" + esc(p.postcode) + "\" /></div>" +
      "<div><label>Plaats</label><input name=\"city\" value=\"" + esc(p.city) + "\" /></div>" +
      '<div><button class="btn-navy" type="submit">Opslaan</button></div></form></div>';
  }

  function addressHtml(d){
    var rows = d.addresses.map(function(a){
      return "<tr><td>" + esc(a.label) + (a.default ? " · standaard" : "") + "</td><td>" + esc(a.name) + "</td><td>" + esc(a.street) + ", " + esc(a.postcode) + " " + esc(a.city) + "</td></tr>";
    }).join("");
    return '<div class="portal-card"><h3>Afleveradressen</h3><table class="portal-table"><thead><tr><th>Label</th><th>Naam</th><th>Adres</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="portal-card"><h3>Adres toevoegen</h3><form id="addrForm" class="form-grid"><div><label>Label</label><input name="label" required /></div><div><label>Straat</label><input name="street" required /></div><div><label>Postcode</label><input name="postcode" required /></div><div><label>Plaats</label><input name="city" required /></div><div><button class="btn-navy" type="submit">Adres opslaan</button></div></form></div>';
  }

  function usersHtml(d){
    var rows = d.users.map(function(u){ return "<tr><td>" + esc(u.name) + "</td><td>" + esc(u.email) + "</td><td>" + esc(u.role) + "</td><td>" + esc(u.status) + "</td></tr>"; }).join("");
    return '<div class="portal-card"><h3>Gebruikers en rechten</h3><p class="muted">Rollen: Inkoper, Alleen facturen, Beheerder.</p><table class="portal-table"><thead><tr><th>Naam</th><th>E-mail</th><th>Rol</th><th>Status</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="portal-card"><h3>Collega uitnodigen</h3><form id="inviteForm" class="form-grid"><div><label>Naam</label><input name="name" required /></div><div><label>E-mail</label><input name="email" type="email" required /></div><div><label>Rol</label><select name="role"><option>Inkoper</option><option>Alleen facturen</option><option>Beheerder</option></select></div><div><button class="btn-navy" type="submit">Uitnodiging versturen</button></div></form></div>';
  }

  function notesHtml(d){
    return '<div class="portal-card"><h3>Meldingen</h3>' + d.notifications.map(function(n){
      return '<div class="notice">' + esc(n.date) + " · " + esc(n.text) + (n.read ? "" : " · nieuw") + "</div>";
    }).join("") + "</div>";
  }

  function passwordHtml(){
    return '<div class="portal-card"><h3>Wachtwoord</h3><form class="site-form" id="pwForm"><div class="form-group"><label for="pwCur">Huidig wachtwoord</label><input id="pwCur" type="password" autocomplete="current-password" required /></div><div class="form-group"><label for="pwNew">Nieuw wachtwoord (min. 10 tekens)</label><input id="pwNew" type="password" autocomplete="new-password" required /></div><div class="form-group"><label for="pwNew2">Herhaal nieuw wachtwoord</label><input id="pwNew2" type="password" autocomplete="new-password" required /></div><button type="submit" class="btn-navy">Wachtwoord wijzigen</button> <span class="form-msg" id="pwMsg"></span></form><p class="muted">In de demomodus wordt het wachtwoord niet naar de server gestuurd.</p></div>';
  }

  function adminHtml(d){
    var rows = d.adminPartners.map(function(p){
      return "<tr><td>" + esc(p.company) + "</td><td>" + esc(p.email) + "</td><td>" + esc(p.status) + "</td><td><input data-level=\"" + esc(p.id) + "\" type=\"number\" min=\"1\" max=\"4\" value=\"" + p.level + "\" style=\"width:64px\" /></td><td><input data-credit=\"" + esc(p.id) + "\" type=\"number\" min=\"0\" value=\"" + p.creditLimit + "\" style=\"width:100px\" /></td><td>" + (p.status === "wachtend" ? '<button type="button" class="btn-navy" data-approve="' + esc(p.id) + '">Goedkeuren</button>' : "—") + "</td></tr>";
    }).join("");
    return '<div class="portal-card"><h3>THH-beheer</h3><p class="muted">Partners goedkeuren, niveau en kredietlimiet zetten, documenten uploaden.</p><div class="table-wrap"><table class="portal-table"><thead><tr><th>Bedrijf</th><th>E-mail</th><th>Status</th><th>Niveau</th><th>Krediet</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div><div class="portal-actions"><button type="button" class="btn-navy" id="adminSave">Wijzigingen opslaan</button></div></div>' +
      '<div class="portal-card"><h3>Document uploaden</h3><form id="adminDocForm" class="form-grid"><div><label>Naam</label><input name="name" required /></div><div><label>Bestand</label><input name="file" type="file" /></div><div><button class="btn-navy" type="submit">Uploaden</button></div></form></div>';
  }

  function sectionHtml(section, d){
    if(section === "bestellingen") return ordersHtml(d);
    if(section === "facturen") return invoicesHtml(d);
    if(section === "claims") return claimsHtml(d);
    if(section === "lijsten") return listsHtml(d);
    if(section === "documenten") return docsHtml(d);
    if(section === "niveau") return levelHtml(d);
    if(section === "preorder") return preorderHtml(d);
    if(section === "voorraad") return stockHtml(d);
    if(section === "aanvragen") return requestHtml(d);
    if(section === "bedrijf") return companyHtml(d);
    if(section === "adressen") return addressHtml(d);
    if(section === "gebruikers") return usersHtml(d);
    if(section === "meldingen") return notesHtml(d);
    if(section === "wachtwoord") return passwordHtml();
    if(section === "admin") return adminHtml(d);
    return dashboardHtml(d);
  }

  function downloadText(name, text){
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }

  function bind(root){
    root.querySelectorAll("[data-sectie]").forEach(function(btn){
      btn.addEventListener("click", function(){ location.hash = "#account?sectie=" + btn.getAttribute("data-sectie"); });
    });
    root.querySelectorAll("[data-pay-inv]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var no = btn.getAttribute("data-pay-inv");
        var inv = data().invoices.filter(function(i){ return i.no === no; })[0];
        adapters.payInvoice(inv).then(function(res){ location.hash = res.checkout.replace("https://thheurope.com/", ""); });
      });
    });
    root.querySelectorAll("[data-pdf]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var no = btn.getAttribute("data-pdf");
        var inv = data().invoices.filter(function(i){ return i.no === no; })[0];
        downloadText(no + ".txt", "THH Europe B.V.\nFactuur " + no + "\nOrder " + inv.orderNo + "\nBedrag " + eur(inv.amount) + "\nStatus " + inv.status + "\nBetaling altijd vooruit.\n");
      });
    });
    root.querySelectorAll("[data-doc]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var doc = data().documents.filter(function(d){ return d.id === btn.getAttribute("data-doc"); })[0];
        downloadText(doc.name.replace(/\s+/g, "-") + ".txt", doc.name + "\n" + doc.type + "\n" + doc.date + "\n");
      });
    });
    root.querySelectorAll("[data-reorder]").forEach(function(btn){
      btn.addEventListener("click", function(){ alert("Bestelling " + btn.getAttribute("data-reorder") + " is klaargezet om te herbestellen."); location.hash = "#catalogus"; });
    });
    root.querySelectorAll("[data-reorder-list]").forEach(function(btn){
      btn.addEventListener("click", function(){ alert("Bestellijst is klaargezet. Controleer de catalogus en reken af."); location.hash = "#catalogus"; });
    });
    var claimForm = root.querySelector("#claimForm");
    if(claimForm) claimForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.claims.unshift({ id: "c" + Date.now(), ref: claimForm.ref.value, line: claimForm.line.value, reason: claimForm.reason.value, status: "in behandeling", photo: !!(claimForm.photo.files && claimForm.photo.files.length) });
      save(d); render();
    });
    var listForm = root.querySelector("#listForm");
    if(listForm) listForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.lists.push({ id: "l" + Date.now(), name: listForm.name.value, items: [{ name: listForm.item.value, qty: 1 }] });
      save(d); render();
    });
    var preForm = root.querySelector("#preForm");
    if(preForm) preForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.preorders.unshift({ id: "p" + Date.now(), name: preForm.name.value, eta: "in overleg", qty: +preForm.qty.value || 1 });
      save(d); render();
    });
    var reqForm = root.querySelector("#reqForm");
    if(reqForm) reqForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.requests.unshift({ id: "r" + Date.now(), name: reqForm.name.value, status: "in beoordeling" });
      save(d); render();
    });
    var companyForm = root.querySelector("#companyForm");
    if(companyForm) companyForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      ["company","kvk","vat","phone","street","postcode","city"].forEach(function(k){ d.partner[k] = companyForm[k].value; });
      save(d); render();
    });
    var addrForm = root.querySelector("#addrForm");
    if(addrForm) addrForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.addresses.push({ id: "a" + Date.now(), label: addrForm.label.value, name: d.partner.company, street: addrForm.street.value, postcode: addrForm.postcode.value, city: addrForm.city.value, country: "NL", default: false });
      save(d); render();
    });
    var inviteForm = root.querySelector("#inviteForm");
    if(inviteForm) inviteForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.users.push({ id: "u" + Date.now(), name: inviteForm.name.value, email: inviteForm.email.value, role: inviteForm.role.value, status: "uitgenodigd" });
      save(d); render();
    });
    var adminSave = root.querySelector("#adminSave");
    if(adminSave) adminSave.addEventListener("click", function(){
      var d = data();
      d.adminPartners.forEach(function(p){
        var lv = root.querySelector('[data-level="' + p.id + '"]');
        var cr = root.querySelector('[data-credit="' + p.id + '"]');
        if(lv) p.level = +lv.value;
        if(cr) p.creditLimit = +cr.value;
      });
      save(d); render();
    });
    root.querySelectorAll("[data-approve]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var d = data();
        d.adminPartners.forEach(function(p){ if(p.id === btn.getAttribute("data-approve")) p.status = "goedgekeurd"; });
        save(d); render();
      });
    });
    var adminDocForm = root.querySelector("#adminDocForm");
    if(adminDocForm) adminDocForm.addEventListener("submit", function(e){
      e.preventDefault();
      var d = data();
      d.documents.unshift({ id: "d" + Date.now(), name: adminDocForm.name.value, type: "Upload", date: new Date().toISOString().slice(0,10) });
      save(d); render();
    });
  }

  function render(){
    var root = document.getElementById("portalRoot");
    var acc = session();
    if(!root || !acc) return;
    var d = data();
    if(acc.company) d.partner.company = acc.company;
    if(acc.email) d.partner.email = acc.email;
    var role = acc.portalRole || d.partner.role || "Beheerder";
    var section = hashSection();
    if(!canSee(role, section)) section = "dashboard";
    var welcome = document.getElementById("acctWelcome");
    if(welcome) welcome.textContent = "Partnerportaal · " + (d.partner.company || "");
    root.innerHTML = '<div class="portal-shell"><div class="portal-top"><div class="container"><div class="portal-wordmark">THH EUROPE<span>WHOLESALE SUPPLEMENTS</span></div><div class="portal-user">' + esc(d.partner.company) + "<br/>" + esc(role) + " · niveau " + d.partner.level + '</div></div></div><div class="container"><div class="portal-layout"><nav class="portal-nav">' + navHtml(role, section) + '</nav><div class="portal-main">' + sectionHtml(section, d) + '<div class="portal-actions"><button class="btn-line" id="portalLogoutBtn" type="button">Uitloggen</button></div></div></div></div></div>';
    bind(root);
    var logout = document.getElementById("portalLogoutBtn");
    if(logout) logout.addEventListener("click", function(){
      var orig = document.getElementById("logoutBtn");
      if(orig) orig.click();
      else {
        try{ [localStorage, sessionStorage].forEach(function(s){ s.removeItem("thheToken"); s.removeItem("thheAccount"); }); }catch(e){}
        location.hash = "#home";
      }
    });
  }

  w.THHEPortal = {
    render: render,
    isDemoLogin: function(email, password){
      var users = w.THHEPortalData.demoUsers;
      return !!(users[email] && password === w.THHEPortalData.demoPassword);
    },
    demoAccount: function(email){
      var u = w.THHEPortalData.demoUsers[email];
      var d = w.THHEPortalData.load();
      return {
        company: u.admin ? "THH Europe B.V." : d.partner.company,
        email: email,
        no: d.partner.no,
        role: u.admin ? "admin" : "customer",
        portalRole: u.role,
        portalAdmin: !!u.admin,
        discount: 0
      };
    }
  };

  w.addEventListener("hashchange", function(){
    if((location.hash || "").indexOf("#account") === 0 && session()) render();
  });
})(window);
