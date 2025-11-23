// ...existing code...
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const authRoutes = require("./authRoutes");

// Load env variables (if any)
dotenv.config();

// ------------------------------
// 🔵 Blockchain (Hardhat local) – ethers v5 + v6 safe
// ------------------------------
const { ethers } = require("ethers");

const RPC_URL = "http://127.0.0.1:8545";

// ⚠️ LOCAL ONLY: Hardhat Account #0 private key (from npx hardhat node)
const OWNER_PRIVATE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

// Deployed contract addresses (from deploy.js output)
const ZC_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const ESCROW_ADDRESS = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";

// Minimal ABI for ZCoin
const ZC_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
];

// Minimal ABI for Escrow
const ESCROW_ABI = [
  "function createEscrow(address payee) payable returns (uint256)",
  "function release(uint256 id) external",
  "function refund(uint256 id) external",
  "function getEscrow(uint256 id) external view returns (tuple(address payer, address payee, uint256 amount, bool released, bool refunded))",
];

// 🧠 Version-detect: Hardhat-e kon ethers ache (v5 vs v6)
const isV6 = !!ethers.JsonRpcProvider;

// Provider (v5: ethers.providers.JsonRpcProvider, v6: ethers.JsonRpcProvider)
const provider = isV6
  ? new ethers.JsonRpcProvider(RPC_URL)
  : new ethers.providers.JsonRpcProvider(RPC_URL);

// Common formatUnits helper (v5: ethers.utils.formatUnits, v6: ethers.formatUnits)
const formatUnits =
  ethers.utils && ethers.utils.formatUnits
    ? ethers.utils.formatUnits
    : ethers.formatUnits;

// Signer (treasury wallet = Account #0)
const ownerWallet = new ethers.Wallet(OWNER_PRIVATE_KEY, provider);

// Contracts bound to signer
const zcContract = new ethers.Contract(ZC_ADDRESS, ZC_ABI, ownerWallet);
const escrowContract = new ethers.Contract(ESCROW_ADDRESS, ESCROW_ABI, ownerWallet);
// ------------------------------

const app = express();

// Port (fallback 4000)
const PORT = process.env.PORT || 4000;

// Middlewares
app.use(
  cors({
    origin: "http://localhost:3000", // frontend URL
  })
);
app.use(express.json());
app.use("/auth", authRoutes);

// -------------------------------------------
// 🔍 On-chain demo: ZCoin treasury balance
// -------------------------------------------
app.get("/chain/zc/treasury", async (req, res) => {
  try {
    const ownerAddress = await ownerWallet.getAddress();

    const [decimals, symbol, rawBalance] = await Promise.all([
      zcContract.decimals(),
      zcContract.symbol(),
      zcContract.balanceOf(ownerAddress),
    ]);

    // 🔥 Important: eigula use korbo amra upor-er formatUnits helper diye
    const balance = formatUnits(rawBalance, decimals);

    res.json({
      status: "ok",
      address: ownerAddress,
      symbol,
      balance,
      updatedAt: new Date().toISOString(),
      network: "hardhat-local",
    });
  } catch (err) {
    console.error("Error reading ZC balance", err);
    res.status(500).json({
      status: "error",
      message: "Failed to read on-chain ZC balance",
    });
  }
});

// Simple status route
app.get("/status", (req, res) => {
  res.json({
    status: "ok",
    service: "BlockFinZ backend",
    time: new Date().toISOString(),
  });
});

// --- In-memory wallets (mutable state for demo) ---
let wallets = {
  primaryZc: {
    currency: "ZC",
    label: "Primary ZCoin Wallet",
    balance: 9000.26,
  },
  usd: {
    currency: "USD",
    label: "USD Wallet",
    balance: 1240.25,
  },
  bdt: {
    currency: "BDT",
    label: "BDT Wallet",
    balance: 40250.0,
  },
};

// GET /wallets  – used by dashboard + wallets page
app.get("/wallets", (req, res) => {
  res.json({
    status: "ok",
    updatedAt: new Date().toISOString(),
    wallets,
  });
});

// --- Temporary in-memory transactions (later: DB / blockchain) ---
const transactions = [
  {
    id: "TX-9F2A1C",
    type: "Incoming",
    direction: "in",
    counterparty: "client@blockfinz",
    amount: 320.0,
    currency: "ZC",
    date: "2025-11-15",
    time: "10:21 AM",
    risk: "Low",
  },
  {
    id: "TX-7BD91E",
    type: "Escrow",
    direction: "out",
    counterparty: "merchant123",
    amount: 150.0,
    currency: "ZC",
    date: "2025-11-15",
    time: "09:58 AM",
    risk: "Medium",
  },
  {
    id: "TX-5A910B",
    type: "Internal",
    direction: "out",
    counterparty: "savings wallet",
    amount: 50.0,
    currency: "ZC",
    date: "2025-11-14",
    time: "08:10 PM",
    risk: "Low",
  },
  {
    id: "TX-4C871A",
    type: "Outgoing",
    direction: "out",
    counterparty: "friend@overseas",
    amount: 75.0,
    currency: "USD",
    date: "2025-11-14",
    time: "05:42 PM",
    risk: "Medium",
  },
];
// Temporary in-memory KYC submissions (later: real DB)
const kycSubmissions = [];

