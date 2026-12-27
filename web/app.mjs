import {
  createElement,
  Wallet,
  Clock3,
  ArrowRight,
  ArrowUpRight,
  Copy,
  ChevronDown,
  X,
  CircleCheck,
} from "lucide";

import evidence from "../settlements.json" with { type: "json" };
import * as chain from "./chain.mjs";
import { connect, disconnect, sign } from "./wallet.mjs";

const $ = (s) => document.querySelector(s);
const view = $("#view"),
  wallet = $("#wallet");
const explorer = "https://stellar.expert/explorer/testnet/";
const short = (s) => s.slice(0, 6) + "…" + s.slice(-5);
const icons = {
  Wallet,
  Clock3,
  ArrowRight,
  ArrowUpRight,
  Copy,
  ChevronDown,
  X,
  CircleCheck,
};
const icon = (name) => '<i data-icon="' + name + '"></i>';
function decorate() {
  document.querySelectorAll("i[data-icon]").forEach((el) =>
    el.replaceWith(
      createElement(icons[el.dataset.icon], {
        width: 18,
        height: 18,
        "stroke-width": 1.8,
        "aria-hidden": "true",
      }),
    ),
  );
}
const row = (a, b) =>
  '<div class="row"><span>' + a + "</span><strong>" + b + "</strong></div>";
const link = (href, label) =>
  '<a class="text" href="' + href + '">' + label + "</a>";
const accountLink = (a) =>
  '<a class="mono" href="' +
  explorer +
  (a.startsWith("C") ? "contract/" : "account/") +
  a +
  '" target="_blank" rel="noopener" title="' +
  a +
  '">' +
  short(a) +
  icon("ArrowUpRight") +
  "</a>";
const primary = (text, id = "action") =>
  '<button class="primary" id="' +
  id +
  '">' +
  text +
  icon("ArrowRight") +
  "</button>";
const coin = '<b class="coin">$</b> USDC';
const heading = (title, sub) => "<h1>" + title + "</h1><p>" + sub + "</p>";
const amount = (n) =>
  '<div class="total">' + chain.show(n) + " <small>USDC</small></div>";
const home = link("#/", "Create another invoice");
const valid = (id) => /^[1-9]\d{0,19}$/.test(id) && BigInt(id) < 2n ** 64n;
let source = "",
  busy = false,
  version = 0,
  timer;
