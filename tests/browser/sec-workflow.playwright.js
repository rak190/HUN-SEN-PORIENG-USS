// Actual component/handler; synthetic loader. See sec-export.test.ts for real loader authorization.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
async page => {
  await page.unroute('**/api/homeroom/sec/export');
  const check=(value,message)=>{if(!value)throw Error(message);};
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:4190/homeroom/sec');
  const preview=page.getByRole('button',{name:'មើលជាមុន',exact:true});
  const download=page.getByRole('button',{name:'ទាញយកតារាង SEC',exact:true});
  await preview.waitFor();check(await download.isDisabled(),'No export before preview');
  await preview.click();await page.getByRole('heading',{name:'សេចក្តីសង្ខេបមុនទាញយក'}).waitFor();
  check(await download.isDisabled(),'Incomplete export requires acknowledgment');
  await page.getByRole('checkbox',{name:/ឯកសារនេះជាសេចក្តីព្រាង/}).check();
  const event=page.waitForEvent('download');await download.click();const exported=await event;await exported.saveAs('.playwright-cli/sec-browser.xlsx');
  check((await exported.suggestedFilename()).includes('8ខ_2026-2027'),'Real class/year filename');
  await page.getByLabel('ឈ្មោះគ្រូជាអក្សរខ្មែរ',{exact:true}).fill('គ្រូ សាកល្បង កែតម្រូវ');
  check(await download.isDisabled(),'Editing invalidates preview');
  await preview.click();await page.getByRole('heading',{name:'សេចក្តីសង្ខេបមុនទាញយក'}).waitFor();
  await page.getByRole('checkbox',{name:/ឯកសារនេះជាសេចក្តីព្រាង/}).check();
  const editedDownload=page.waitForEvent('download');await download.click();await editedDownload;
  await page.screenshot({path:'.playwright-cli/sec-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page fits phone viewport');
  await page.screenshot({path:'.playwright-cli/sec-mobile.png',fullPage:true});
  await page.getByRole('checkbox',{name:/ឯកសារនេះជាសេចក្តីព្រាង/}).check();
  await page.route('**/api/homeroom/sec/export',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'សាកល្បងបណ្ដាញបរាជ័យ'})}));
  await download.click();await page.getByRole('alert').waitFor();check(await download.isEnabled(),'Network failure keeps preview and retry available');
  return {result:'PASS',coverage:'Actual SEC UI, preview, draft consent, XLSX download, stale invalidation, retry, desktop and phone',boundary:'Synthetic roster and simulated authenticated loader; no school records or live Supabase sessions'};
}