// GET /transactions
app.get("/transactions", (req, res) => {
  res.json({
    status: "ok",
    updatedAt: new Date().toISOString(),
    transactions,
  });
});



// -------------------------------------------
// 🔵 EXTERNAL TRANSFER (send to another user)
// -------------------------------------------
app.post("/transfer/external", (req, res) => {
  const { sender, recipientEmail, amount, currency } = req.body || {};

  // validate presence of required fields and numeric amount
  if (!sender || !recipientEmail || amount == null || !currency) {
    return res.status(400).json({
      status: "error",
      message: "Missing fields (sender, recipientEmail, amount, currency).",
    });
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Amount must be a positive number.",
    });
  }

  // MOCKED CHECK: recipient exists?
  const recipientExists = true; // later check DB
  if (!recipientExists) {
    return res.status(404).json({
      status: "error",
      message: "Recipient not found",
    });
  }

  const tx = {
    id: "TX-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
    type: "External Transfer",
    direction: "out",
    counterparty: recipientEmail,
    amount: numericAmount,
    currency,
    date: new Date().toISOString().split("T")[0],
    time: new Date().toLocaleTimeString(),
    risk: "Low",
  };

  // newest transaction upore rakhar jonno
  transactions.unshift(tx);

  res.json({
    status: "ok",
    message: "External transfer successful (mocked)",
    transaction: tx,
  });
});

// --- NEW: POST /transfer – core money movement engine ---
app.post("/transfer", (req, res) => {
  const { fromWallet, toWallet, amount, note } = req.body || {};

  // Basic validation
  if (!fromWallet || !toWallet || amount == null) {
    return res.status(400).json({
      status: "error",
      message: "Missing fields (fromWallet, toWallet, amount).",
    });
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({
      status: "error",
      message: "Amount must be a positive number.",
    });
  }

  // Only internal wallets for now
  const from = wallets[fromWallet];
  const to = wallets[toWallet];

  if (!from || !to) {
    return res.status(400).json({
      status: "error",
      message: "Invalid wallet selection.",
    });
  }

  if (from.balance < numericAmount) {
    return res.status(400).json({
      status: "error",
      message: "Insufficient balance.",
    });
  }

  // For now we only allow transfers within same currency
  if (from.currency !== to.currency) {
    return res.status(400).json({
      status: "error",
      message: "Cross-currency transfer is not enabled in this demo.",
    });
  }

  // Apply balances
  from.balance = Number((from.balance - numericAmount).toFixed(2));
  to.balance = Number((to.balance + numericAmount).toFixed(2));

  // Create transaction entry
  const now = new Date();
  const tx = {
    id: "TX-" + now.getTime().toString(16).toUpperCase(),
    type: "Internal transfer",
    direction: "out",
    counterparty: to.label,
    amount: numericAmount,
    currency: from.currency,
    date: now.toISOString().slice(0, 10),
    time: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    risk: "Low",
    note: note || null,
  };

  transactions.unshift(tx); // push to top

  return res.json({
    status: "ok",
    message: "Transfer completed.",
    wallets,
    tx,
  });
});

