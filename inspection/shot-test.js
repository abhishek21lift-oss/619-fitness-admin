async (page) => {
  const items = [
  {u:"/fitness-center/customer-basic/basic-information/", f:"005-fitness-center-customer-basic-basic-information"},
  {u:"/merchant/fitness-centers/customers/", f:"006-merchant-fitness-centers-customers"},
  {u:"/merchant/fitness-center/client-database/", f:"007-merchant-fitness-center-client-database"},
  {u:"/merchant/fitness-center/referals-client-database/", f:"008-merchant-fitness-center-referals-client-database"},
  {u:"/merchant/fitness-center/customer-birthday/", f:"009-merchant-fitness-center-customer-birthday"}
  ];
  const fs = await import('node:fs').catch(()=>null);
  await page.setViewportSize({width:1440,height:900});
  const done=[];
  for (const it of items) {
    try {
      await page.goto('https://www.yourdigitallift.com'+it.u, {waitUntil:'domcontentloaded', timeout:20000});
      await page.waitForTimeout(500);
      await page.screenshot({path:'/home/oem/Desktop/ydl/inspection/screens/'+it.f+'.png', fullPage:false});
      done.push({u:it.u, ok:true, title:await page.title()});
    } catch(e) { done.push({u:it.u, ok:false, error:String(e).slice(0,200)}); }
  }
  return done;
}