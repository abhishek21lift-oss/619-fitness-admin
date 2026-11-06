async (page) => {
  const items = [
  {u:"/fitness-centers/events/", f:"104-fitness-centers-events"},
  {u:"/fitness-center/equipment/list/", f:"105-fitness-center-equipment-list"},
  {u:"/fitness-centers/notices/", f:"106-fitness-centers-notices"},
  {u:"/fitness-centers/rules/", f:"107-fitness-centers-rules"},
  {u:"/fitness-centers/change-currency/", f:"108-fitness-centers-change-currency"},
  {u:"/fitness-centers/feedback/", f:"109-fitness-centers-feedback"},
  {u:"/fitness-center/account/basic-information/", f:"110-fitness-center-account-basic-information"},
  {u:"/merchant/fitness-centers/accounts/", f:"111-merchant-fitness-centers-accounts"},
  {u:"/merchant/fitness-centers/accounts-access-control/", f:"112-merchant-fitness-centers-accounts-access-control"},
  {u:"/merchant/fitness-centers/staff-trainer-target/", f:"113-merchant-fitness-centers-staff-trainer-target"},
  {u:"/gym-members-report-data/", f:"114-gym-members-report-data"},
  {u:"/merchant/fitness-center/customers/traffic/", f:"115-merchant-fitness-center-customers-traffic"},
  {u:"/merchant/fitness-center/customers/checkins-leaderboard/", f:"116-merchant-fitness-center-customers-checkins-leaderboard"},
  {u:"/fitness-center/app/permission/", f:"117-fitness-center-app-permission"},
  {u:"/fitness-center-categories/", f:"118-fitness-center-categories"},
  {u:"/fitness-center/gallery/basic-information/", f:"119-fitness-center-gallery-basic-information"},
  {u:"/merchant/gallery/gallery-list/", f:"120-merchant-gallery-gallery-list"},
  {u:"/fitness-center/action/action-item/", f:"121-fitness-center-action-action-item"},
  {u:"/merchant/action-item-list/", f:"122-merchant-action-item-list"},
  {u:"/fitness-center/action/quick-action-item/", f:"123-fitness-center-action-quick-action-item"},
  {u:"/merchant/quick-action-item-list/", f:"124-merchant-quick-action-item-list"},
  {u:"/fitness-center/banner/basic-information/", f:"125-fitness-center-banner-basic-information"},
  {u:"/merchant/banner/banner-list/", f:"126-merchant-banner-banner-list"},
  {u:"/fitness-center/app/social-link/", f:"127-fitness-center-app-social-link"},
  {u:"/fitness-centers/measurement_settings/", f:"128-fitness-centers-measurement_settings"},
  {u:"/fitness-center/workout-plan/workout-plan-list/", f:"129-fitness-center-workout-plan-workout-plan-list"}
  ];
  await page.setViewportSize({width:1440,height:900});
  const done=[];
  for (const it of items) {
    try {
      await page.goto('https://www.yourdigitallift.com'+it.u, {waitUntil:'domcontentloaded', timeout:20000});
      await page.waitForTimeout(400);
      await page.screenshot({path:'/home/oem/Desktop/ydl/inspection/screens/'+it.f+'.png', fullPage:false});
      done.push({u:it.u, ok:true, title:await page.title()});
    } catch(e) { done.push({u:it.u, ok:false, error:String(e).slice(0,200)}); }
  }
  return done;
}