// --- Live multi-asset market overview (crypto + major fiat) ---
app.get("/markets/overview", async (req, res) => {
  try {
    const cgUrl =
      "https://api.coingecko.com/api/v3/simple/price" +
      "?ids=bitcoin,ethereum,tether" +
      "&vs_currencies=usd" +
      "&include_24hr_change=true";

    const fxUrl =
      "https://api.exchangerate.host/latest" +
      "?base=USD&symbols=BDT,EUR,GBP,INR,AED,SAR";

    const [cgRes, fxRes] = await Promise.all([fetch(cgUrl), fetch(fxUrl)]);
    const cg = await cgRes.json();
    const fx = await fxRes.json();

    const usdToBdt = fx?.rates?.BDT ?? null;
    const rate = (symbol) => fx?.rates?.[symbol] ?? null;
    const inv = (r) => (r ? 1 / r : null);

    const cryptoAssets = [
      {
        group: "Crypto",
        symbol: "BTC",
        name: "Bitcoin",
        type: "crypto",
        priceUSD: cg.bitcoin?.usd ?? null,
        priceBDT: cg.bitcoin?.usd && usdToBdt ? cg.bitcoin.usd * usdToBdt : null,
        change24h: cg.bitcoin?.usd_24h_change ?? null,
      },
      {
        group: "Crypto",
        symbol: "ETH",
        name: "Ethereum",
        type: "crypto",
        priceUSD: cg.ethereum?.usd ?? null,
        priceBDT: cg.ethereum?.usd && usdToBdt ? cg.ethereum.usd * usdToBdt : null,
        change24h: cg.ethereum?.usd_24h_change ?? null,
      },
      {
        group: "Crypto",
        symbol: "USDT",
        name: "Tether",
        type: "crypto",
        priceUSD: cg.tether?.usd ?? null,
        priceBDT: cg.tether?.usd && usdToBdt ? cg.tether.usd * usdToBdt : null,
        change24h: cg.tether?.usd_24h_change ?? null,
      },
      {
        group: "Crypto",
        symbol: "ZC",
        name: "Z-Coin (BlockFinZ)",
        type: "crypto",
        priceUSD: 1.0,
        priceBDT: usdToBdt ? 1.0 * usdToBdt : null,
        change24h: 0.15,
      },
    ];

    const fiatAssets = [
      {
        group: "Fiat",
        symbol: "USD",
        name: "US Dollar",
        type: "fiat",
        priceUSD: 1,
        priceBDT: usdToBdt ?? null,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "EUR",
        name: "Euro",
        type: "fiat",
        priceUSD: inv(rate("EUR")),
        priceBDT:
          inv(rate("EUR")) && usdToBdt ? inv(rate("EUR")) * usdToBdt : null,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "GBP",
        name: "British Pound",
        type: "fiat",
        priceUSD: inv(rate("GBP")),
        priceBDT:
          inv(rate("GBP")) && usdToBdt ? inv(rate("GBP")) * usdToBdt : null,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "INR",
        name: "Indian Rupee",
        type: "fiat",
        priceUSD: inv(rate("INR")),
        priceBDT:
          inv(rate("INR")) && usdToBdt ? inv(rate("INR")) * usdToBdt : null,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "BDT",
        name: "Bangladeshi Taka",
        type: "fiat",
        priceUSD: usdToBdt ? 1 / usdToBdt : null,
        priceBDT: 1,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "AED",
        name: "UAE Dirham",
        type: "fiat",
        priceUSD: inv(rate("AED")),
        priceBDT:
          inv(rate("AED")) && usdToBdt ? inv(rate("AED")) * usdToBdt : null,
        change24h: null,
      },
      {
        group: "Fiat",
        symbol: "SAR",
        name: "Saudi Riyal",
        type: "fiat",
        priceUSD: inv(rate("SAR")),
        priceBDT:
          inv(rate("SAR")) && usdToBdt ? inv(rate("SAR")) * usdToBdt : null,
        change24h: null,
      },
    ];

    const assets = [...cryptoAssets, ...fiatAssets];

    res.json({
      status: "ok",
      updatedAt: new Date().toISOString(),
      assets,
    });
  } catch (err) {
    console.error("Error in /markets/overview:", err);
    res.status(500).json({
      status: "error",
      message: "Failed to load market overview",
    });
  }
});

// -------------------------------------------
// 🟢 KYC: submit verification request
// -------------------------------------------
app.post("/kyc/submit", (req, res) => {
  const {
    userId,          // e.g. logged-in user's email/ID
    fullName,
    documentType,    // "NID", "Passport", etc.
    documentNumber,
    country,
    dob,
    declaredSourceOfFunds,
  } = req.body;

  if (
    !userId ||
    !fullName ||
    !documentType ||
    !documentNumber ||
    !country ||
    !dob
  ) {
    return res.status(400).json({
      status: "error",
      message: "Missing required KYC fields",
    });
  }

  const submission = {
    id: "KYC-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
    userId,
    fullName,
    documentType,
    documentNumber,
    country,
    dob,
    declaredSourceOfFunds: declaredSourceOfFunds || null,
    status: "pending", // later: "approved" / "rejected"
    submittedAt: new Date().toISOString(),
  };

  // simple mock: ekjon user er last submission override kore rakhlam
  const existingIndex = kycSubmissions.findIndex(
    (k) => k.userId === userId
  );
  if (existingIndex >= 0) {
    kycSubmissions[existingIndex] = submission;
  } else {
    kycSubmissions.push(submission);
  }

  res.json({
    status: "ok",
    message: "KYC submitted for review",
    submission,
  });
});

// -------------------------------------------
// 🟢 KYC: get current status for a user
// -------------------------------------------
app.get("/kyc/status", (req, res) => {
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({
      status: "error",
      message: "Missing userId",
    });
  }

  const submission = kycSubmissions
    .slice() // copy
    .reverse() // latest first
    .find((k) => k.userId === userId);

  if (!submission) {
    return res.json({
      status: "ok",
      hasSubmission: false,
    });
  }

  res.json({
    status: "ok",
    hasSubmission: true,
    submission,
  });
});

// 404 fallback MUST be last
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: "Route not found",
  });
});

// Start server
app.listen(PORT, () => {
  console.log("BlockFinZ backend running on http://localhost:" + PORT);
});
// ...existing code...