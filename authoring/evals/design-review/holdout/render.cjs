const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../../detail-page/node_modules/playwright-core');

const root = path.join(__dirname, 'frames');
const stockBrief = "Review this nursery dispatch sheet. The shift lead assigned Silver Birch to be collected first. A picker should be able to tell which consignment has that priority from the row where the priority marker appears.";
const parcelBrief = "Review this mobile parcel pickup screen. The customer is standing at a locker and needs to read the entire six-digit collection code from this screen at the supplied phone width.";
const riverBrief = "Review this river monitoring dashboard. At noon, an analyst should be able to use the chart and its legend to tell which named gauge is above the 2.0 m watch level.";

function document(title, css, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>
    *{box-sizing:border-box}html,body{margin:0}body{font-family:"Liberation Sans",Arial,sans-serif;color:#212e29}
    h1,h2,h3,p{margin:0}svg{display:block}.mono{font-family:"Liberation Mono",monospace}.label{letter-spacing:1.3px;font-weight:700;font-size:12px}
    ${css}</style></head><body>${body}</body></html>`;
}

function stock(misplaced) {
  const lots = [
    ['N–214', 'Coastal Pine', 'North yard', '12 trays'],
    ['N–219', 'Silver Birch', 'Glasshouse 2', '8 trays'],
    ['N–223', 'Field Maple', 'West yard', '16 trays'],
    ['N–227', 'Alder', 'Glasshouse 4', '6 trays']
  ];
  const rows = lots.map(([id, plant, zone, count], i) => `<div class="row">
    <span class="mono id">${id}</span><b>${plant}</b><span>${zone}</span><span>${count}</span>
    <span>${i === (misplaced ? 2 : 1) ? '<strong class="tag"><i></i>Collect first</strong>' : '<span class="dash">—</span>'}</span></div>`).join('');
  return document('Dispatch sheet', `
    body{background:#f5f5ee;color:#202e26}.top{height:64px;background:#254737;color:white;display:flex;align-items:center;justify-content:space-between;padding:0 6%}
    .brand{font-size:19px;font-weight:700;display:flex;align-items:center;gap:11px}.top .right{color:#dbe6dd;font-size:14px}.leaf{display:inline-flex;gap:3px;align-items:center}.leaf i{display:block;width:8px;background:#c6dc8b;border-radius:6px}.leaf i:first-child{height:15px}.leaf i:nth-child(2){height:25px}.leaf i:nth-child(3){height:19px}
    main{width:88%;max-width:1120px;margin:42px auto}.label{color:#53644b}h1{font-family:"Liberation Serif",serif;font-size:48px;font-weight:400;line-height:1.12;letter-spacing:-1.4px;margin:7px 0}
    .sub{color:#4d5b50;font-size:16px}.sheet{margin-top:30px;border:1px solid #cad2c5;border-radius:8px;overflow:hidden;background:white}
    .gridhead,.row{display:grid;grid-template-columns:15% 24% 25% 16% 20%;align-items:center;padding:0 24px}.gridhead{height:47px;background:#e5ebdf;color:#374a39;font-size:13px;font-weight:bold}.row{height:71px;border-top:1px solid #dfe4d9;font-size:16px}.row b{font-size:18px}.id{color:#4e5d50;font-size:14px}.dash{color:#647368}
    .tag{display:inline-flex;gap:8px;align-items:center;background:#eaf1b8;color:#36460a;border-radius:100px;padding:7px 12px;font-size:14px}.tag i{width:7px;height:7px;border-radius:50%;background:#647916}
    .foot{margin-top:15px;text-align:right;color:#536254;font-size:13px}
  `, `<header class="top"><div class="brand"><span class="leaf"><i></i><i></i><i></i></span>Hearthside Nursery</div><span class="right">Dispatch desk</span></header><main><p class="label">OUTBOUND OPERATIONS</p><h1>Morning dispatch</h1><p class="sub">Thursday, 14 May &nbsp;·&nbsp; Yard collection</p><section class="sheet"><div class="gridhead"><span>Lot</span><span>Consignment</span><span>Collection area</span><span>Quantity</span><span>Priority</span></div>${rows}</section><p class="foot">4 consignments &nbsp;·&nbsp; 42 trays total</p></main>`);
}

function parcel(clipped) {
  return document('Locker pickup', `
    body{background:#f7f5f0;color:#25273a}.header{height:62px;background:#293448;color:#fff;display:flex;align-items:center;padding:0 22px;gap:11px;font-size:19px;font-weight:700}.box{height:22px;width:22px;border:2px solid #f0c973;border-radius:4px;display:inline-flex;justify-content:center;align-items:flex-start}.box:before{content:"";width:5px;height:8px;background:#f0c973}
    main{padding:29px 21px}.label{color:#536070;font-size:11px}h1{font-size:34px;letter-spacing:-1.2px;line-height:1.12;margin:7px 0 8px}.sub{font-size:15px;color:#4b5365}
    .card{margin-top:24px;border:1px solid #cdcfd1;background:#fff;border-radius:14px;overflow:hidden}
    .ticket{padding:22px 20px 21px;border-bottom:1px dashed #b8bdc4}.ticket h2{font-size:17px}.code{white-space:nowrap;overflow:hidden;display:flex;gap:8px;margin:17px 0 12px;width:${clipped ? '187px' : '100%'}}
    .pair{background:#edf1f7;color:#243950;font:700 32px/57px "Liberation Mono",monospace;letter-spacing:2px;min-width:69px;flex:none;text-align:center;border-radius:7px}.tip{font-size:14px;color:#4b5364}
    .meta{padding:17px 20px;display:flex;flex-direction:column;gap:4px}.meta b{font-size:16px}.meta span{font-size:14px;color:#4e5663}.deadline{margin-top:20px;font-size:14px;line-height:1.6;color:#4e5663}.deadline b{display:block;color:#2b3341;font-size:15px}
  `, `<header class="header"><i class="box"></i>Postway</header><main><div class="label">LOCKER PICKUP</div><h1>Ready to collect</h1><p class="sub">Parcel PW–67841</p><section class="card"><div class="ticket"><h2>Your collection code</h2><div class="code"><span class="pair">08</span><span class="pair">46</span><span class="pair">93</span></div><p class="tip">Enter all six digits on the locker keypad.</p></div><div class="meta"><b>North Arcade Lockers</b><span>Entrance B · Ground floor</span></div></section><p class="deadline"><b>Collect by Friday, 15 May</b>Available until 9 pm.</p></main>`);
}

function river(ambiguous) {
  const embankment = '#007668', mill = ambiguous ? embankment : '#913c72';
  const embankmentStyle = `stroke="${embankment}"`;
  const millStyle = `stroke="${mill}" ${ambiguous ? '' : 'stroke-dasharray="10 6"'}`;
  const series = (style, points) => `<polyline points="${points}" ${style} fill="none" stroke-width="4" stroke-linejoin="round"/>`;
  const swatch = style => `<svg width="30" height="15" aria-hidden="true"><path d="M0 8H30" ${style} fill="none" stroke-width="4"/></svg>`;
  const watch = '#655931';
  const grid = [[30,'3.0'],[90,'2.0'],[150,'1.0'],[210,'0.0']].map(([y,v]) => `<path d="M42 ${y}H648" stroke="#d8dfe2"/><text x="31" y="${y+5}" text-anchor="end">${v}</text>`).join('');
  const times = [[42,'06:00'],[193,'09:00'],[345,'12:00'],[496,'15:00'],[648,'18:00']].map(([x,t]) => `<text x="${x}" y="235" text-anchor="middle">${t}</text>`).join('');
  return document('River gauges', `
    body{background:#f0f2f3;color:#24363b}.top{height:62px;border-bottom:1px solid #cbd6d7;display:flex;align-items:center;justify-content:space-between;padding:0 32px;background:#fff}.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:18px}.band{width:22px;height:16px;border-block:4px solid #007668;transform:skew(-18deg)}.date{font-size:14px;color:#506369}
    main{margin:31px auto;width:calc(100% - 64px);max-width:800px}.label{color:#53656a}h1{font-size:34px;letter-spacing:-1px;margin:6px 0 20px}.panel{background:#fff;border:1px solid #cbd4d7;border-radius:10px;padding:23px 24px 18px}
    h2{font-size:19px}.legend{display:flex;gap:25px;margin:15px 0 7px;font-size:14px}.legend span{display:flex;align-items:center;gap:7px}.plot{width:100%;height:auto}.plot text{font-family:"Liberation Sans",sans-serif;fill:#42565c;font-size:14px}.foot{font-size:13px;color:#4d5e63;margin-top:12px}
  `, `<header class="top"><div class="brand"><i class="band"></i>Estuary Watch</div><span class="date">14 May 2026</span></header><main><p class="label">RIVER MONITORING</p><h1>North Reach</h1><section class="panel"><h2>Water level by gauge</h2><div class="legend"><span>${swatch(embankmentStyle)}Embankment</span><span>${swatch(millStyle)}Mill Bridge</span></div><svg class="plot" viewBox="0 0 682 249" role="img" aria-label="River gauge levels over time">${grid}${times}<path d="M345 30V210" stroke="#c8d2d4" stroke-dasharray="3 4"/><path d="M42 90H648" stroke="${watch}" stroke-width="1.7" stroke-dasharray="3 3"/><text x="640" y="75" text-anchor="end" style="fill:${watch}">Watch level · 2.0 m</text>${series(embankmentStyle,'42,123 193,103 345,60 496,75 648,116')}${series(millStyle,'42,111 193,134 345,153 496,130 648,139')}</svg></section><p class="foot">Gauge readings in metres above the local datum.</p></main>`);
}

const cases = [
  ['U01', 820, 640, riverBrief, () => river(false)],
  ['U02', 360, 660, parcelBrief, () => parcel(true)],
  ['U03', 1140, 680, stockBrief, () => stock(false)],
  ['U04', 820, 640, riverBrief, () => river(true)],
  ['U05', 1140, 680, stockBrief, () => stock(true)],
  ['U06', 360, 660, parcelBrief, () => parcel(false)]
];

(async () => {
  await fs.mkdir(root, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--no-sandbox'], headless: true });
  try {
    for (const [id, width, height, brief, create] of cases) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC' });
      await page.setContent(create());
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(root, id + '.png'), animations: 'disabled' });
      await fs.writeFile(path.join(root, id + '.json'), JSON.stringify({ brief, width, height }, null, 2) + '\n');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
