/* Starting portfolios. Amounts in rupees; "sip" amounts are per month. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LT_PRESETS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const L = 100000;
  const p = (id, mode, amount, date) => ({ id, mode, amount, date, on: true });
  return [
    { key: 'family', name: 'Family portfolio', note: 'Ten funds picked up over five years: flexi caps, large caps, an index SIP, mid and small caps, one hybrid.',
      positions: [
        p('parag-parikh-long-term-value-fund-direct-growth', 'lump', 75 * L, '2021-04-05'),
        p('hdfc-equity-fund-direct-growth', 'lump', 60 * L, '2021-09-01'),
        p('icici-prudential-large-cap-fund-direct-growth', 'lump', 60 * L, '2022-01-10'),
        p('uti-nifty-fund-direct-growth', 'sip', 1 * L, '2022-04-05'),
        p('nippon-india-large-cap-fund-direct-growth', 'lump', 40 * L, '2022-08-01'),
        p('mirae-asset-large-midcap-fund-direct-growth', 'lump', 50 * L, '2021-06-15'),
        p('hdfc-mid-cap-fund-direct-growth', 'lump', 45 * L, '2022-11-01'),
        p('kotak-mid-cap-fund-direct-growth', 'lump', 35 * L, '2023-03-01'),
        p('nippon-india-small-cap-fund-direct-growth', 'sip', 0.5 * L, '2022-01-05'),
        p('icici-prudential-aggressive-hybrid-fund-direct-growth', 'lump', 40 * L, '2023-06-01'),
      ] },
    { key: 'lookalikes', name: 'Ten large-cap lookalikes', note: 'Seven large-cap funds, a Nifty 50 index fund and two flexi caps. Built to show what heavy overlap looks like.',
      positions: ['sbi-large-cap-direct-plan-growth', 'icici-prudential-large-cap-fund-direct-growth', 'nippon-india-large-cap-fund-direct-growth', 'axis-large-cap-fund-direct-growth',
        'mirae-asset-large-cap-fund-direct-growth', 'hdfc-large-cap-fund-direct-growth', 'canara-robeco-large-cap-fund-direct-growth', 'uti-nifty-fund-direct-growth',
        'hdfc-equity-fund-direct-growth', 'kotak-flexi-cap-fund-direct-growth'].map(id => p(id, 'lump', 50 * L, '2022-01-03')) },
    { key: 'core', name: 'Index core, active satellites', note: 'Four index funds carry most of the money; six active funds are there for a specific job each.',
      positions: [
        p('uti-nifty-fund-direct-growth', 'lump', 150 * L, '2021-07-01'),
        p('uti-nifty-next-50-index-fund-direct-growth', 'lump', 50 * L, '2021-07-01'),
        p('motilal-oswal-nifty-midcap-150-index-fund-direct-growth', 'lump', 50 * L, '2021-10-01'),
        p('nippon-india-nifty-smallcap-250-index-fund-direct-growth', 'lump', 30 * L, '2021-10-01'),
        p('parag-parikh-long-term-value-fund-direct-growth', 'lump', 60 * L, '2022-02-01'),
        p('icici-prudential-value-direct-growth', 'lump', 40 * L, '2022-02-01'),
        p('motilal-oswal-most-focused-midcap-30-fund-direct-growth', 'lump', 30 * L, '2022-06-01'),
        p('quant-small-cap-fund-direct-plan-growth', 'lump', 30 * L, '2022-06-01'),
        p('icici-prudential-technology-fund-direct-growth', 'lump', 20 * L, '2023-01-02'),
        p('sbi-pharma-fund-direct-growth', 'lump', 20 * L, '2023-01-02'),
      ] },
    { key: 'smid', name: 'Mid and small-cap SIPs', note: 'Five mid-cap and five small-cap funds, each on a monthly SIP since January 2021.',
      positions: ['hdfc-mid-cap-fund-direct-growth', 'kotak-mid-cap-fund-direct-growth', 'motilal-oswal-most-focused-midcap-30-fund-direct-growth', 'axis-midcap-fund-direct-growth',
        'nippon-india-growth-mid-cap-fund-direct-growth', 'nippon-india-small-cap-fund-direct-growth', 'sbi-small-midcap-fund-direct-growth', 'axis-small-cap-fund-direct-growth',
        'hdfc-small-cap-fund-direct-growth', 'tata-small-cap-fund-direct-growth'].map(id => p(id, 'sip', 0.5 * L, '2021-01-05')) },
  ];
});
