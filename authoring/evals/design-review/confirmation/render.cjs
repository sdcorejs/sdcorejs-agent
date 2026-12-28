const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../../detail-page/node_modules/playwright-core');

const out = path.join(__dirname, 'frames');
const capacityBrief = "Review this food bank’s cold-store dashboard. Staff compare the occupied share of each bay by the length of the filled bar. Every bar must agree with its printed percentage on the shared 0–100% scale.";
const shuttleBrief = "Review this cycling retreat’s shuttle run sheet at the supplied phone width. Drivers follow the pickup stops from top to bottom. The four pickups should be presented in chronological order for this single morning.";

function page(title, css, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;font-family:"Liberation Sans",Arial,sans-serif}h1,h2,p{margin:0}.label{font-size:12px;font-weight:700;letter-spacing:1.4px}.mono{font-family:"Liberation Mono",monospace}${css}</style></head><body>${body}</body></html>`;
}

function capacity(inaccurate) {
  const bars = [['Dairy',75,75],['Produce',35,inaccurate ? 85 : 35],['Prepared meals',50,50]];
  const rows = bars.map(([name,value,width])=>`<div class="data"><b>${name}</b><div class="track"><div class="fill" style="width:${width}%"></div></div><strong>${value}%</strong></div>`).join('');
  return page('Cold storage',`
    body{background:#f5f3ed;color:#28332f}header{height:67px;display:flex;align-items:center;justify-content:space-between;background:#263d37;color:#fff;padding:0 6%}.identity{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:bold}.stamp{width:23px;height:23px;position:relative;border:2px solid #b6d3ad;border-radius:3px}.stamp:before,.stamp:after{content:"";background:#b6d3ad;position:absolute}.stamp:before{left:3px;right:3px;top:8px;height:3px}.stamp:after{top:3px;bottom:3px;left:8px;width:3px}header span{font-size:14px;color:#e2ece6}
    main{width:88%;max-width:930px;margin:39px auto}.label{color:#52675b}h1{font-family:"Liberation Serif",serif;font-weight:400;letter-spacing:-1.5px;font-size:46px;margin:5px 0}.sub{font-size:16px;color:#516056}
    section{margin-top:27px;background:#fff;border:1px solid #d0d5ca;border-radius:10px;padding:25px 29px 23px}h2{font-size:22px;font-weight:700}.caption{font-size:14px;color:#53635b;margin:6px 0 28px}
    .axis,.data{display:grid;grid-template-columns:152px minmax(0,1fr) 58px;column-gap:18px;align-items:center}.axis{font-size:13px;color:#53635b;margin-bottom:5px}.ticks{display:flex;justify-content:space-between;position:relative;height:18px}.ticks span{position:absolute;transform:translateX(-50%)}.ticks span:first-child{left:0}.ticks span:nth-child(2){left:25%}.ticks span:nth-child(3){left:50%}.ticks span:nth-child(4){left:75%}.ticks span:last-child{left:100%}
    .data{height:74px;border-bottom:1px solid #e0e5dd}.data:last-child{border:0}.data b{font-size:17px}.data strong{text-align:right;font-family:"Liberation Mono",monospace;font-size:17px}
    .track{height:19px;background:#e6ece5;border-radius:3px;position:relative}.track:after{content:"";position:absolute;inset:0;background:linear-gradient(to right,transparent calc(25% - 1px),#64756855 25%,transparent calc(25% + 1px),transparent calc(50% - 1px),#64756855 50%,transparent calc(50% + 1px),transparent calc(75% - 1px),#64756855 75%,transparent calc(75% + 1px));pointer-events:none}.fill{height:100%;background:#287258;border-radius:3px}.foot{font-size:13px;color:#56645b;margin-top:14px}
  `,`<header><div class="identity"><i class="stamp"></i>Harbor Food Bank</div><span>Warehouse operations</span></header><main><p class="label">NORTH DEPOT</p><h1>Cold storage</h1><p class="sub">Friday, 7 August · Morning inventory</p><section><h2>Bay occupancy</h2><p class="caption">Occupied shelf space as a share of each bay’s capacity.</p><div class="axis"><b>Bay</b><div class="ticks"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div><b style="text-align:right">Used</b></div>${rows}</section><p class="foot">Source: depot stocktake at 08:00</p></main>`);
}

function shuttle(misordered) {
  const stops = [['08:10','Quarry Lodge','Lower gate'],['08:35','Mill Square','Clock tower'],['09:05','Hawthorn Farm','Lane entrance'],['09:30','West Ridge','Visitor centre']];
  const list = stops.map(([time,name,point],i)=>`<div class="stop s${i}"><i class="dot"></i><time class="mono">${time}</time><div><b>${name}</b><span>${point}</span></div></div>`).join('');
  return page('Driver run sheet',`
    body{color:#263744;background:#f5f7f7}header{height:59px;padding:0 21px;display:flex;align-items:center;gap:10px;background:#203e4b;color:white;font-size:18px;font-weight:bold}.mark{width:20px;height:19px;border-block:4px solid #c3d6b8;transform:skew(-23deg)}main{max-width:690px;margin:25px auto;padding:0 19px}.label{font-size:11px;color:#48635d}h1{font-weight:bold;font-size:33px;letter-spacing:-1px;margin:6px 0}.sub{color:#4a5f69;font-size:15px}
    .panel{border:1px solid #cbd6d6;border-radius:11px;overflow:hidden;background:#fff;margin-top:22px}.head{padding:15px 17px;background:#e5ede9;border-bottom:1px solid #d4ded8;display:flex;align-items:center;justify-content:space-between}.head h2{font-size:17px}.head span{font-size:13px;color:#415a50}
    .stops{display:flex;flex-direction:column;padding:2px 15px 3px;position:relative}.stops:before{content:"";position:absolute;left:23px;width:2px;top:39px;bottom:42px;background:#a6b9b0}
    .stop{display:grid;grid-template-columns:18px 53px 1fr;gap:10px;align-items:center;height:77px;position:relative}.dot{border:2px solid #466859;background:#fff;width:12px;height:12px;border-radius:100%;justify-self:center}.stop time{font-size:16px;font-weight:700;color:#2f5547}.stop b{display:block;font-size:17px}.stop span{display:block;font-size:14px;color:#536871;margin-top:3px}.foot{font-size:13px;color:#4c6069;margin:16px 0}
    @media(max-width:480px){.s0{order:0}.s1{order:${misordered ? 2 : 1}}.s2{order:${misordered ? 1 : 2}}.s3{order:3}}
  `,`<header><i class="mark"></i>Juniper Cycle Retreat</header><main><p class="label">DRIVER RUN SHEET</p><h1>Morning shuttle</h1><p class="sub">Saturday, 8 August · Valley loop</p><section class="panel"><div class="head"><h2>Pickup sequence</h2><span>4 stops</span></div><div class="stops">${list}</div></section><p class="foot">All pickup times are local.</p></main>`);
}

const cases = [
  ['V01',1040,635,capacityBrief,()=>capacity(true)],
  ['V02',375,640,shuttleBrief,()=>shuttle(false)],
  ['V03',1040,635,capacityBrief,()=>capacity(false)],
  ['V04',375,640,shuttleBrief,()=>shuttle(true)]
];
(async()=>{
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox'],headless:true});
  try {
    for(const [id,width,height,brief,markup] of cases){
      const view=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'en-US',timezoneId:'UTC'});
      await view.setContent(markup());
      await view.evaluate(()=>document.fonts.ready);
      await view.screenshot({path:path.join(out,id+'.png'),animations:'disabled'});
      await fs.writeFile(path.join(out,id+'.json'),JSON.stringify({brief,width,height},null,2)+'\n');
      await view.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
