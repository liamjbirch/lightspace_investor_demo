// Render our existing brand and accepted fictional quote values. No network or image API.
const {chromium}=require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE});
  try {
    const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
    await page.route(/^https?:/,route=>route.abort());
    await page.goto(pathToFileURL(path.join(root,'share-preview/card.html')).href);
    await page.evaluate(()=>document.fonts.ready);
    if(await page.evaluate(()=>document.documentElement.scrollHeight>630||document.documentElement.scrollWidth>1200))throw new Error('Share preview overflows');
    fs.mkdirSync(path.join(root,'public/share'),{recursive:true});
    await page.screenshot({path:path.join(root,'public/share/dealer-quoting-v1.png')});
    console.log('Rendered 1200 x 630 DocuScout preview from existing UI and fictional quote values.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
