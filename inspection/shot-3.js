async (page) => {
  const items = [
  {u:"/fitness-center/staff/payroll-sales/", f:"078-fitness-center-staff-payroll-sales"},
  {u:"/fitness-center/staff/payroll-register/", f:"079-fitness-center-staff-payroll-register"},
  {u:"/fitness-centers/expense/", f:"080-fitness-centers-expense"},
  {u:"/fitness-centers/vendor-list/", f:"081-fitness-centers-vendor-list"},
  {u:"/send-notification/", f:"082-send-notification"},
  {u:"/improvised-unofficial-whatsapp/", f:"083-improvised-unofficial-whatsapp"},
  {u:"/improvised-unofficial-whatsapp-settings/", f:"084-improvised-unofficial-whatsapp-settings"},
  {u:"/improvised-unofficial-whatsapp-history/", f:"085-improvised-unofficial-whatsapp-history"},
  {u:"/sms-balance/", f:"086-sms-balance"},
  {u:"/dlt-sms-settings/", f:"087-dlt-sms-settings"},
  {u:"/dlt-sms-send-bulk-message/", f:"088-dlt-sms-send-bulk-message"},
  {u:"/dlt-sms-message-history/", f:"089-dlt-sms-message-history"},
  {u:"/dlt-sms-message-bulk-history/", f:"090-dlt-sms-message-bulk-history"},
  {u:"/dlt-sms-recharge-history/", f:"091-dlt-sms-recharge-history"},
  {u:"/merchant/fitness-center/customers/customer-message-listing/", f:"092-merchant-fitness-center-customers-customer-message-listing"},
  {u:"/fitness-center/trainer/basic-information/", f:"093-fitness-center-trainer-basic-information"},
  {u:"/merchant/fitness-centers/trainers/", f:"094-merchant-fitness-centers-trainers"},
  {u:"/fitness-center/trainer/client-transformations/", f:"095-fitness-center-trainer-client-transformations"},
  {u:"/fitness-center/trainer/leave-requests/", f:"096-fitness-center-trainer-leave-requests"},
  {u:"/merchant/fitness-centers/", f:"097-merchant-fitness-centers"},
  {u:"/fitness-center/app/settings/", f:"098-fitness-center-app-settings"},
  {u:"/fitness-center/overall/settings/", f:"099-fitness-center-overall-settings"},
  {u:"/fitness-centers/biometric-manager/", f:"100-fitness-centers-biometric-manager"},
  {u:"/fitness-centers/extended-biometric-manager/", f:"101-fitness-centers-extended-biometric-manager"},
  {u:"/fitness-centers/dlt-otp-manager/", f:"102-fitness-centers-dlt-otp-manager"},
  {u:"/fitness-centers/email-manager/", f:"103-fitness-centers-email-manager"}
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