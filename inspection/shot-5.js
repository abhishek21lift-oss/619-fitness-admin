async (page) => {
  const items = [
  {u:"/fitness-center/workout-plan/diet-plan-list/", f:"130-fitness-center-workout-plan-diet-plan-list"},
  {u:"/diet/master-diet-item/", f:"131-diet-master-diet-item"},
  {u:"/fitness-center/workout/client-recipe-list/", f:"132-fitness-center-workout-client-recipe-list"},
  {u:"/fitness-center/workout/recipe-list/", f:"133-fitness-center-workout-recipe-list"},
  {u:"/fitness-center/exercise/exercise-list/", f:"134-fitness-center-exercise-exercise-list"},
  {u:"/community/pending-home-page/", f:"135-community-pending-home-page"},
  {u:"/app-challenge/basic-information/", f:"136-app-challenge-basic-information"},
  {u:"/app-challenge/challenge-list/", f:"137-app-challenge-challenge-list"},
  {u:"/app-challenge/group/group-basic-information/", f:"138-app-challenge-group-group-basic-information"},
  {u:"/app-challenge/group/group-list/", f:"139-app-challenge-group-group-list"},
  {u:"/all_tutorial_videos/", f:"140-all_tutorial_videos"},
  {u:"/admin_dashboard/", f:"141-admin_dashboard"},
  {u:"/book-appoinment/", f:"142-book-appoinment"},
  {u:"/fitness-center/wallet-category/basic-information/", f:"143-fitness-center-wallet-category-basic-information"},
  {u:"/fitness-center/category/category-list/", f:"144-fitness-center-category-category-list"},
  {u:"/fitness-center/activity/basic-information/", f:"145-fitness-center-activity-basic-information"},
  {u:"/fitness-center/activity/activity-list/", f:"146-fitness-center-activity-activity-list"},
  {u:"/fitness-center/activity/activity-traffic/", f:"147-fitness-center-activity-activity-traffic"},
  {u:"/fitness-center/activity/activity-register/", f:"148-fitness-center-activity-activity-register"},
  {u:"/ecommerce/store/basic-information/", f:"149-ecommerce-store-basic-information"},
  {u:"/ecommerce/store-list/", f:"150-ecommerce-store-list"},
  {u:"/ecommerce/product-order-list/", f:"151-ecommerce-product-order-list"}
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