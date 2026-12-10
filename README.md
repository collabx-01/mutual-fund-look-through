# Look-through: mutual fund portfolio analyzer

Built for Giga Capital's AI-first trainee brief, Project 1.

**Live tool:** https://claude.ai/artifact/Esz2N5s5XRPvECprSRt356

Pick up to ten Indian mutual funds, say how much went into each and when, and the tool
opens the fund wrappers: the combined stock-by-stock exposure, sector and market-cap
cuts, fund-to-fund overlap, XIRR on the real cash flows, and risk against an investable
benchmark. An AI analyst then writes the diagnosis and answers questions by calling the
analyzer's own functions.

## What it answers

| Brief | Where |
| --- | --- |
| Combined stock-wise exposure across all funds | Look-through table: weight, rupee value, funds it comes through, benchmark weight |
| Sector, market-cap and fund-overlap cuts | Sector and industry bars vs Nifty 500; AMFI large / mid / small split; overlap heatmap with shared stocks per pair |
| Returns, XIRR and risk vs benchmark | XIRR per fund and for the portfolio, with the same cash flows sent to the index fund; volatility, drawdown, Sharpe, Sortino, beta, alpha, tracking error, capture |
| Beyond the brief | What each fund adds (how much of it is already owned through the others), active share against the index, blended cost in rupees, what-if by unticking a fund |

## How it is put together

```
pipeline/universe.py      47 funds (direct plan, growth), by category
pipeline/fetch.py         monthly portfolios (Groww fund pages), daily NAVs (AMFI via mfapi.in), AMFI market-cap list
pipeline/fetch_stocks.py  ISIN, symbol and industry for every stock held
pipeline/build.py         classify, net stock futures, align NAVs -> site/data.json, site/nav.json
pipeline/verify.py        independent pandas / scipy recomputation, compared with the engine
site/engine.js            all analytics, pure functions, no dependencies (browser and Node)
site/app.js               interface, charts, AI analyst
site/index.html           page and styles
tools/                    headless-browser screenshot and interaction tests
```

Run it (Python 3.10+; `verify.py` also needs Node 18+):

```
pip install requests pandas numpy scipy openpyxl
python pipeline/fetch.py && python pipeline/fetch_stocks.py && python pipeline/build.py
python pipeline/verify.py          # every line must say PASS
python -m http.server --directory site 8000
```

The built data files (`site/data.json`, `site/nav.json`) are included, so the last line alone
is enough to open the tool. The AI analyst only works on the hosted page, inside Claude.

## Method in brief

- **Look-through.** Stock weight = sum over funds of (fund's share of today's portfolio value x stock's weight in the fund). Single-stock futures are netted into the stock.
- **Market cap.** AMFI's list for the six months to 30 Jun 2026 (in force from 1 Aug 2026), matched by ISIN.
- **Overlap.** Sum of min(weight in A, weight in B) over shared stocks.
- **Concentration.** Effective number of stocks = 1 / sum of squared equity weights. Active share = half the sum of absolute differences from the benchmark's own look-through.
- **XIRR.** Rate that zeroes the present value of all purchases and today's value, actual day counts. The benchmark number sends the same rupees on the same days into a Nifty 500 index fund.
- **Risk.** Returns every fifth trading day; today's fund mix held constant; drawdown from daily values.

## How AI was used

- **To build it.** Claude wrote the pipeline, the engine and the page, working from real data it fetched and inspected. `verify.py` is the guard: a second implementation in a different language, which has to agree with the engine before anything ships.
- **Inside it.** The model is not asked to do arithmetic. It is given the computed figures and four tools (`find_stock`, `pair_overlap`, `remove_fund`, `sector_detail`) that run the engine, so the numbers it quotes come from code.

## Limits

- Portfolios are month-end snapshots, and AMCs publish on different days.
- Look-through uses current holdings; past returns were earned on past portfolios.
- Balanced-advantage and arbitrage funds are excluded: the feed does not carry their hedges at notional value.
- Unlisted and newly listed shares have no AMFI class.
- Exit loads, stamp duty and taxes are ignored. Not investment advice.
- The fetch scripts read public fund pages and AMFI files for study. Check each source's terms before heavier use.