$("#contract").href = explorer + "contract/" + chain.contract;
function message(text = "", error = false) {
  $("#message").textContent = text;
  $("#message").className = error ? "error" : "";
}
function render(html) {
  view.innerHTML = html;
  decorate();
}
async function run(fn) {
  if (busy) return;
  busy = true;
  view.inert = true;
  wallet.disabled = true;
  $("header").inert = true;
  message("Checking testnet…");
  try {
    await fn();
    message();
  } catch (e) {
    const error =
      e.name === "NotAllowedError" || e.name === "AbortError"
        ? "Passkey cancelled or unavailable. Open the link in your usual browser and try again."
        : e.message || "Unable to complete request.";
    message(error, true);
  } finally {
    busy = false;
    view.inert = false;
    wallet.disabled = false;
    $("header").inert = false;
  }
}
async function authorize() {
  if (source) return source;
  message();
  source = await connect(message);
  $("#wallet span").textContent = short(source);
  return source;
}
wallet.onclick = () => {
  if (source) {
    $("#account").textContent = source;
    $("dialog").showModal();
  } else
    run(async () => {
      await authorize();
      if (location.hash.startsWith("#/share/")) await route();
    });
};
$("#close").onclick = () => $("dialog").close();
$("#disconnect").onclick = async () => {
  const previous = source;
  source = "";
  $("#wallet span").textContent = "Connect wallet";
  $("dialog").close();
  await disconnect(previous).catch(() => {});
  route();
};
async function transact(op) {
  if (source.startsWith("C")) {
    const passkeys = await import("./passkeys.mjs");
    return passkeys.submit(source, op, message);
  }
  return chain.submit(source, op, sign, message);
}
function examples() {
  return (
    '<div class="examples"><span>Paid examples</span><a href="#/example/usdc">USDC ' +
    icon("ArrowUpRight") +
    '</a><a href="#/example/xlm">XLM ' +
    icon("ArrowUpRight") +
    "</a></div>"
  );
}
function example(asset) {
  const direct = asset === "usdc";
  const record = direct ? evidence.direct : evidence.swap;
  const token = direct ? "USDC" : "XLM";
  const paid = BigInt(record.pay.value),
    max = BigInt(record.limit.max);
  const delivered =
    BigInt(record.after.receiverUSD) - BigInt(record.before.receiverUSD);
  const other = direct ? "xlm" : "usdc";
  render(
    '<div class="title"><h1>Invoice #' +
      record.create.value +
      "</h1><span>Paid</span></div>" +
      '<p>Recorded testnet payment</p><div class="delivered">Receiver got' +
      amount(delivered) +
      "</div>" +
      row("Requested", chain.show(BigInt(record.state.amount)) + " USDC") +
      row("Payer spent", chain.show(paid) + " " + token) +
      row("Spending cap", chain.show(max) + " " + token) +
      (!direct ? row("Left with payer", chain.show(max - paid) + " XLM") : "") +
      row("Network fee", chain.show(BigInt(record.pay.fee)) + " XLM") +
      '<a class="primary" target="_blank" rel="noopener" href="' +
      explorer +
      "tx/" +
      record.pay.hash +
      '">View transaction ' +
      icon("ArrowUpRight") +
      "</a>" +
      link(
        "#/example/" + other,
        "Compare " + other.toUpperCase() + " payment",
      ) +
      link("#/", "Create invoice"),
  );
}
function create() {
  render(
    '<div class="title"><h2>Create invoice</h2><span>Test USDC</span></div>' +
      '<form><label for="amount">Amount to receive</label><div class="amount"><input id="amount" inputmode="decimal" required value="500" maxlength="40" autocomplete="off"><span>' +
      coin +
      "</span></div>" +
      '<label for="expiry">Expires in</label><div class="select">' +
      icon("Clock3") +
      '<select id="expiry"><option value="3600">1 hour</option><option value="86400" selected>24 hours</option><option value="259200">3 days</option><option value="604800">7 days</option></select>' +
      icon("ChevronDown") +
      "</div>" +
      '<div class="accept">Payer can use <strong>' +
      coin +
      '<span class="or">or</span><b class="xlm">⊘</b> XLM</strong></div>' +
      primary("Create invoice") +
      "</form>" +
      examples(),
  );
  $("#amount").oninput = () => {
    const field = $("#amount");
    try {
      const n = chain.show(chain.units(field.value));
      $("#promise").firstChild.textContent =
        n.length <= 9 ? "Ask for " + n + ". " : "Your invoice. ";
      $("#promise span").lastChild.textContent =
        n.length <= 9 ? " " + n + "." : " what you ask for.";
    } catch {
      $("#promise").firstChild.textContent = "Your invoice. ";
      $("#promise span").lastChild.textContent = " what you ask for.";
    }
  };
  $("#amount").onfocus = (e) => e.target.select();
  $("form").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const value = chain.units($("#amount").value),
        seconds = Number($("#expiry").value);
      const receiver = await authorize();
      const result = await transact(chain.createOp(receiver, value, seconds));
      location.hash = "#/share/" + result.value;
    });
  };
}
function find() {
  render(
    heading("Find invoice", "Open a payment link or check a receipt.") +
      '<form><label for="number">Invoice ID</label><input class="field" id="number" inputmode="numeric" placeholder="e.g. 2" required>' +
      primary("Open invoice") +
      "</form>" +
      link("#/", "Back to create"),
  );
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const id = $("#number").value.trim();
    if (valid(id)) location.hash = "#/pay/" + id;
    else message("Enter a valid invoice number.", true);
  };
}
const expiry = (i) =>
  new Date(Number(i.expiry) * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const expired = (i) => Number(i.expiry) * 1000 <= Date.now();
async function share(i, v) {
  const url = location.href.split("#")[0] + "#/pay/" + i.id;
  const { default: QR } = await import("qrcode");
  const qr = await QR.toDataURL(url, {
    width: 420,
    margin: 3,
    color: { dark: "#142d45" },
  });
  if (v !== version) return;
  render(
    heading("Invoice #" + i.id, "Scan to pay or share the link.") +
      amount(i.amount) +
      '<img class="qr" alt="QR code for invoice ' +
      i.id +
      '" src="' +
      qr +
      '">' +
      row("Expires", expiry(i)) +
      '<button class="primary" id="copy">' +
      icon("Copy") +
      " Copy payment link</button>" +
      link("#/pay/" + i.id, "Open payment page") +
      (source === i.receiver
        ? '<button class="text" id="cancel">Cancel invoice</button>'
        : ""),
  );
  $("#copy").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(url);
      $("#copy").textContent = "Link copied";
    } catch {
      window.prompt("Copy payment link", url);
    }
  };
  if ($("#cancel"))
    $("#cancel").onclick = () =>
      run(async () => {
        await transact(chain.cancelOp(i.id));
        await route();
      });
  timer = setInterval(async () => {
    try {
      if (
        !busy &&
        (expired(i) || (await chain.load(i.id)).status !== "Open") &&
        version === v
      )
        route();
    } catch {}
  }, 12000);
}
const confirmed = new Map();
async function paid(i, v) {
  const r =
    confirmed.get(i.id) ?? (await chain.receipt(i.id).catch(() => null));
  if (v !== version) return;
  render(
    '<div class="success">' +
      icon("CircleCheck") +
      "</div>" +
      heading("Payment receipt", "Invoice #" + i.id + " paid") +
      amount(i.amount) +
      row("Receiver", accountLink(i.receiver)) +
      (r
        ? row("Payer", accountLink(r.payer)) +
          row("Paid with", chain.show(r.spent) + " " + r.asset) +
          '<a class="primary" target="_blank" rel="noopener" href="' +
          explorer +
          "tx/" +
          r.hash +
          '">View transaction ' +
          icon("ArrowUpRight") +
          "</a>"
        : "<p>Payment confirmed. Transaction details are unavailable from the event history.</p>" +
          (i.id === "1" || i.id === "2"
            ? link(
                "#/example/" + (i.id === "1" ? "usdc" : "xlm"),
                "View recorded payment",
              )
            : "")) +
      home,
  );
}
function pay(i, v) {
  render(
    heading("Pay invoice #" + i.id, "The receiver gets exactly") +
      amount(i.amount) +
      row("Receiver", accountLink(i.receiver)) +
      row("Expires", expiry(i)) +
      '<div class="choices"><button id="USDC">' +
      coin +
      '</button><button id="XLM"><b class="xlm">⊘</b> XLM</button></div><div id="quote"></div>' +
      primary("Pay invoice") +
      link("#/share/" + i.id, "Show QR code"),
  );
  let selected,
    limit,
    quotedAt,
    serial = 0;
  async function update(asset) {
    const request = ++serial;
    selected = asset;
    message();
    clearTimeout(timer);
    for (const a of ["USDC", "XLM"])
      $("#" + a).setAttribute("aria-pressed", String(asset === a));
    $("#action").disabled = true;
    $("#quote").textContent = "Updating quote…";
    try {
      const q = await chain.quote(i.amount, asset);
      if (v !== version || request !== serial) return;
      quotedAt = Date.now();
      limit = q.max;
      $("#quote").innerHTML =
        row("Quote", chain.show(q.cost) + " " + asset) +
        row("Maximum spend", chain.show(limit) + " " + asset) +
        "<small>" +
        (asset === "XLM" ? "Includes 1% slippage. " : "") +
        "Network fee charged separately.</small>";
      $("#action").disabled = expired(i) || source === i.receiver;
      const remaining = Number(i.expiry) * 1000 - Date.now();
      const stale = asset === "XLM" && remaining > 60000;
      timer = setTimeout(
        () => {
          if (v !== version || request !== serial) return;
          if (expired(i)) return route();
          $("#action").disabled = true;
          $("#quote").innerHTML =
            '<button class="text" id="refresh">Quote expired. Refresh quote</button>';
          $("#refresh").onclick = () => update(asset);
        },
        stale ? 60000 : Math.max(0, remaining),
      );
      if ($("#action").disabled)
        message(
          expired(i)
            ? "Invoice expired."
            : "Use a different wallet to pay your invoice.",
          true,
        );
    } catch {
      if (v === version && request === serial)
        $("#quote").innerHTML =
          '<button id="retry">Quote unavailable. Retry</button>';
      if ($("#retry")) $("#retry").onclick = () => update(asset);
    }
  }
  for (const a of ["USDC", "XLM"]) $("#" + a).onclick = () => update(a);
  $("#action").onclick = () =>
    run(async () => {
      if (expired(i)) throw Error("Invoice expired.");
      const payer = await authorize();
      if (payer === i.receiver)
        throw Error("Use a different wallet to pay your invoice.");
      if (expired(i)) throw Error("Invoice expired.");
      if (selected === "XLM" && Date.now() - quotedAt >= 60000) {
        await update(selected);
        throw Error("Review the refreshed quote before paying.");
      }
      const result = await transact(chain.payOp(i.id, payer, selected, limit));
      confirmed.set(i.id, {
        payer,
        asset: selected,
        hash: result.hash,
        spent: result.value,
      });
      location.hash = "#/receipt/" + i.id;
    });
  update("USDC");
}
async function route() {
  const v = ++version;
  clearInterval(timer);
  message();
  const hash = location.hash;
  const start = !hash || hash === "#/";
  document.querySelector("main").classList.toggle("start", start);
  $("#promise").hidden = !start;
  if (start)
    $("#promise").innerHTML =
      "Ask for 500. <span>Receive <em>exactly</em> 500.</span>";
  if (hash === "#/example/xlm" || hash === "#/example/usdc")
    return example(hash.split("/").pop());
  if (!hash || hash === "#/") return create();
  if (hash === "#/find") return find();
  const match = hash.match(/^#\/(pay|share|receipt)\/(\d+)$/);
  if (!match || !valid(match[2]))
    return render(
      heading("Invalid link", "Check the invoice number.") +
        link("#/find", "Find invoice"),
    );
  render("<p>Reading invoice from Stellar…</p>");
  try {
    const i = await chain.load(match[2]);
    if (v !== version) return;
    if (i.status === "Paid") return await paid(i, v);
    if (i.status === "Cancelled" || expired(i))
      return render(
        heading(
          "Invoice #" + i.id,
          i.status === "Cancelled"
            ? "This invoice was cancelled."
            : "This invoice has expired.",
        ) + home,
      );
    if (match[1] === "share") return await share(i, v);
    pay(i, v);
  } catch (e) {
    if (v === version) {
      render(
        heading(
          "Invoice unavailable",
          "Check your connection and invoice number.",
        ) +
          link("#/find", "Find invoice") +
          examples(),
      );
    }
  }
}
window.onhashchange = async () => {
  await route();
  if (!busy) view.focus();
};
route();
