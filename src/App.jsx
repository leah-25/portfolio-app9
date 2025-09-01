import React, { useEffect, useMemo, useRef, useState } from "react";

// --- Utility hooks & helpers ---
function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (e) {
      return initialValue;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue];
}

function uuid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const CURRENCIES = ["KRW", "USD"];

function formatCurrency(n, ccy) {
  if (n == null || Number.isNaN(n)) return "-";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: ccy,
    minimumFractionDigits: ccy === "USD" ? 2 : 0,
    maximumFractionDigits: ccy === "USD" ? 2 : 0,
  }).format(n);
}

// --- API services ---
const CoinGecko = {
  async price(symbol) {
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${symbol}&vs_currencies=krw,usd`);
    if (!res.ok) throw new Error("CoinGecko fetch failed");
    return res.json();
  },
};

const Stocks = {
  async quoteYahoo(symbol) {
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbol)}`;
    const res = await fetch(url);
    const data = await res.json();
    const q = data?.quoteResponse?.result?.[0];
    if (!q) throw new Error("No data");
    return { price: q.regularMarketPrice, currency: q.currency || "USD", name: q.longName || symbol, source: "Yahoo" };
  },
  async quoteFinnhub(symbol, key) {
    const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`);
    const data = await res.json();
    if (data && typeof data.c === "number" && data.c > 0) {
      return { price: data.c, currency: "USD", name: symbol, source: "Finnhub" };
    }
    throw new Error("Finnhub fail");
  },
};

// --- Components ---
export default function App() {
  const [items, setItems] = useLocalStorage("pf_items", []);
  const [settings, setSettings] = useLocalStorage("pf_settings", {
    baseCurrency: "KRW",
    finnhubKey: "",
    refreshMin: 5,
  });
  const [priceMap, setPriceMap] = useState({});

  async function refreshPrices() {
    const map = {};
    for (const it of items) {
      try {
        if (it.type === "crypto") {
          const sym = it.symbol.toLowerCase() === "btc" ? "bitcoin" : it.symbol.toLowerCase() === "eth" ? "ethereum" : it.symbol.toLowerCase();
          const data = await CoinGecko.price(sym);
          map[it.id] = { price: data[sym][settings.baseCurrency.toLowerCase()], currency: settings.baseCurrency, name: it.symbol.toUpperCase(), source: "CoinGecko" };
        } else {
          let q;
          if (settings.finnhubKey) {
            try {
              q = await Stocks.quoteFinnhub(it.symbol, settings.finnhubKey);
            } catch {
              q = await Stocks.quoteYahoo(it.symbol);
            }
          } else {
            q = await Stocks.quoteYahoo(it.symbol);
          }
          map[it.id] = q;
        }
      } catch (e) {
        console.warn("Price error", e);
      }
    }
    setPriceMap(map);
  }

  function addItem() {
    const sym = prompt("심볼 입력 (예: AAPL, TSLA, 005930.KS, BTC, ETH)");
    if (!sym) return;
    const qty = Number(prompt("수량 입력"));
    const buy = Number(prompt("매수가 입력"));
    const id = uuid();
    setItems([...items, { id, type: sym.match(/btc|eth/i) ? "crypto" : "stock", symbol: sym, quantity: qty, buyPrice: buy, buyCurrency: settings.baseCurrency }]);
  }

  return (
    <div className="p-4 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">자산관리 (Stocks & Crypto)</h1>

      {/* Settings */}
      <div className="mb-4 border rounded-xl p-3">
        <div className="font-semibold mb-2">⚙️ Settings</div>
        <div className="flex flex-col gap-2">
          <label>기본통화
            <select value={settings.baseCurrency} onChange={e=>setSettings({...settings, baseCurrency:e.target.value})} className="ml-2 border px-2 py-1 rounded">
              {CURRENCIES.map(c=>(<option key={c}>{c}</option>))}
            </select>
          </label>
          <label>자동 새로고침(분)
            <input type="number" value={settings.refreshMin} onChange={e=>setSettings({...settings, refreshMin:e.target.value})} className="ml-2 border px-2 py-1 rounded w-20" />
          </label>
          <label>Finnhub API Key
            <input type="password" value={settings.finnhubKey} onChange={e=>setSettings({...settings, finnhubKey:e.target.value})} placeholder="Finnhub Key" className="ml-2 border px-2 py-1 rounded w-72" />
          </label>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        <button onClick={addItem} className="px-3 py-2 bg-slate-900 text-white rounded">자산 추가</button>
        <button onClick={refreshPrices} className="px-3 py-2 border rounded">🔄 가격 새로고침</button>
      </div>

      <table className="w-full text-sm border">
        <thead className="bg-slate-100">
          <tr><th>심볼</th><th>수량</th><th>매수가</th><th>현재가</th><th>소스</th></tr>
        </thead>
        <tbody>
          {items.map(it=>(
            <tr key={it.id} className="border-t">
              <td className="p-2">{it.symbol}</td>
              <td className="p-2">{it.quantity}</td>
              <td className="p-2">{formatCurrency(it.buyPrice, it.buyCurrency)}</td>
              <td className="p-2">{priceMap[it.id]?.price ? formatCurrency(priceMap[it.id].price, priceMap[it.id].currency) : '-'}</td>
              <td className="p-2 text-xs text-slate-500">{priceMap[it.id]?.source || '-'}</td>
            </tr>
          ))}
          {items.length===0 && <tr><td colSpan={5} className="text-center text-slate-400 p-4">아직 자산이 없습니다.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}