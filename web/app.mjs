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
  document
    .querySelectorAll("i[data-icon]")
    .forEach((el) =>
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
  "account/" +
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
  document.querySelector("main").inert = true;
  wallet.disabled = true;
  message("Checking testnet…");
  try {
    await fn();
    message();
  } catch (e) {
    message(e.message || "Unable to complete request.", true);
  } finally {
    busy = false;
    document.querySelector("main").inert = false;
    wallet.disabled = false;
  }
}
async function authorize() {
  if (source) return source;
  message("Connecting to Varial…");
  source = await connect();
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
      if (location.hash.startsWith("#/pay/")) await route();
    });
};
$("#close").onclick = () => $("dialog").close();
$("#disconnect").onclick = async () => {
  source = "";
  $("#wallet span").textContent = "Connect wallet";
  $("dialog").close();
  await disconnect().catch(() => {});
  route();
};
const transact = (op) => chain.submit(source, op, sign, (t) => message(t));
function create() {
  render(
    heading("Create invoice", "Ask for 500, receive exactly 500.") +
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
      "</form>",
  );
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
async function paid(i, v) {
  const r = await chain.receipt(i.id).catch(() => null);
  if (v !== version) return;
  render(
    '<div class="success">' +
      icon("CircleCheck") +
      "</div>" +
      heading("Payment receipt", "Invoice #" + i.id + " · Paid") +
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
        : "<p>Payment confirmed. Transaction details are unavailable from the event history.</p>") +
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
    serial = 0;
  async function update(asset) {
    const request = ++serial;
    selected = asset;
    message();
    for (const a of ["USDC", "XLM"])
      $("#" + a).setAttribute("aria-pressed", String(asset === a));
    $("#action").disabled = true;
    $("#quote").textContent = "Updating quote…";
    try {
      const q = await chain.quote(i.amount, asset);
      if (v !== version || request !== serial) return;
      limit = q.max;
      $("#quote").innerHTML =
        row("Quote", chain.show(q.cost) + " " + asset) +
        row("Maximum spend", chain.show(limit) + " " + asset) +
        "<small>" +
        (asset === "XLM" ? "Includes 1% slippage. " : "") +
        "Network fee charged separately.</small>";
      $("#action").disabled = expired(i) || source === i.receiver;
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
      await transact(chain.payOp(i.id, payer, selected, limit));
      location.hash = "#/receipt/" + i.id;
    });
  update("USDC");
}
async function route() {
  const v = ++version;
  clearInterval(timer);
  message();
  const hash = location.hash;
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
        ) + link("#/find", "Find invoice"),
      );
      message(e.message, true);
    }
  }
}
window.onhashchange = route;
route();
