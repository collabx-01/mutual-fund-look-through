"""Fund universe for the look-through analyzer (Direct plan, Growth option).

Each entry: (display name, category, [candidate Groww scheme ids]).
The first candidate that returns a portfolio is used. Several funds were renamed
under SEBI's 2025-26 categorisation changes, hence the alternates.
"""

UNIVERSE = [
    # Large cap
    ("SBI Large Cap Fund", "Large Cap", ["sbi-large-cap-direct-plan-growth"]),
    ("ICICI Prudential Large Cap Fund", "Large Cap", ["icici-prudential-large-cap-fund-direct-growth"]),
    ("Nippon India Large Cap Fund", "Large Cap", ["nippon-india-large-cap-fund-direct-growth"]),
    ("Axis Large Cap Fund", "Large Cap", ["axis-large-cap-fund-direct-growth"]),
    ("Mirae Asset Large Cap Fund", "Large Cap", ["mirae-asset-large-cap-fund-direct-growth"]),
    ("HDFC Large Cap Fund", "Large Cap", ["hdfc-large-cap-fund-direct-growth"]),
    ("Canara Robeco Large Cap Fund", "Large Cap", ["canara-robeco-large-cap-fund-direct-growth"]),
    # Index
    ("UTI Nifty 50 Index Fund", "Index", ["uti-nifty-fund-direct-growth"]),
    ("UTI Nifty Next 50 Index Fund", "Index", ["uti-nifty-next-50-index-fund-direct-growth"]),
    ("Motilal Oswal Nifty Midcap 150 Index Fund", "Index", ["motilal-oswal-nifty-midcap-150-index-fund-direct-growth"]),
    ("Nippon India Nifty Smallcap 250 Index Fund", "Index", ["nippon-india-nifty-smallcap-250-index-fund-direct-growth"]),
    ("Motilal Oswal Nifty 500 Index Fund", "Index", ["motilal-oswal-nifty-500-index-fund-direct-growth"]),
    # Flexi cap
    ("Parag Parikh Flexi Cap Fund", "Flexi Cap", ["parag-parikh-long-term-value-fund-direct-growth"]),
    ("HDFC Flexi Cap Fund", "Flexi Cap", ["hdfc-equity-fund-direct-growth"]),
    ("Kotak Flexi Cap Fund", "Flexi Cap", ["kotak-flexi-cap-fund-direct-growth"]),
    ("UTI Flexi Cap Fund", "Flexi Cap", ["uti-equity-fund-direct-growth"]),
    ("Quant Flexi Cap Fund", "Flexi Cap", ["quant-flexi-cap-fund-direct-growth"]),
    ("JM Flexi Cap Fund", "Flexi Cap", ["jm-flexi-cap-fund-direct-growth"]),
    # Large & mid
    ("Mirae Asset Large & Midcap Fund", "Large & Mid Cap", ["mirae-asset-large-midcap-fund-direct-growth"]),
    ("Kotak Large & Mid Cap Fund", "Large & Mid Cap", ["kotak-large-mid-cap-fund-direct-growth"]),
    ("ICICI Prudential Large & Mid Cap Fund", "Large & Mid Cap", ["icici-prudential-top-100-fund-direct-growth"]),
    ("Bandhan Large & Mid Cap Fund", "Large & Mid Cap", ["bandhan-large-mid-cap-fund-direct-growth"]),
    # Multi cap
    ("Nippon India Multi Cap Fund", "Multi Cap", ["nippon-india-multi-cap-fund-direct-growth"]),
    ("Kotak Multi Cap Fund", "Multi Cap", ["kotak-multi-cap-fund-direct-growth"]),
    # Mid cap
    ("HDFC Mid Cap Fund", "Mid Cap", ["hdfc-mid-cap-fund-direct-growth"]),
    ("Kotak Mid Cap Fund", "Mid Cap", ["kotak-mid-cap-fund-direct-growth"]),
    ("Motilal Oswal Midcap Fund", "Mid Cap", ["motilal-oswal-most-focused-midcap-30-fund-direct-growth"]),
    ("Axis Midcap Fund", "Mid Cap", ["axis-midcap-fund-direct-growth"]),
    ("Nippon India Growth Mid Cap Fund", "Mid Cap", ["nippon-india-growth-mid-cap-fund-direct-growth"]),
    # Small cap
    ("Nippon India Small Cap Fund", "Small Cap", ["nippon-india-small-cap-fund-direct-growth"]),
    ("SBI Small Cap Fund", "Small Cap", ["sbi-small-midcap-fund-direct-growth"]),
    ("Axis Small Cap Fund", "Small Cap", ["axis-small-cap-fund-direct-growth"]),
    ("Quant Small Cap Fund", "Small Cap", ["quant-small-cap-fund-direct-plan-growth", "quant-small-cap-fund-direct-growth"]),
    ("HDFC Small Cap Fund", "Small Cap", ["hdfc-small-cap-fund-direct-growth"]),
    ("Tata Small Cap Fund", "Small Cap", ["tata-small-cap-fund-direct-growth"]),
    # Value / contra
    ("ICICI Prudential Value Fund", "Value / Contra", ["icici-prudential-value-direct-growth"]),
    ("SBI Contra Fund", "Value / Contra", ["sbi-contra-fund-direct-growth"]),
    ("Invesco India Contra Fund", "Value / Contra", ["invesco-india-contra-fund-direct-growth"]),
    # ELSS
    ("Mirae Asset ELSS Tax Saver Fund", "ELSS", ["mirae-asset-elss-tax-saver-fund-direct-growth"]),
    ("Quant ELSS Tax Saver Fund", "ELSS", ["quant-elss-tax-saver-fund-direct-growth"]),
    ("Axis ELSS Tax Saver Fund", "ELSS", ["axis-elss-tax-saver-direct-growth"]),
    # Sectoral / thematic
    ("ICICI Prudential Technology Fund", "Sectoral", ["icici-prudential-technology-fund-direct-growth"]),
    ("SBI Healthcare Opportunities Fund", "Sectoral", ["sbi-pharma-fund-direct-growth"]),
    ("ICICI Prudential Infrastructure Fund", "Sectoral", ["icici-prudential-infrastructure-fund-direct-growth"]),
    # Aggressive hybrid (unhedged equity + debt). Balanced-advantage funds are left out
    # on purpose: the feed does not carry their derivative hedges at notional value,
    # so their net equity exposure cannot be looked through reliably.
    ("ICICI Prudential Aggressive Hybrid Fund", "Hybrid", ["icici-prudential-aggressive-hybrid-fund-direct-growth"]),
    ("HDFC Aggressive Hybrid Fund", "Hybrid", ["hdfc-aggressive-hybrid-fund-direct-plan-growth"]),
    ("SBI Aggressive Hybrid Fund", "Hybrid", ["sbi-aggressive-hybrid-fund-direct-plan-growth"]),
]

BENCHMARK_ID = "motilal-oswal-nifty-500-index-fund-direct-growth"   # Nifty 500 proxy
NIFTY50_ID = "uti-nifty-fund-direct-growth"                         # Nifty 50 proxy
