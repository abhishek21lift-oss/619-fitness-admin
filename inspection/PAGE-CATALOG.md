# Page Catalog — Your Digital Lift (619 Fitness Studio)

> Auto-generated from the authenticated crawl of 152 accessible pages on 5 Nov 2026.
> Each entry lists the observed screen headings, forms and fields, tables, and actions.
> Screenshot paths are relative to `inspection/`. Field names are the live HTML `name` attributes,
> not guessed labels. See `DOCUMENTATION.md` for workflows, design system, and build plan.

## Contents

- [Dashboard](#dashboard) (1)
- [Enquiry](#enquiry) (2)
- [Follow Ups](#follow-ups) (1)
- [Members](#members) (7)
- [Analysis](#analysis) (20)
- [Memberships](#memberships) (7)
- [Batches & Classes](#batches-classes) (16)
- [Accounts](#accounts) (28)
- [Notification & WhatsApp](#notification-whatsapp) (11)
- [Trainers](#trainers) (4)
- [Fitness Center](#fitness-center) (13)
- [Staff](#staff) (4)
- [Attendance Reports](#attendance-reports) (3)
- [App Settings](#app-settings) (23)
- [Tutorial & Help Videos](#tutorial-help-videos) (2)
- [Appointments](#appointments) (1)
- [More Options](#more-options) (9)
- [Log Out](#log-out) (1)

## Dashboard

### Dashboard

- **URL:** `/fitness-center/dashboard/`
- **Screenshot:** `screens/000-fitness-center-dashboard.png`
- **Headings:** 619 FITNESS STUDIO (Kalyanpur) · Summary.
- **Form** `POST .` — `response followup id` (hidden)
- Unlabeled layout table (11 rows)
- **Actions:** Today · Last 7 Days · Last 15 Days · Last 30 Days · Last 90 Days · Custom Date
- **Screen text:**  If messages are still failing, please logout and re-scan the QR code. If the QR code does not appear, wait 15 minutes and try again. Avoid scanning exactly at the start of the hour (e.g., 1:00 PM, 2:00 PM). Add Enquiry Quick Billing Receipts Quick Follow Up Q…


## Enquiry

### Add Enquiry

- **URL:** `/merchant/fitness-center/customers/enquiry-form/`
- **Screenshot:** `screens/001-merchant-fitness-center-customers-enquiry-form.png`
- **Headings:** Enquiry Basic Information · Add Follow up · Interested Gym Services & Referral · Emergency contact
- **Form** `POST .` — `customer first name` (text); `customer last name` (text); `email` (text); `country code` (text); `mobileNo` (text); `add alternate` (checkbox); `alt country code` (text); `alternate mobileNo` (text); `em mobileNo` (text); `dob` (text); `enquiry date` (text); `created by` (select) {619 Fitness Studio / Abhishek Katiyar}; `gender` (radio); `gender` (radio); `gender` (radio); `street1` (text); `street2` (text); `company name` (text); `cust gst no` (text); `aadhar` (number); `pan card` (text); `source promo` (select) {Unknown / Exterior Sign / Media Article / Television / Promotions}; `source enquiry` (select) {Unknown / Lead from Facebook / Call / Whatsapp / POS Referral}; `primary tag` (select) {Select Primary Tag}; `secondary tag` (select) {Select Secondary Tag}; `assign trainer select` (select) {Assign Trainer / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `fol stage` (select) {Tapped / Untapped}; `follow up type` (select) {Enquiry}; `employee select` (select) {619 Fitness Studio / Abhishek Katiyar / Abhishek Katiyar / Narayan Chandel / Rajat Katiyar}; `followup response` (select) {Follow up Again / Successful Follow up / Not Interested - High Price / Not Interested - Joined Another Gym / Not Interested - Wrong Number}; `foll lead type` (select) {Select The Convertibility / Hot / Warm / Maybe / Cold / Not so interested / Expected}; `expected date` (date); `expected amt` (text); `followup date` (text); `contact type` (select) {Phone / In Person / Email / Whatsapp / SMS}; `followup notes` (textarea); `customer notes` (textarea); `trainer select` (select) {Referral by Trainer/Employee / 619 Fitness Studio / Abhishek Katiyar / Abhishek Katiyar / Narayan Chandel}; `cust id` (text); `cust outside referal` (text); `emp status` (select) {Unknown / STUDENT / WORKING / NOT WORKING / SELF EMPLOYED}; `occupation name` (text); `fitness category` (checkbox); `fitness category` (checkbox); `city` (text); `state` (text); `country` (text); `pincode` (text); `em first name` (text); `em last name` (text); `em email` (text); `relationship` (text); `customer save` (submit); `customer save` (submit)
- **Actions:** Lookup Member code · Lookup Enquiry code · Back · Save & Close · Save
- **Screen text:** Enquiry Basic Information Customer Name * Customer Email Mobile Number * Customer reluctant to give Mobile Number. This mobile number is already registered with system. Click here to view client profile. Alternate Mobile Number By Adding this you understand th…

### Enquiry List

- **URL:** `/merchant/fitness-center/customers/enquiry-list/`
- **Screenshot:** `screens/002-merchant-fitness-center-customers-enquiry-list.png`
- **Headings:** Filters · Enquiries · Gender · Lead Status · Members by Age · Lead Type · Enquiries List · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED ENQUIRY ? · ARE YOU SURE YOU WANT TO DELETE THIS ENQUIRY ? · SEND WHATSAPP MESSAGE · Send Notification · Notification · Notification Body · Schedule Follow Up · Ashish kumar · vIKRAMJEET SINGH
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `lead status` (checkbox); `lead status` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `un pub button` (button); `del button` (button); `export to csv` (submit); `all reset` (submit); `dropdown` (select) {All Data 📅 / This Month (01 November 2026 - 05 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 30 Days (06 October 2026 - 05 November 2026) / Last 15 Days (21 October 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `source promo` (select) {All / Lead by APP / Unknown / GOOGLE ADS / FACEBOOK}; `emp status` (select) {All / Male / Female / Other}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `lead status select` (select) {Open Enquiries / Not Interested}; `staff assign select` (select) {All Staff / Not Assigned / 619 Fitness Studio / Abhishek Katiyar}; `on trial` (select) {All / Yes / No}; `fol stage` (select) {All Stage / Untapped / Tapped}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `filter by` (select) {By Created Date / By Follow up Stage}; `source enquiry` (select) {All / Walk In / Lead from Facebook / Call / Whatsapp}; `mark as tapped` (submit); `send notification` (button); `send whatsapp` (button); `text sms body` (textarea); `send whatsapp` (submit); `noti name` (text); `noti body` (textarea); `send notification` (submit); `check all box` (checkbox); `center id` (checkbox); `follow up type 342670153` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 342670153` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar}; `followup response 342670153` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 342670153` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 342670153` (date); `expected amt 342670153` (number); `followup date 342670153` (text); `contact type 342670153` (select) {Phone / In Person / Email / Whatsapp / SMS}; `followup notes 342670153` (textarea); `add followup 342670153` (button); `center id` (checkbox); `follow up type 196386556` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 196386556` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar}; `followup response 196386556` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 196386556` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}
- Table (2 rows): #, Date, Staff Name, Total Enquiries(Open & Not Interested) Added, 1, 2
- Table (10 rows): Enquiry Code, Date of Enquiry, Name & Number, Trial Booked, Remarks, Handled By, Source of Enquiry, Source of Promotion, Comment, Action
- **Actions:** Close · Apply · Search · Deactivated Enquiries · No · Add Enquiry · Export to CSV · View Analysis · Submit · Mark as Tapped · Send WhatsApp · Cancel · Send Notification · Copy code · Actions
- **Screen text:** x Filters Enquiries Select any of the following and click on Apply Filter. Gender Total Males Total Females Lead Status Open Enquiry Not Interested Members by Age Age 18-24 Age 25-34 Age 35-44 Age 45-54 Age 55-64 Lead Type Hot / Expected Warm / May be Cold / N…


## Follow Ups

### Follow Ups

- **URL:** `/merchant/fitness-center/customers/follow-up-list/`
- **Screenshot:** `screens/003-merchant-fitness-center-customers-follow-up-list.png`
- **Headings:** Follow Up Dashboard Welcome, 619 Fitness · Transfer Follow Ups · Transfer From · Transfer to · ARE YOU SURE YOU WANT TO DELETE SELECTED FOLLOW-UP ?
- **Form** `POST .` — `response followup id` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `del button` (button); `action button` (hidden); `transfer from` (select) {619 Fitness Studio / Abhishek Katiyar}; `transfer to` (select) {619 Fitness Studio / Abhishek Katiyar}; `transfer followups` (submit); `gender select` (select) {All / Male / Female / Other}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `type select` (select) {All Status / Open / Follow Ups Done / Not Interested / Successful}; `staff assign select` (select) {All Staff / System Generated / 619 Fitness Studio / Abhishek Katiyar}; `cust followup type` (select) {Missed /Due Follow Ups / Follow Ups Done / Expected Follow Ups}; `end picker date` (text); `start picker date` (text); `comment added select` (select) {All Staff / System Generated / 619 Fitness Studio / Abhishek Katiyar}; `client rep select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar}; `followup type` (select) {All Follow Up Type / Membership Renewal / Membership Enquiry / Enquiry / Re-Enquiry}; `client select` (select) {All / Enquiry / Member}; `export to csv` (submit); `show staff insights` (checkbox)
- **Actions:** Transfer Follow ups · View Analysis · Close · Transfer follow ups · No · Export to CSV
- **Screen text:** Follow Up Dashboard Welcome, 619 Fitness 619 FITNESS STUDIO (Kalyanpur) Transfer Follow ups View Analysis x Transfer Follow Ups Transfer From Select the staff from whom you wish to transfer all the OPEN followups. Select Staff from 619 Fitness Studio Abhishek …


## Members

### Add Member

- **URL:** `/fitness-center/customer/basic-information/`
- **Screenshot:** `screens/004-fitness-center-customer-basic-information.png`
- **Headings:** Member Information · Member Status · New Enquiry · Referral · Customer Address · Emergency contact
- **Form** `POST .` — `customer first name` (text); `customer last name` (text); `email` (text); `country code` (text); `mobileNo` (text); `add alternate` (checkbox); `alt country code` (text); `alternate mobileNo` (text); `dob` (text); `enquiry date` (text); `created by` (select) {619 Fitness Studio / Abhishek Katiyar}; `gender` (radio); `gender` (radio); `gender` (radio); `ref no` (text); `aadhar` (number); `pan card` (text); `cust gst no` (text); `company name` (text); `assign trainer select` (select) {Assign Trainer / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `customer notes` (textarea); `trainer select` (select) {Referral by Trainer/Employee / 619 Fitness Studio / Abhishek Katiyar / 619 Fitness Studio / Abhishek Katiyar}; `cust id` (text); `cust outside referal` (text); `source promo` (select) {Unknown / Google Ads / Facebook / Instagram / Word Of Mouth}; `primary tag` (select) {Select Primary Tag}; `secondary tag` (select) {Select Secondary Tag}; `emp status` (select) {Unknown / STUDENT / WORKING / NOT WORKING / SELF EMPLOYED}; `street1` (text); `street2` (text); `city` (text); `state` (text); `country` (text); `pincode` (text); `em first name` (text); `em last name` (text); `em email` (text); `em mobileNo` (number); `relationship` (text); `customer save` (submit); `customer save` (submit)
- **Actions:** Lookup Member code · Lookup Enquiry code · Back · Save & Close · Save
- **Screen text:** Member Information Member Name * Member Email Mobile Number * Customer reluctant to give Mobile Number. Alternate Mobile Number By Adding this you understand that, the Members with Alternate number can not use your Gym Mobile Application. Strongly Recommended …

### Add Quick Member

- **URL:** `/fitness-center/customer-basic/basic-information/`
- **Screenshot:** `screens/005-fitness-center-customer-basic-basic-information.png`
- **Headings:** Add Member Information · Member Status · New Enquiry · Referral · Customer Address · Emergency contact
- **Form** `POST .` — `customer first name` (text); `customer last name` (text); `email` (text); `country code` (text); `mobileNo` (text); `add alternate` (checkbox); `alt country code` (text); `alternate mobileNo` (text); `created by` (select) {619 Fitness Studio / Abhishek Katiyar}; `gender` (radio); `gender` (radio); `dob` (text); `customer notes` (textarea); `ref no` (text); `cust gst no` (text); `trainer select` (select) {Referral by Trainer/Employee / 619 Fitness Studio / Abhishek Katiyar / 619 Fitness Studio / Abhishek Katiyar}; `cust id` (text); `source promo` (select) {Unknown / GOOGLE ADS / FACEBOOK / INSTAGRAM / WORD OF MOUTH}; `emp status` (select) {Unknown / STUDENT / WORKING / NOT WORKING / SELF EMPLOYED}; `company name` (text); `street1` (text); `street2` (text); `city` (text); `state` (text); `country` (text); `pincode` (text); `em first name` (text); `em last name` (text); `em email` (text); `em mobileNo` (text); `relationship` (text); `customer save` (submit); `customer save` (submit)
- **Actions:** Lookup Member code · Lookup Enquiry code · Back · Save & Close · Save
- **Screen text:** Add Member Information Member Name * Member Email Mobile Number * Customer reluctant to give Mobile Number. Alternate Mobile Number By Adding this you understand that, the Members with Alternate number can not use your Gym Mobile Application. Strongly Recommen…

### My Members

- **URL:** `/merchant/fitness-centers/customers/`
- **Screenshot:** `screens/006-merchant-fitness-centers-customers.png`
- **Headings:** Filters · Members · Gender · Member Status · Members by Age · Members by Level · Bounced · My Members Listing · ARE YOU SURE YOU WANT TO DELETE SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO ACTIVATE SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO REFRESH LOGIN SELECTED MEMBER ? · SEND WHATSAPP MESSAGE · Send Notification · Notification · Notification Body
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `new members` (checkbox); `new inquires` (checkbox); `active members` (checkbox); `inactive members` (checkbox); `nvr checkedIn members` (checkbox); `members retained` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `bounced members` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `refresh login` (button); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `source promo` (select) {All / Lead by APP / Unknown / GOOGLE ADS / FACEBOOK}; `emp status` (select) {All / Male / Female / Other}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `sub status` (select) {All Members / Live Members / Members with Pending Subscription / Inactive Members / Members Without Subscription}; `services` (select) {All Service / Weight Training / Personal Training / Nutrition}; `membership name` (select) {All Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `app status` (select) {Select App Status / App Installed / App Not Installed}; `send notification` (button); `send whatsapp` (button); `send email` (button); `text sms body` (textarea); `send whatsapp` (submit); `noti name` (text); `noti body` (textarea); `send notification` (submit); `email subject` (text); `email body` (textarea); `send email` (submit); `check all box` (checkbox); `center id` (checkbox); `follow up type 358261674` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 358261674` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar}; `followup response 358261674` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 358261674` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 358261674` (date); `expected amt 358261674` (number); `followup date 358261674` (text); `contact type 358261674` (select) {Phone / In Person / Email / Whatsapp / SMS}; `followup notes 358261674` (textarea)
- Table (15 rows): Member Name & Number, Member Code, Gender, Added By, Checkin Status, App Access, Action
- **Actions:** Close · Apply · Search · Import Members · Incorrect Entries · Deactivated Members · Add Member · Export to CSV · View Analysis · No · Total Active : 247 · Total Pending : 2 · Total Inactive : 801 · Total Members With No Subscription : 5 · Send WhatsApp · Cancel · Send Notification · Send Email
- **Screen text:** x Filters Members Select Any of the following below and click on Apply Filter Gender Total Males Total Females Member Status New Members New Inquires Active Members Inactive Members Never Checked-In Members Retained Members by Age Age 18-24 Age 25-34 Age 35-44…

### Client DataBase

- **URL:** `/merchant/fitness-center/client-database/`
- **Screenshot:** `screens/007-merchant-fitness-center-client-database.png`
- **Headings:** Filters · Enquiries · Gender · Lead Status · Members by Age · Lead Type · Clients List · ARE YOU SURE YOU WANT TO REFRESH LOGIN SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO DELETE THIS ENQUIRY ? · SEND WHATSAPP MESSAGE · Send Notification · Notification · Notification Body · Schedule Follow Up · Aditya Kalra · Saumya Srivastava
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `lead status` (checkbox); `lead status` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `export to csv` (submit); `refresh login` (button); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `source promo` (select) {All / Lead by APP / Unknown / GOOGLE ADS / FACEBOOK}; `emp status` (select) {All / Unknown / STUDENT / WORKING / NOT WORKING}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `staff assign select` (select) {All Staff / Not Assigned / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar}; `cust batch select` (select) {All Batch}; `gender filter` (select) {All / Male / Female / Other}; `client type` (select) {All Clients / Enquiry / Member}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `app status` (select) {Select App Status / App Installed / App Not Installed}; `send notification` (button); `send whatsapp` (button); `text sms body` (textarea); `send whatsapp` (submit); `noti name` (text); `noti body` (textarea); `send notification` (submit); `check all box` (checkbox); `center id` (checkbox); `follow up type 358261674` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 358261674` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `followup response 358261674` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 358261674` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 358261674` (date); `expected amt 358261674` (number); `followup date 358261674` (text); `contact type 358261674` (select) {Phone / In Person / Email / Whatsapp / SMS}; `followup notes 358261674` (textarea); `add followup 358261674` (button); `center id` (checkbox); `follow up type 356333942` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 356333942` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `followup response 356333942` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 356333942` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 356333942` (date); `expected amt 356333942` (number); `followup date 356333942` (text)
- Table (30 rows): Client Code, Date of Entry, Name & Number, Type, Handled By, Source OF Promotion, Action
- **Actions:** Close · Apply · Search · Transfer Client · Export to CSV · Import Members · Incorrect Entries · Add Member · No · Send WhatsApp · Cancel · Send Notification · Copy code · Actions
- **Screen text:** x Filters Enquiries Select any of the following and click on Apply Filter. Gender Total Males Total Females Lead Status Open Enquiry Not Interested Members by Age Age 18-24 Age 25-34 Age 35-44 Age 45-54 Age 55-64 Lead Type Hot / Expected Warm / May be Cold / N…

### Client Referrals

- **URL:** `/merchant/fitness-center/referals-client-database/`
- **Screenshot:** `screens/008-merchant-fitness-center-referals-client-database.png`
- **Headings:** Client Referrals List
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `start picker date` (hidden); `end picker date` (hidden); `search list` (text); `search btn` (submit); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Client Code, Date of Referral, Referral from, Referral from type, Referred to, Referral_no, Referral Address, Referral Has downloaded
- **Actions:** Search
- **Screen text:** Client Referrals List 619 FITNESS STUDIO (Kalyanpur) Created Date December 30, 2014 - January 28, 2015 Client Code Date of Referral Referral from Referral from type Referred to Referral_no Referral Address Referral Has downloaded Page 1

### Members Birthday Listing

- **URL:** `/merchant/fitness-center/customer-birthday/`
- **Screenshot:** `screens/009-merchant-fitness-center-customer-birthday.png`
- **Headings:** Filters · Members · Gender · Member Status · Members by Age · Members by Level · Bounced · Members Birthday Listing · ARE YOU SURE YOU WANT TO DELETE SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED MEMBER ? · ARE YOU SURE YOU WANT TO ACTIVATE SELECTED MEMBER ? · Send SMS · SMS Body · Send Notification · Notification · Notification Body
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `new members` (checkbox); `new inquires` (checkbox); `active members` (checkbox); `inactive members` (checkbox); `nvr checkedIn members` (checkbox); `members retained` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `bounced members` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `export to csv` (submit); `start picker date` (hidden); `end picker date` (hidden); `source promo` (select) {All / Unknown / GOOGLE ADS / FACEBOOK / INSTAGRAM}; `emp status` (select) {All / Male / Female / Other}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `sub status` (select) {All Members / Live Members / Inactive Members}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `send notification` (button); `send sms` (button); `text sms body` (textarea); `send sms` (submit); `noti name` (text); `noti body` (textarea); `send notification` (submit); `check all box` (checkbox); `center id` (checkbox); `follow up type 84223667` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 84223667` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar}; `followup response 84223667` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 84223667` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 84223667` (date); `expected amt 84223667` (number); `followup date 84223667` (text); `contact type 84223667` (select) {Phone / In Person / Email / Whatsapp / SMS}; `followup notes 84223667` (textarea); `add followup 84223667` (button); `center id` (checkbox); `follow up type 32230811` (select) {Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze}; `employee select 32230811` (select) {Select Employee / 619 Fitness Studio / Abhishek Katiyar}; `followup response 32230811` (select) {Open Follow up / Successful Follow up / Not Interested - Rates to high / Not Interested - Joined Another Gym / Not Interested - Wrong number}; `lead type 32230811` (select) {Hot / Warm / Maybe / Cold / Not so interested / Expected / Successful Follow up}; `expected date 32230811` (date)
- Table (25 rows): Member Name & Number, Member Code, Gender, Added By, Birthday Date, App Access, Action
- **Actions:** Close · Apply · Search · Export to CSV · No · Send SMS · Cancel · Send Notification · Copy code · Actions
- **Screen text:** x Filters Members Select Any of the following below and click on Apply Filter Gender Total Males Total Females Member Status New Members New Inquires Active Members Inactive Members Never Checked-In Members Retained Members by Age Age 18-24 Age 25-34 Age 35-44…

### Other Branch Members

- **URL:** `/merchant/fitness-centers/other-branch-member/`
- **Screenshot:** `screens/010-merchant-fitness-centers-other-branch-member.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Other Branch Member
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `search list` (text); `search btn` (submit)
- Table (1 rows): Customer Name, Phone Number, Customer ID, Home Fitness Center, Total Sessions, Pending Session Count, Consumed Session Count
- **Actions:** Close · Apply · Search
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…


## Analysis

### Traffic Analysis

- **URL:** `/gym-traffic/`
- **Screenshot:** `screens/011-gym-traffic.png`
- **Headings:** Filters · Filter · Traffic by Gender · Checkins by Age · Checkins by Level · Traffic Insights · Total Check-ins · Traffic Stats ( October 06, 2026 - November 05, 2026 ) · Traffic at different parts of the day ( October 06, 2026 - November 05, 2026 ) · Traffic by Gender ( October 06, 2026 - November 05, 2026 ) · Traffic by Age Group ( October 06, 2026 - November 05, 2026 ) · Traffic by Level ( October 06, 2026 - November 05, 2026 ) · Weekly Data ( Nov. 2, 2026 - Nov. 8, 2026 )
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `gender filter` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (hidden); `pub button` (button)
- **Form** `POST .` — `start picker date` (hidden); `end picker date` (hidden); `week select` (select) {Current Week / Last Week}
- **Form** `POST .` — `week select` (select) {Current Week / Last Week}
- Table (1 rows): Present Check-ins, Present Check-ins Men, Present Check-ins Women, Present Check-ins Other, Current Traffic Rate, Total Traffic, Total Unique Check-ins, Average Check-ins
- Unlabeled layout table (11 rows)
- Table (1 rows): Morning, Afternoon, Evening, Late Night
- Table (1 rows): Male, Female, Other
- Table (5 rows): Age Group, Total, Male, Female, Other
- Table (3 rows): Level, Total, Male, Female, Other
- **Actions:** Close · Apply
- **Screen text:** x Filters Filter Select Any of the following below and click on Apply Filter Traffic by Gender Total Males Total Females Total Others Checkins by Age Age 18-24 Age 25-34 Age 35-44 Age 45-54 Age 55-64 Checkins by Level Beginner Intermediate Advanced Close Traff…

### Members Analysis

- **URL:** `/gym-members-report/`
- **Screenshot:** `screens/012-gym-members-report.png`
- **Headings:** Member Insights · New Active Members (Monthly) · All Active Members (Month-wise) · Members Status · Members by Gender · Members by Age Group · Members by Level
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Members, Live Members, Bounced Members, New Members (Added in Last 30 Days), Total, Male, Female, Total, Male, Female, 0-7 Days, 0-15 Days, 0-30 Days, More than 30 Days
- Table (1 rows): Active Members(Regular Checkins), Inactive Members, Never Checked In, Total, Male, Female, Total, Male, Female, Total, Male, Female
- Table (1 rows): Male, Female
- Table (5 rows): Age group, Total, Male, Female
- Table (3 rows): Level, Total, Male, Female
- **Screen text:** Member Insights 619 FITNESS STUDIO (Kalyanpur) New Active Members (Monthly) 2021 2022 2023 2024 2025 2026 2027 January - 2026 February - 2026 March - 2026 April - 2026 May - 2026 June - 2026 July - 2026 August - 2026 September - 2026 October - 2026 November - …

### Enquiry FollowUp Stage Analysis

- **URL:** `/gym-enquiry-report/`
- **Screenshot:** `screens/013-gym-enquiry-report.png`
- **Headings:** Enquiry Insights · Enquiry Status · Enquiry by Gender · Enquiry by Age Group · Enquiry by Level
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Enquiry, Under Followup Stage, Under Trial Stage, Under Expected Stage, New Enquiries ( 30 Days ), Total, Male, Female
- Table (1 rows): Under Followup Stage, Under Trial Stage, Under Expected Stage, Total, Male, Female, Total, Male, Female, Total, Male, Female
- Table (1 rows): Male, Female
- Table (5 rows): Age group, Total, Male, Female
- Table (3 rows): Level, Total, Male, Female
- **Screen text:** Enquiry Insights 619 FITNESS STUDIO (Kalyanpur) Enquiry Under Followup Stage Under Trial Stage Under Expected Stage New Enquiries ( 30 Days ) Total Male Female 384 320 64 372 1 1 1 Enquiry Status Enquiry status Under Followup Stage Under Trial Stage Under Expe…

### Collection Analysis

- **URL:** `/gym-collection-analysis/`
- **Screenshot:** `screens/014-gym-collection-analysis.png`
- **Headings:** CollectionsInsights · This v/s That Comparision · This · That · Collection Analysis (August 05, 2026 - November 05, 2026) · Collections · Mode of Payments ( August 05, 2026 - November 05, 2026 ) · Mode Of Promotion ( August 05, 2026 - November 05, 2026 )
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `end picker date` (text); `start picker date` (text); `staff this` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `end picker date that` (text); `start picker date that` (text); `staff that` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `submit analysis` (submit)
- Table (3 rows): Services, New Membership, Renewal, Total
- Table (3 rows): Services, New Membership, Renewal, Total
- Table (1 rows): CASH, ONLINE, CHEQUE, Credit Card, NEFT, Debit Card, Paytm, Google PAY, PhonePay, Fitternity, Pay Later, Payed App, Free, PayPal, Razorpay, Forte, Cyber Source, CC Avenue, Stripe Recurring, Pay U
- Table (1 rows): CASH, ONLINE, CHEQUE, Credit Card, NEFT, Debit Card, Paytm, Google PAY, PhonePay, Fitternity, Pay Later, Payed App, Free, PayPal, Razorpay, Forte, Cyber Source, CC Avenue, Stripe Recurring, Pay U
- Table (1 rows): Google Ads, Facebook, Instagram, Word Of Mouth, Unknown, Banner, Walk In, Passing By, Member Refernce, Poster, SMS, Website, Flyer, Hoarding, Phone, Other, Just Dial, WhatsApp Marketing, Hotel Guest, DB1
- Table (1 rows): Google Ads, Facebook, Instagram, Word Of Mouth, Unknown, Banner, Walk In, Passing By, Member Refernce, Poster, SMS, Website, Flyer, Hoarding, Phone, Other, Just Dial, WhatsApp Marketing, Hotel Guest, DB1
- **Actions:** Submit
- **Screen text:** CollectionsInsights 619 FITNESS STUDIO (Kalyanpur) This v/s That Comparision This To From Select Client Rep All Staff 619 Fitness Studio Abhishek Katiyar Rajat Katiyar Sonam Katiyar Narayan Chandel That To From Select Client Rep All Staff 619 Fitness Studio Ab…

### Subscriptions Analysis

- **URL:** `/gym-subscription-analysis/`
- **Screenshot:** `screens/015-gym-subscription-analysis.png`
- **Headings:** SubscriptionsInsights · Subscriptions Analysis Year (2026) · The below amounts are based on the billing amount and billing date. · Total -98.2, PT -3.8, GYM -83.82 · Membership Plan Subscriptions Insights (According to Invoice date)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `stats year` (number); `end picker date` (text); `start picker date` (text); `client rep select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `gender select` (select) {All / Male / Female}
- Table (14 rows): Membership Name, Subscriptions, Active, Pending, Inactive, Billing, Amount Received, Balance
- **Actions:** Go!
- **Screen text:** SubscriptionsInsights 619 FITNESS STUDIO (Kalyanpur) Subscriptions Analysis Year (2026) Go! The below amounts are based on the billing amount and billing date. January 2026 83 ( 603947.00 /-) Gym: 72( 322947.00) PT: 11( 281000.00 ) February 2026 85 ( 392600.00…

### Follow up Analysis

- **URL:** `/followup-analysis/`
- **Screenshot:** `screens/016-followup-analysis.png`
- **Headings:** Follow Up Analysis Welcome, 619 Fitness · Followup Status Group ( November 05, 2026 - November 05, 2026 ) · Total Follow ups · Followup Type Group ( November 05, 2026 - November 05, 2026 ) · Followup Status Group (All Members) · Total Follow ups!
- **Form** `POST .` — `response followup id` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (hidden); `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `end picker date` (text); `start picker date` (text)
- Table (1 rows): Open Follow Ups, Successful Follow ups, Not Interested, Follow Ups Done, Total Follow ups
- Table (1 rows): Enquiry, Balance Due, Membership Renewal, Birthday, Anniversary, Feedback, Freeze, Measurement, PT Renewal, Irregular, Trial, OTHER, Commitment, Total Follow ups
- Table (1 rows): Staff Name, Open Follow Ups, Successful Follow ups, Not Interested, Follow Ups Done, Total Follow ups
- **Screen text:** Follow Up Analysis Welcome, 619 Fitness 619 FITNESS STUDIO (Kalyanpur) Total Average calls in a day : Assign To/Client Rep. All Staff 619 Fitness Studio Abhishek Katiyar Rajat Katiyar Sonam Katiyar Narayan Chandel To From Average calls in a day : Highest call …

### Conversion Analysis

- **URL:** `/conversion-analysis/`
- **Screenshot:** `screens/017-conversion-analysis.png`
- **Headings:** Over All Conversion Analysis · Over All Enquiry to Member Conversion Ratio · Conversion monthwise graphYear (2026) · This v/s That Comparision · This · That · Conversion Analysis · Conversion source Analysis · Conversion Source Analysis · Conversion Followup Analysis
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `stats year` (number)
- **Form** `POST .` — `end picker date` (text); `start picker date` (text); `staff this` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `end picker date that` (text); `start picker date that` (text); `staff that` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `submit analysis` (submit)
- Table (13 rows): Month, Total Enquiries, Conversions Done (in same month), Overall Conversions Done, Total Conversions Done(Gym), Conversions % (GYM), Total Conversions Done(PT)
- Table (2 rows): Total Conversions, Male Conversions, Female Conversions
- Table (2 rows): Total Conversions, Male Conversions, Female Conversions
- Table (2 rows): Google Ads, Facebook, Instagram, Word of Mouth, Unkown, Banner, Walk In, Passing By, Member Referral, Poster, SMS, Website, Flyers, Hoarding, Phone, Just Dial, WhatsApp Marketing, Other
- Table (2 rows): Google Ads, Facebook, Instagram, Word of Mouth, Unkown, Banner, Walk In, Passing By, Member Referral, Poster, SMS, Website, Flyers, Hoarding, Phone, Just Dial, WhatsApp Marketing, Other
- Table (2 rows): 0-1, 2-5, 6-10, Above 10
- **Actions:** Go! · Submit
- **Screen text:** Over All Conversion Analysis 619 FITNESS STUDIO (Kalyanpur) Over All Enquiry to Member Conversion Ratio 3 Conversion monthwise graphYear (2026) Go! Conversion Analysis Month Total Enquiries Conversions Done (in same month) Overall Conversions Done Total Conver…

### Enquiry Analysis

- **URL:** `/enquiry-analysis/`
- **Screenshot:** `screens/018-enquiry-analysis.png`
- **Headings:** Enquiry Analysis · Average Enquiries Per Month · Enquiry monthwise graphYear (2026) · This v/s That Comparision · This · That · Enquiry Gender Analysis · Enquiry source Analysis · Enquiry Source Analysis · Enquiry Conversions From Enquiries · Enquiry Followup Analysis · Enquiry Location Analysis
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `stats year` (number)
- **Form** `POST .` — `end picker date` (text); `start picker date` (text); `staff this` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `end picker date that` (text); `start picker date that` (text); `staff that` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `submit analysis` (submit)
- Table (3 rows): Enquiry
- Table (1 rows): Total Enquiries, Open Enquiries, Not interested Enquiries, Male, Female, Other, Male, Female, Other, Male, Female, Other
- Table (2 rows): Total Enquiries, Male Enquiries, Female Enquiries
- Table (2 rows): Total Enquiries, Male Enquiries, Female Enquiries
- Table (2 rows): Google Ads, Facebook, Instagram, Word of Mouth, Unkown, Banner, Walk In, Passing By, Member Referral, Poster, SMS, Website, Flyers, Hoarding, Phone, Just Dial, WhatsApp Marketing, Other
- Table (2 rows): Google Ads, Facebook, Instagram, Word of Mouth, Unkown, Banner, Walk In, Passing By, Member Referral, Poster, SMS, Website, Flyers, Hoarding, Phone, Just Dial, WhatsApp Marketing, Other
- **Actions:** Go! · Submit
- **Screen text:** Enquiry Analysis 619 FITNESS STUDIO (Kalyanpur) Average Enquiries Per Month 5 Enquiry Total Open Not Interested Bounced New Enquiries (Added in Last 30 Days) 15 - 30 days 30 - 60 days 60 - 90 days More than 90 days 384 384 0 0 0 0 371 1 Total Enquiries Open En…

### Enquiry Conversion Report

- **URL:** `/staff-conversion-analysis/`
- **Screenshot:** `screens/019-staff-conversion-analysis.png`
- **Headings:** Conversion Analysis · Enquiry Conversion Report
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `submit analysis` (submit); `end picker date` (text); `start picker date` (text)
- Table (2 rows): Emp Name, Total Enquiry, Total Conv, Total Subscriptions Sale Units, Total Subscriptions Sale Units PT, Total Subscriptions Sale Units GYM, Total Sale Amt, Received Amt, Bal Amt, Total
- **Actions:** Submit
- **Screen text:** Conversion Analysis 619 FITNESS STUDIO (Kalyanpur) Enquiry Conversion Report To From Emp Name Total Enquiry Total Conv Total Subscriptions Sale Units Total Subscriptions Sale Units PT Total Subscriptions Sale Units GYM Total Sale Amt Received Amt Bal Amt Not A…

### Expense Analysis

- **URL:** `/gym-expense-analysis/`
- **Screenshot:** `screens/020-gym-expense-analysis.png`
- **Headings:** ExpenseInsights · Expense Analysis Year (2026) · Average Expense Data Expense Insights · Month-wise Expense Breakdown Expense Insights · This v/s That Comparison · This (January 01, 2026 - December 31, 2026) · That (January 01, 2026 - December 31, 2026) · Expense Amount Analysis January 01, 2026 - December 31, 2026 · Total Expense Analysis · Salary Expense Analysis January 01, 2026 - December 31, 2026 · Salary Expense · Staff Expense Analysis January 01, 2026 - December 31, 2026 · Staff Expense · Trainer Expense Analysis January 01, 2026 - December 31, 2026 · Trainer Expense · Vendor Wise Analysis January 01, 2026 - December 31, 2026
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `stats year` (number)
- **Form** `POST .` — `stats year` (number); `start picker date` (text); `end picker date` (text); `start picker date that` (text); `end picker date that` (text); `submit analysis` (submit)
- Table (1 rows): January, February, March, April, May, June, July, August, September, October, November, December
- Table (1 rows): Yearly per month Avg Count:0, Q1 Monthly Avg Count:0, Q2 Monthly Avg Count:0, Q3 Monthly Avg Count:0, Q4 Monthly Avg Count:0
- Table (1 rows): Salary Expenses, Vendor Expenses, Total Expenses
- Table (1 rows): Salary Expenses, Vendor Expenses, Total Expenses Amount
- Table (1 rows): Trainer, Staff, Total Salary Expenses
- Table (1 rows): Trainer, Staff, Total Salary Expenses
- **Actions:** Go! · Submit
- **Screen text:** ExpenseInsights 619 FITNESS STUDIO (Kalyanpur) Expense Analysis Year (2026) Go! January February March April May June July August September October November December 0 0 0 0 0 0 0 0 0 0 0 0 Average Expense Data Expense Insights Yearly per month Avg Count:0 Q1 …

### Profit & Loss Analysis

- **URL:** `/profit-loss-analysis/`
- **Screenshot:** `screens/021-profit-loss-analysis.png`
- **Headings:** Profit & Loss Insights · Profit & Loss Analysis Year (2026) · Profit & Loss Breakdown Profit & Loss Insights · Total Collection Breakdown Collection Insights · Total Expense Breakdown Expense Insights
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `stats year` (number)
- Table (3 rows): Collection, January, February, March, April, May, June, July, August, September, October, November, December
- Table (3 rows): Expenses, January, February, March, April, May, June, July, August, September, October, November, December
- **Actions:** Go!
- **Screen text:** Profit & Loss Insights 619 FITNESS STUDIO (Kalyanpur) Profit & Loss Analysis Year (2026) Go! Profit & Loss Breakdown Profit & Loss Insights Total Collection : 4157901 Total Expense : 0 Profit/Loss : +4157901 544947 January 2026 Total Collection: 544947 Total E…

### Billing Analysis

- **URL:** `/merchant/fitness-center/customers/payments-graph/`
- **Screenshot:** `screens/022-merchant-fitness-center-customers-payments-graph.png`
- **Headings:** Billing Analysis · Send SMS · SMS Body · Collection Report (November 01, 2026 - November 30, 2026) · Collections · Source Of Promotion ( November 01, 2026 - November 30, 2026 ) · Mode of Payments (November 01, 2026 - November 30, 2026) · Membership Plan Subscriptions Insights (According to Invoice date) · Bills According to Bill Rep (November 01, 2026 - November 30, 2026) · Bills According to Bill Rep · Target Analysis · Bills According to Client Rep (November 01, 2026 - November 30, 2026) · Bills According to Client Rep · Bills Created By (November 01, 2026 - November 30, 2026) · Bills Created By
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `text sms body` (textarea); `send sms` (submit); `action button` (hidden); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay method` (select) {Select Payment Mode / CASH / ONLINE / Credit Card / Debit Card}; `pay status` (select) {Status / Paid / Cancel}; `client rep` (select) {Client Rep / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired}; `batch filter` (select) {Batch List}; `start picker date` (text); `end picker date` (text); `ref code` (hidden)
- Table (3 rows): Services, New Membership, Renewal, Total
- Table (1 rows): Google Ads, Facebook, Instagram, Word Of Mouth, Unknown, Banner, Walk In, Passing By, Member Refernce, Poster, SMS, Website, Flyer, Hoarding, Phone, Other, Just Dial, WhatsApp Marketing, Hotel Guest, DB1
- Table (1 rows): CASH, ONLINE, CHEQUE, Credit Card, NEFT, Debit Card, Paytm, Google PAY, PhonePay, Fitternity, PayPal, Payed App, Razorpay, Pay Later, Forte, Cyber Source, CC Avenue, Stripe Recurring, Pay U, Free
- Table (10 rows): Membership Name, Subscriptions, Active, Pending, Inactive, New, Renewal, Total Paid, Total Bill Amount
- Table (1 rows): Staff Name, PT Renewal, PT New, Gym Renewal, Gym New, Total Collection
- Table (1 rows): Staff/Trainer, Target Type, Total Achieved, Target Achieved, Target 1, Target 2, Target 3, Target 4, Target 5
- **Actions:** Send SMS · Cancel · Balance Amount : 14500.00 · View
- **Screen text:** Billing Analysis 619 FITNESS STUDIO (Kalyanpur) x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel Select Membership PT Elite - 1 Year FLASH 25 - MONTHLY Cross Fit Bronze - 1 Month Demo - 1 Day PT Silver - 1 Month 12 MONTHS 12…

### Sales Leaderboard

- **URL:** `/sales-leaderboard/`
- **Screenshot:** `screens/023-sales-leaderboard.png`
- **Headings:** Sales Leaderboard · Send SMS · SMS Body · Bills According to Bill Rep (November 01, 2026 - November 30, 2026) · Bills According to Bill Rep · Bills According to Client Rep (November 01, 2026 - November 30, 2026) · Bills According to Client Rep
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `text sms body` (textarea); `send sms` (submit); `action button` (hidden); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay method` (select) {Select Payment Mode / CASH / ONLINE / Credit Card / Debit Card}; `pay status` (select) {Status / Paid / Cancel}; `client rep` (select) {Client Rep / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired}; `batch filter` (select) {Batch List}; `start picker date` (text); `end picker date` (text); `ref code` (hidden)
- Table (1 rows): Staff Name, PT Renewal, PT New, Gym Renewal, Gym New, Highest Target Assigned, Total Collection (Target Achieved), Target Achieved (%)
- Table (1 rows): Staff Name, PT Renewal, PT New, Gym Renewal, Gym New, Total Amount
- **Actions:** Send SMS · Cancel · Balance Amount : 14500.00
- **Screen text:** Sales Leaderboard 619 FITNESS STUDIO (Kalyanpur) x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel Select Membership PT Elite - 1 Year FLASH 25 - MONTHLY Cross Fit Bronze - 1 Month Demo - 1 Day PT Silver - 1 Month 12 MONTHS 1…

### Daily Collection Analysis

- **URL:** `/daily-collection-analysis/`
- **Screenshot:** `screens/024-daily-collection-analysis.png`
- **Headings:** Daily Collection Report (November 01, 2026 - November 30, 2026) · Total Summary November 2026 · Daily Collection Report November 2026
- **Form** `POST .` — `stats year` (number); `month picker` (select) {January / February / March / April / May}
- Table (1 rows): Total New Enquiries Added, Total Open Enquiries, Total Client Converted, Total New Amount Received, Total Renewal Amount Received, (Gym-New), (PT-New), (Gym), (PT), (Gym), (PT)
- Table (30 rows): Date, Total NewEnquiries Added, Total Billing Amount, Total Amount Received, Spot Client Conversion, Total Client Converted, Total New Amount Received, Total Renewal Amount Received, View, (Gym-New), (PT-New), (Gym), (PT), (Gym), (PT)
- **Actions:** Search · Click Here to Generate a report in PDF · Export to CSV
- **Screen text:** Daily Collection Report (November 01, 2026 - November 30, 2026) Search January February March April May June July August September October November December Total Amount Received : 55000 Total Billing Amount : 53500 Balance Amount : 14500 Select Client Rep 619…

### PT Analysis

- **URL:** `/pt-analysis/`
- **Screenshot:** `screens/025-pt-analysis.png`
- **Headings:** PT AnalysisInsights · PT Subscriptions · Active PT SubscriptionsGender Basis · Trainer PT Analysis · Deactivated Trainer PT Analysis
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `trainer list` (select) {Select Trainer / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Riya Singh (TT-17509) / Rajat Katiyar (TT-24835)}
- Table (3 rows): PT Subscriptions
- Table (1 rows): Total, Active, Inactive, Male, Female, Other, Male, Female, Other, Male, Female, Other
- Table (3 rows): Trainer Name, Total, Total Active, Total Inactive, 36, 2, 14, 12, 0, 9, 1, 0, 1
- Table (1 rows): Trainer Name, Total, Total Active, Total Inactive, 8, 0, 1
- **Screen text:** PT AnalysisInsights 619 FITNESS STUDIO (Kalyanpur) Select Trainer 619 Fitness Studio (TT-17043) Abhishek Katiyar (TT-24361) Riya Singh (TT-17509) Rajat Katiyar (TT-24835) Sonam Katiyar (TT-25902) Narayan Chandel (TT-25874) Shivani Verma (TT-28600) PT Subscript…

### Leaderboard

- **URL:** `/tr-sales-leaderboard/`
- **Screenshot:** `screens/026-tr-sales-leaderboard.png`
- **Headings:** Leaderboard(November 01, 2026 - November 30, 2026) · Target Analysis · Leaderboard
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Trainer Name, Sales Target, Target Type, Target Achieved, Achieved (%), Sales Achieved, View
- Table (1 rows): Trainer Name, Sales Achieved, PT Renewal, PT New, Gym Renewal, Gym New, View
- **Actions:** Search
- **Screen text:** Leaderboard(November 01, 2026 - November 30, 2026) 619 FITNESS STUDIO (Kalyanpur) Staff Sales Leaderboard Trainer Sales Leaderboard Search January February March April May June July August September October November December Target Analysis Trainer Name Sales …

### Revenue Forecast

- **URL:** `/revenue-forecast/`
- **Screenshot:** `screens/027-revenue-forecast.png`
- **Headings:** Revenue Forecast · Renewal breakdown category wise
- Table (17 rows): Month, Total Expected Amount, Total Renewal Amount, Total Balance Amount
- Table (16 rows): Month, Weight Training, Personal Training / Nutrition, Total
- **Screen text:** Revenue Forecast *This will show next 12 months & current month revenue forecast Balance Amount : 111000 Select Category Weight Training Personal Training / Nutrition Select Client Rep 619 Fitness Studio Abhishek Katiyar Month Total Expected Amount Total Renew…

### Weight Loss Analysis

- **URL:** `/merchant/fitness-center/measurement_list/`
- **Screenshot:** `screens/028-merchant-fitness-center-measurement_list.png`
- **Headings:** Filters · Enquiries · Gender · Lead Status · Members by Age · Lead Type · Client Weight Loss List · ARE YOU SURE YOU WANT TO DELETE THIS ENQUIRY ? · Please select a date range to see the results · Tech Support · Help & Resources · Support Hours · Status · Remote Assistance
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `lead status` (checkbox); `lead status` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `lead type` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `export to csv` (submit); `start picker date` (hidden); `end picker date` (hidden); `source promo` (select) {All / Unknown / GOOGLE ADS / FACEBOOK / INSTAGRAM}; `emp status` (select) {All / Unknown / STUDENT / WORKING / NOT WORKING}; `convert select` (select) {All Convertibility / Hot / Warm / Cold / Expected}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar}; `cust batch select` (select) {All Batch}; `gender filter` (select) {All / Male / Female / Other}; `client type` (select) {All Clients / Enquiry / Member}; `trainer assign select` (select) {All Coaches / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `challenge id` (select) {Select challenges}
- **Actions:** Close · Apply · Search · Export to CSV · No
- **Screen text:** x Filters Enquiries Select any of the following and click on Apply Filter. Gender Total Males Total Females Lead Status Open Enquiry Not Interested Members by Age Age 18-24 Age 25-34 Age 35-44 Age 45-54 Age 55-64 Lead Type Hot / Expected Warm / May be Cold / N…

### Lead Source Analysis

- **URL:** `/lead-source-analysis/`
- **Screenshot:** `screens/029-lead-source-analysis.png`
- **Headings:** Lead Source AnalysisListing
- **Form** `POST .` — `action button` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `dropdown` (select) {Last 30 Days (06 October 2026 - 05 November 2026) / Custom (06 October 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `export to csv` (submit)
- Table (2 rows): Lead Source, Total Enquiries, Open Enquiries, Not Intrested Enquiries, Spot Conversion, Followup Conversion, Total Conversion, Percentage Conversion, Conversion Base Price, Conversion Sale Price
- **Actions:** Export to CSV
- **Screen text:** Lead Source AnalysisListing 619 FITNESS STUDIO (Kalyanpur) Last 30 Days (06 October 2026 - 05 November 2026) Custom (06 October 2026 - 05 November 2026) To From Lead Source Total Enquiries Open Enquiries Not Intrested Enquiries Spot Conversion Followup Convers…

### Branch Analysis

- **URL:** `/merchant/fitness-center/multi-branch-analysis/`
- **Screenshot:** `screens/030-merchant-fitness-center-multi-branch-analysis.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Branch Analysis Listing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `dropdown` (select) {All Data 📅 / Today (05 November 2026 - 05 November 2026) / This Month (01 November 2026 - 05 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 3 Days (02 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `search list` (text); `search btn` (submit); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (2 rows): Branch Name, Area, Total Open Enquiries, Today's New Enquiries, Yesterday's New Enquiries, Today's Collection (Paid Amt.), Yesterday's Collection (Paid Amt.), Total Collection (Paid Amt.), Total Balance Amount, Total Billing Amount
- **Actions:** Close · Apply · Search · Export to Excel · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…


## Memberships

### Create Membership Plan

- **URL:** `/fitness-center/membership-plan/basic-information/`
- **Screenshot:** `screens/031-fitness-center-membership-plan-basic-information.png`
- **Headings:** Membership Plans · Basic Information · Membership category · Client App Configuration · Assign Trainer · Terms & Condition · Pricing & Duration · Membership Plan Duration · Membership Plan Freeze Days Duration · Class Limiter · Free Trial for New Members · Membership Plan Pricing · Membership Plan Image · Appointment Per Membership
- **Form** `POST .` — `membership plan name` (text); `description` (hidden); `fitness category` (checkbox); `fitness category` (checkbox); `show in app` (radio); `show in app` (radio); `buy restrict in app` (radio); `buy restrict in app` (radio); `is class book in app` (radio); `is class book in app` (radio); `trainer assign` (checkbox); `trainer assign` (checkbox); `trainer assign` (checkbox); `pt session count` (text); `show unlimited sessions` (checkbox); `disabled msg followup` (radio); `disabled msg followup` (radio); `terms and conditions` (hidden); `plan period units` (number); `plan period length` (select) {Months / Years / Days}; `is one time` (checkbox); `freeze days units` (number); `freeze days length` (select) {Days}; `class limit` (text); `is free trial` (checkbox); `plan price` (number); `discount price` (number); `total price` (number); `membership plan seq` (number); `is membership img` (hidden); `center logo` (file); `faqs` (hidden); `guidelines` (hidden); `dos and donts` (hidden); `shopping list` (hidden); `snacks list` (hidden); `activities` (hidden); `other text` (hidden); `appointment type` (select) {Select An Appointment Type / Daily / Alternate Day / Every Third Day / Once A Week}; `basic info save` (submit); `basic info save` (submit)
- **Actions:** Back · Save & Close · Save
- **Screen text:** Membership Plans Basic Information Fill in Basic Information for Documentation Purpose Membership Plan Name * Membership Plan Description Membership category Select the categories the membership is applicable for. Category* Weight Training (1) Personal Trainin…

### My Membership Plans

- **URL:** `/merchant/fitness-center/membership-plan/`
- **Screenshot:** `screens/032-merchant-fitness-center-membership-plan.png`
- **Headings:** Active Membership plans Listing · ARE YOU SURE YOU WANT TO DELETE THIS MEMBERSHIP PLAN ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS MEMBERSHIP PLAN ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS MEMBERSHIP PLAN ? · Membership plans (General)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `export to csv` (submit); `un pub button` (button); `plan category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (11 rows): Plan Name, Plan Code, Fitness center, Services, Status, Tenure, Price, Discount Price, Created by, Action
- **Actions:** Search · Export to CSV · Import Membership · Deactivated Plans · Create Membership · No
- **Screen text:** Active Membership plans Listing 619 FITNESS STUDIO (Kalyanpur) Import Membership Deactivated Plans Create Membership Select Category Weight Training Personal Training / Nutrition x ARE YOU SURE YOU WANT TO DELETE THIS MEMBERSHIP PLAN ? By deleting this Members…

### Subscriptions

- **URL:** `/merchant/fitness-center/customers/subscriptions/`
- **Screenshot:** `screens/033-merchant-fitness-center-customers-subscriptions.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `action button` (hidden); `pub button` (button); `start picker date` (hidden); `end picker date` (hidden); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (50 rows): Invoice No., Invoice Date, Customer Name, Plan Name, Start Date, End Date, Plan Status, Total Price, Paid Price, Balance Price, Payment Status, Action
- **Actions:** Close · Apply · Search · Export to CSV · Actions
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Create Coupon

- **URL:** `/fitness-center/customer/coupon-basic-information/`
- **Screenshot:** `screens/034-fitness-center-customer-coupon-basic-information.png`
- **Headings:** Coupon Discounts · Terms & Validations · Payment Installments
- **Form** `POST .` — `coupon name` (text); `coupon code` (text); `coupon type` (select) {Flat Value / Percentage Discount / Payment Installments / Flat value & Payment Installments / Percentage Discount & Payment Installments}; `coupon discount` (number); `fitness service` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `membership plan` (select) {Select Membership / Demo - 1 Day / Gold Membership / Platinum plan / Diamond Plan}; `cust id` (text); `member type` (select) {Select Member Type / New Members / Existing Members / Both}; `coupon start date` (text); `coupon expiry` (text); `max users` (number); `max per user` (number); `min order` (number); `max order` (number); `max discount` (number); `terms conditions` (textarea); `no of payments` (select) {1 / 2 / 3 / 4 / 5}; `intervals` (select) {1 / 2 / 3 / 4 / 5}; `duration` (select) {Month / Week / Year}; `interest rate` (number); `customer save` (submit); `customer save` (submit)
- **Actions:** Lookup Member code · Back · Save & Close · Save
- **Screen text:** Coupon Discounts Coupon Name * Coupon Code * Coupon Type * Flat Value Percentage Discount Payment Installments Flat value & Payment Installments Percentage Discount & Payment Installments Coupon Discount * Terms & Validations Mention the validations for your c…

### My Coupons

- **URL:** `/fitness-center/customer/coupons-list/`
- **Screenshot:** `screens/035-fitness-center-customer-coupons-list.png`
- **Headings:** Coupon Listing · ARE YOU SURE YOU WANT TO DELETE THIS COUPON ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS COUPON ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS COUPON ?
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Coupon Name, Coupon Code, Coupon Type, Status, Action
- **Actions:** Search · Create Coupon · No · Back · Next
- **Screen text:** Coupon Listing 619 FITNESS STUDIO (Kalyanpur) Create Coupon x ARE YOU SURE YOU WANT TO DELETE THIS COUPON ? By deleting this coupon, you understand that: 1. Customers trying to use the coupon cannot use it . *Coupon once deleted cannot be revived. No x ARE YOU…

### Add Combo Offer

- **URL:** `/merchant/fitness-center/create-combo-offer/`
- **Screenshot:** `screens/036-merchant-fitness-center-create-combo-offer.png`
- **Headings:** ARE YOU SURE YOU WANT TO DELETE THIS membership plan ? · Create Combo Offer · Combo Offer Name · Select Plan Category · Select Membership Plan · Hold down "Control", or "Command" on a Mac, to select more than one.
- **Form** `POST .` — `combo offer` (text); `plan category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `membership` (select) {Demo - 1 Day / Gold Membership / Platinum plan / Diamond Plan / Bronze - 1 Month}; `submit1` (Submit); `check all box` (checkbox)
- Table (1 rows): Plan Name, Fitness center, Services, Status, Tenure, Price, Discount Price, Selling Price, Created by
- **Actions:** No · Combo Offer List · Submit
- **Screen text:** x ARE YOU SURE YOU WANT TO DELETE THIS membership plan ? No Create Combo Offer Combo Offer List Combo Offer Name Select Plan Category Select Category Weight Training Personal Training / Nutrition Select Membership Plan Demo - 1 Day Gold Membership Platinum pla…

### Combo Offer List

- **URL:** `/merchant/fitness-center/combo-offer-list/`
- **Screenshot:** `screens/037-merchant-fitness-center-combo-offer-list.png`
- **Headings:** Combo OfferListing · ARE YOU SURE YOU WANT TO DELETE THIS combo offer ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `check all box` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Offer Name, Status, Action
- **Actions:** Search · Create Combo Offer · No · Active · Edit
- **Screen text:** Combo OfferListing Create Combo Offer x ARE YOU SURE YOU WANT TO DELETE THIS combo offer ? No Offer Name Status Action 1 yearly Active Edit Page 1


## Batches & Classes

### Add Batch

- **URL:** `/fitness-center/batch/add-batch/`
- **Screenshot:** `screens/038-fitness-center-batch-add-batch.png`
- **Headings:** New Batch Basic Information · Assign a Trainer · Service * · Working Days · Timing
- **Form** `POST .` — `batch name` (text); `batch info` (textarea); `batch capacity` (number); `batch room` (text); `is trainer pic` (hidden); `remove trainer pic` (hidden); `trainer pic` (file); `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `fitness category` (checkbox); `fitness category` (checkbox); `point value` (hidden); `start date` (text); `end date` (text); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `session slot from 1` (text); `session slot to 1` (text); `session slot 1 gender` (radio); `session slot 1 gender` (radio); `session slot 1 gender` (radio); `batch save` (submit); `batch save` (submit)
- **Actions:** Back · Save & Close · Save
- **Screen text:** New Batch Basic Information Batch Name * Batch Info Capacity Room Name Batch Banner photo Assign a Trainer Select a trainer from below for batches. Conducted by Abhishek Katiyar Rajat Katiyar Narayan Chandel Service * Please Add your batch service. Services * …

### Batch List

- **URL:** `/fitness-center/batch/batch-list/`
- **Screenshot:** `screens/039-fitness-center-batch-batch-list.png`
- **Headings:** Batch Listing · ARE YOU SURE YOU WANT TO DELETE THIS BATCH ? · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED BATCH ? · ARE YOU SURE YOU WANT TO ACTIVATE SELECTED BATCH ?
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `select category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `select day` (checkbox); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Batch Name, Time, Date, Service Categories, Capacity, Fixed Batch Members, Trainers, Days, Action
- **Actions:** Search · Select Day(s) ▾ · Add Batch · Import Batches · Deactivated Batches · View Batchwise Members · No
- **Screen text:** Batch Listing 619 FITNESS STUDIO (Kalyanpur) Select Category Weight Training Personal Training / Nutrition Select Day(s) ▾ All Sunday Monday Tuesday Wednesday Thursday Friday Saturday Add Batch Import Batches Deactivated Batches View Batchwise Members x ARE YO…

### Class Bookings

- **URL:** `/fitness-center/class/customer-list/0/`
- **Screenshot:** `screens/040-fitness-center-class-customer-list-0.png`
- **Headings:** Mark Customer Attendance · Attendance Listing · No Customer Found
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `trainer select` (select) {Select Trainer / Abhishek Katiyar / Rajat Katiyar / Narayan Chandel}; `wise select` (select) {Classwise Attendance / Batchwise Attendance}; `batch select` (select) {Select The Batch}; `select category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `class date` (text); `class submit` (submit); `class delete` (submit); `checkin button` (submit); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- **Actions:** Go! · Search · Submit · Cancel Booking · Check In · Back · Next
- **Screen text:** Mark Customer Attendance Note: Search for name, mobile number or email and click on "Check In" button. Select the Trainer, Batch, Date & Time for Check In. Select Trainer Abhishek Katiyar Rajat Katiyar Narayan Chandel Select Category Weight Training Personal T…

### Classes Calender

- **URL:** `/merchant/fitness-center/customers/day-classes/`
- **Screenshot:** `screens/041-merchant-fitness-center-customers-day-classes.png`
- **Headings:** Classes Calender · Class Details
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `trainer list` (select) {Select Trainer / 619 Fitness Studio (TT-17043) / Riya Singh (TT-17509) / Abhishek Katiyar (TT-24361) / Rajat Katiyar (TT-24835)}
- **Actions:** Remove Members · Lookup Member code · Add Customer · Close
- **Screen text:** Classes Calender 619 FITNESS STUDIO (Kalyanpur) Select Trainer 619 Fitness Studio (TT-17043) Riya Singh (TT-17509) Abhishek Katiyar (TT-24361) Rajat Katiyar (TT-24835) Narayan Chandel (TT-25874) Sonam Katiyar (TT-25902) Shivani Verma (TT-28600) × Class Details…

### Add Program

- **URL:** `/fixed-program/basic-information/`
- **Screenshot:** `screens/042-fixed-program-basic-information.png`
- **Headings:** Fitness Center Programs · Working Days · Gender · Timings · Conducted By · Services *
- **Form** `POST .` — `program name` (text); `meeting link` (text); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `working days` (checkbox); `gender` (radio); `gender` (radio); `gender` (radio); `program start time` (text); `program end time` (text); `sub type` (select) {All Clients / Only Paid Clients / Only Free Trial Clients / Only Paid & Trial Clients / Only Prospects/Enquiries}; `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `trainer select` (checkbox); `fitness category` (checkbox); `fitness category` (checkbox); `time save` (submit); `time save` (submit)
- **Actions:** Back · Save & Next · Save
- **Screen text:** Fitness Center Programs Program Name * Meeting Link * Working Days Select the days for your program. Working Days Monday Tuesday Wednesday Thursday Friday Saturday Sunday Gender Select your gender. Gender Unisex Men Women Timings Add your program timings below…

### Program List

- **URL:** `/fixed-program/list/`
- **Screenshot:** `screens/043-fixed-program-list.png`
- **Headings:** Fixed Program Listing · ARE YOU SURE YOU WANT TO DELETE THIS PROGRAM ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS PROGRAM ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS PROGRAM ? · ARE YOU SURE YOU WANT TO END MEETING ? · Program Cancellations
- **Form** `POST .` — `search in list` (text); `search btn` (submit); `prog type` (select) {Select Program / All Clients / Only Paid Clients / Only Free Trial Clients / Only Paid & Trial Clients}; `action button` (hidden); `un pub button` (button); `pub button` (button); `program id` (hidden); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Program Name, Program Days, Program Type, Link, Status, Action
- **Actions:** Search · Add Program · No
- **Screen text:** Fixed Program Listing Program Type: Select Program All Clients Only Paid Clients Only Free Trial Clients Only Paid & Trial Clients Only Prospects/Enquiries Only Prospects/Enquiries & Trial Clients Only Expired & Trial Clients Only Expired Add Program x ARE YOU…

### Program Attendance

- **URL:** `/fitness-center/program/program-attendance-list/`
- **Screenshot:** `screens/044-fitness-center-program-program-attendance-list.png`
- **Headings:** Program Attendance Listing · Total : 0 · No Customer Found
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `start picker date` (hidden); `end picker date` (hidden); `class submit` (submit); `batch select` (select) {Select Program}; `export to xl` (submit); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- **Actions:** Submit · Export To CSV · Back · Next
- **Screen text:** Program Attendance Listing 619 FITNESS STUDIO (Kalyanpur) Select Date Range December 30, 2014 - January 28, 2015 Select Program Total : 0 No Customer Found | Page 1

### Classes Capacity Info

- **URL:** `/fitness-center/class/class-list/`
- **Screenshot:** `screens/045-fitness-center-class-class-list.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Classes Capacity Info
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `trainer select` (select) {Select Trainer / Abhishek Katiyar / Rajat Katiyar / Narayan Chandel}; `picker date` (text); `action button` (hidden); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Class Name, Conducted By, Start Time, End Time, Days, Total Booked/Total Limit
- **Actions:** Close · Apply · Search · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Batchwise Attendance List

- **URL:** `/fitness-center/batch/batch-attendance-list/`
- **Screenshot:** `screens/046-fitness-center-batch-batch-attendance-list.png`
- **Headings:** Batch Attendance Listing · Total : 0 · No Customer Found
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `start picker date` (hidden); `end picker date` (hidden); `class submit` (submit); `batch select` (select) {Select The Batch / Not Assigned Members}; `select category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `type select` (select) {By Both Live & Scan QR / By Live Session / By Scan QR}; `export to xl` (submit); `export to csv` (submit); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- **Actions:** Search · Submit · Export To CSV · Export to CSV · Back · Next
- **Screen text:** Batch Attendance Listing 619 FITNESS STUDIO (Kalyanpur) Select Date Range December 30, 2014 - January 28, 2015 Select The Batch Not Assigned Members Select Category Weight Training Personal Training / Nutrition By Both Live & Scan QR By Live Session By Scan QR…

### Class Waiting List

- **URL:** `/fitness-center/class/customer-class-bookings/`
- **Screenshot:** `screens/047-fitness-center-class-customer-class-bookings.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · WaitingList · ARE YOU SURE YOU WANT TO DELETE SELECTED CLASS BOOKING ?
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `end picker date` (text); `start picker date` (text); `booking status` (select) {All Status / Pending / Approved / Rejected}; `action button` (hidden); `del button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Customer Name, Batch ID, Request Date, Class Booking Date, Class Start Time, Class End Time, Booking Status, Booking Token, Action
- **Actions:** Close · Apply · Search · No · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Class Attendance

- **URL:** `/merchant/fitness-center/customers/class-register/`
- **Screenshot:** `screens/048-merchant-fitness-center-customers-class-register.png`
- **Headings:** Class AttendanceListing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer Name, Class Name, Class Date-Time, Service Categories, Trainers, Days, By Plan Name, Booking On
- **Actions:** Search · Export to CSV · Download Excel Now
- **Screen text:** Class AttendanceListing 619 FITNESS STUDIO (Kalyanpur) Download Excel Now To From Select Batch All Batch Select Category All Category Customer Name Class Name Class Date-Time Service Categories Trainers Days By Plan Name Booking On

### Cancelled Class Register

- **URL:** `/merchant/fitness-center/customers/cancel-class-register/`
- **Screenshot:** `screens/049-merchant-fitness-center-customers-cancel-class-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Cancel Class HistoryNote: Past 30 days cancelled history will be displayed.
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `batch select` (select) {All Batches}; `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Customer Name, Class Name, Class Date-Time, Service Categories, Trainers, Days, Booking On, Cancelled On, Cancel Source
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Deleted Class Register

- **URL:** `/merchant/fitness-center/customers/delete-class-register/`
- **Screenshot:** `screens/050-merchant-fitness-center-customers-delete-class-register.png`
- **Headings:** Deleted Class HistoryNote: Past 30 days Deleted history will be displayed.
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer Name, Class Name, Class Date-Time, Service Categories, Trainers, Days, Booking On, Deleted On, Delete Source
- **Actions:** Search
- **Screen text:** Deleted Class HistoryNote: Past 30 days Deleted history will be displayed. 619 FITNESS STUDIO (Kalyanpur) To From Select Batch All Batch Select Category All Category Customer Name Class Name Class Date-Time Service Categories Trainers Days Booking On Deleted O…

### Class Feedbacks

- **URL:** `/merchant/fitness-center/customers/class-feedback-listing/`
- **Screenshot:** `screens/051-merchant-fitness-center-customers-class-feedback-listing.png`
- **Headings:** Class Feedback Listing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer, Class Name, Category, Rating, Experience & Suggestions, Submitted At
- **Screen text:** Class Feedback Listing 619 FITNESS STUDIO (Kalyanpur) To From Select Batch All Batch Select Category All Category Rating 5 ★ 4 ★ 3 ★ 2 ★ 1 ★ Group by Class 🏆 Top Trainers — highest-rated classes: Customer Class Name Category Rating Experience & Suggestions Sub…

### Session Requests & Feedbacks

- **URL:** `/merchant/fitness-center/customers/trainer-session-feedback/`
- **Screenshot:** `screens/052-merchant-fitness-center-customers-trainer-session-feedback.png`
- **Headings:** Trainer Session Feedback Listing · 🏆 Top Trainers highest-rated sessions in the selected dates
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer, Trainer, Category, Started, Ended
- **Screen text:** Trainer Session Feedback Listing 619 FITNESS STUDIO (Kalyanpur) To From Select Trainer All Trainers Select Category All Category Rating 5 ★ 4 ★ 3 ★ 2 ★ 1 ★ Group by Trainer 🏆 Top Trainers highest-rated sessions in the selected dates Customer Trainer Category S…

### Daily Booking Appointment

- **URL:** `/merchant/fitness-center/customers/day-classes-appointment/`
- **Screenshot:** `screens/053-merchant-fitness-center-customers-day-classes-appointment.png`
- **Headings:** Schedule Appointment · Edit Class
- **Form** `POST .` — `second day page` (text); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `trainer list` (select) {Select Trainer / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `datePicker` (date); `appoinment status` (select) {Open / No Action / Attended / No Show / Cancelled}; `comments` (text); `batch select` (select) {Select Service}; `appoinment date` (text); `appoinment start time` (text); `appoinment end time` (text); `cust code` (text); `handled by select` (select) {619 Fitness Studio / Abhishek Katiyar / Narayan Chandel / Rajat Katiyar / Riya Singh}; `room no` (text); `noti to client` (radio); `noti to client` (radio)
- **Form** `POST (current page)` — `update comment` (text); `update appoinment start time` (time); `update appoinment end time` (time); `update handled by` (select); `appoinment obj id` (hidden)
- **Screen text:** Hi, 619 Fitness Studio Reset Password Log Out 619 FITNESS STUDIO (Kalyanpur) Go! Menu Dashboard Enquiry Add Enquiry Enquiry List Follow Ups Members Add Member Add Quick Member My Members Client DataBase Client Referrals Members Birthday Listing Other Branch Me…


## Accounts

### Collection Report

- **URL:** `/gym-collection-report/`
- **Screenshot:** `screens/054-gym-collection-report.png`
- **Headings:** Collection Report · To generate a report, select the CSV report and date below, click Submit, and then click on the Generate Report button. · Select CSV Report · Download upto 3 months data at one go.
- **Form** `POST .` — `response followup id` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `csv select` (select) {Select CSV Report / Click Here to Generate a Excel Collection report / Click Here to Generate a Excel Sales report / Download updated receipts data}; `start picker date` (text); `end picker date` (text); `submit button` (submit)
- **Actions:** Submit · Click Here to Generate a Collection report in PDF · Click Here to Generate a Sales report in PDF
- **Screen text:** Collection Report 619 FITNESS STUDIO (Kalyanpur) To generate a report, select the CSV report and date below, click Submit, and then click on the Generate Report button. Select CSV Report Select CSV Report Click Here to Generate a Excel Collection report Click …

### Receipt Register

- **URL:** `/merchant/fitness-center/customers/payments/`
- **Screenshot:** `screens/055-merchant-fitness-center-customers-payments.png`
- **Headings:** Receipt RegisterListing · Send SMS · SMS Body
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `send sms` (button); `text sms body` (textarea); `send sms` (submit); `action button` (hidden); `dropdown` (select) {All Data 📅 / Today (05 November 2026 - 05 November 2026) / This Month (01 November 2026 - 30 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 3 Days (02 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / Demo - 1 Day / 3 days / 4 days trial / Demo - 5 Days}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay method` (select) {Select Payment Mode / CASH / ONLINE / Credit Card / Debit Card}; `pay status` (select) {Status / Paid / Cancel}; `client rep` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired}; `batch filter` (select) {Batch List}; `export to csv` (submit); `ref code` (hidden); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (16 rows): Invoice No.., Receipt No., Receipt Date, Customer Id., Customer Name, Receipt added by, Plan Name, Start Date, End Date, Mode, Total Bill Amount, Receipt Paid Amount, Total Balance Amount, Action
- **Actions:** View Billing Analysis · Search · Send SMS · Cancel · Export to CSV · Balance Amount : 14500.00
- **Screen text:** Receipt RegisterListing 619 FITNESS STUDIO (Kalyanpur) View Billing Analysis x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel All Data 📅 Today (05 November 2026 - 05 November 2026) This Month (01 November 2026 - 30 November …

### Subscriptions Register

- **URL:** `/merchant/fitness-center/customers/sales-resgister/`
- **Screenshot:** `screens/056-merchant-fitness-center-customers-sales-resgister.png`
- **Headings:** Subscription RegisterListing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `action button` (hidden); `dropdown` (select) {All Data 📅 / Today (05 November 2026 - 05 November 2026) / This Month (01 November 2026 - 05 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 3 Days (02 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay status` (select) {Payment Status / Paid / Pending}; `date filter by` (select) {Date Filter By / Invoice Date / Start Date}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Expired / Used / Pending}; `sub type` (select) {Subscription Type / Free / Paid}; `subscptn service` (select) {Subscription Service Type / Gym / P.T}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (50 rows): Invoice No., Invoice Date, Customer Name, Plan Name, Start Date, End Date, Plan Status, Net Sale Amount, GST, Total Sale Amount, Payment Status, Action !
- **Actions:** Search · Export to CSV · View Change Request · Back · Next
- **Screen text:** Subscription RegisterListing 619 FITNESS STUDIO (Kalyanpur) View Change Request All Data 📅 Today (05 November 2026 - 05 November 2026) This Month (01 November 2026 - 05 November 2026) Last Month (01 October 2026 - 31 October 2026) Last 3 Days (02 November 2026…

### Cash Register

- **URL:** `/merchant/fitness-center/customers/cash-payment-register/`
- **Screenshot:** `screens/057-merchant-fitness-center-customers-cash-payment-register.png`
- **Headings:** Cash Payment RegisterListing · Send SMS · SMS Body
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `text sms body` (textarea); `send sms` (submit); `action button` (hidden); `dropdown` (select) {All Data 📅 / Today (05 November 2026 - 05 November 2026) / This Month (01 November 2026 - 05 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 3 Days (02 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / Demo - 1 Day / 3 days / 4 days trial / Demo - 5 Days}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `batch filter` (select) {Batch List}; `pay status` (select) {Status / Paid / Cancel}; `client rep` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired}; `ref code` (hidden); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (4 rows): Invoice No.., Receipt No., Receipt Date, Customer Id., Customer Name, Receipt added by, Plan Name, Start Date, End Date, Mode, Total Bill Amount, Receipt Paid Amount, Total Balance Amount, Action
- **Actions:** Search · Send SMS · Cancel · Balance Amount : 11500.00 · Back · Next
- **Screen text:** Cash Payment RegisterListing 619 FITNESS STUDIO (Kalyanpur) x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel All Data 📅 Today (05 November 2026 - 05 November 2026) This Month (01 November 2026 - 05 November 2026) Last Month …

### Session Register

- **URL:** `/merchant/fitness-center/customers/pt-register/`
- **Screenshot:** `screens/058-merchant-fitness-center-customers-pt-register.png`
- **Headings:** Session RegisterListing · Send SMS · SMS Body
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `text sms body` (textarea); `send sms` (submit); `start picker date` (hidden); `end picker date` (hidden); `membership plan` (select) {Select Membership / PT Elite - 1 Year / PT Silver - 1 Month / PT Silver Plus - 2 Months / 3 months}; `trainer list` (select) {Select Trainer / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `created by` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `pay status` (select) {Payment Status / Paid / Pending}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired / Used}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (18 rows): Invoice Date, Customer Name, Plan Name, Trainer Name, Start Date, End Date, Sessions, Sale Amount, Payment Status, Action
- Unlabeled layout table (5 rows)
- Unlabeled layout table (3 rows)
- Unlabeled layout table (5 rows)
- Unlabeled layout table (3 rows)
- **Actions:** Search · Send SMS · Cancel · Back · Next
- **Screen text:** Session RegisterListing 619 FITNESS STUDIO (Kalyanpur) x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel December 30, 2014 - January 28, 2015 Select Membership PT Elite - 1 Year PT Silver - 1 Month PT Silver Plus - 2 Months 3…

### Recorded Session Register

- **URL:** `/merchant/fitness-center/customers/recorded_session/`
- **Screenshot:** `screens/059-merchant-fitness-center-customers-recorded_session.png`
- **Headings:** Recorded Session Listing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `export to csv` (submit); `export to csv incentives` (submit); `start picker date` (hidden); `end picker date` (hidden); `trainer list` (select) {Select Trainer / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `created by` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `client show` (select) {All Show / Show Client / Client No Show}; `gender filter` (select) {Gender / Male / Female / Other}; `cust batch select` (select) {All Batch}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (9 rows): Record Date, Customer Name, Trainer Name, Action Taken By, Activity, Client Show/No Show
- **Actions:** Search · Export to CSV · Export Incentives CSV · Back · Next
- **Screen text:** Recorded Session Listing 619 FITNESS STUDIO (Kalyanpur) December 30, 2014 - January 28, 2015 Select Trainer 619 Fitness Studio (TT-17043) Abhishek Katiyar (TT-24361) Narayan Chandel (TT-25874) Rajat Katiyar (TT-24835) Riya Singh (TT-17509) Shivani Verma (TT-28…

### Deleted Session Register

- **URL:** `/merchant/fitness-center/customers/delete-pt-register/`
- **Screenshot:** `screens/060-merchant-fitness-center-customers-delete-pt-register.png`
- **Headings:** Deleted Session Register
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer Name, Plan Name, Deduct Date-Time, Show/No Show, Trainer, Service, Class, Deleted On, Delete Source
- **Actions:** Search
- **Screen text:** Deleted Session Register 619 FITNESS STUDIO (Kalyanpur) To From Select Staff All Staff Customer Name Plan Name Deduct Date-Time Show/No Show Trainer Service Class Deleted On Delete Source

### Coupon Code Register

- **URL:** `/merchant/fitness-center/customers/coupon-code-register/`
- **Screenshot:** `screens/061-merchant-fitness-center-customers-coupon-code-register.png`
- **Headings:** Coupon Code Register
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- Table (1 rows): Customer Name, Plan Name, Start Date, End Date, Plan Status, Payment Date, Coupon Name, Coupon Code, Coupon Type, Coupon Status, Sale Amount, Coupon Discount, Total Sale Amount, Payment Status
- **Actions:** Search
- **Screen text:** Coupon Code Register 619 FITNESS STUDIO (Kalyanpur) To From Select Membership All Membership Select Coupon All Coupon Subscription Status All Status Active Expired Used Pending Customer Name Plan Name Start Date End Date Plan Status Payment Date Coupon Name Co…

### Expired Membership Register

- **URL:** `/merchant/fitness-center/customers/expiry-membership-resgister/`
- **Screenshot:** `screens/062-merchant-fitness-center-customers-expiry-membership-resgister.png`
- **Headings:** Expired Memberships RegisterListing · SEND WHATSAPP MESSAGE
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `send normal whatsapp` (submit); `send whatsapp` (button); `send remainders` (submit); `text sms body` (textarea); `send whatsapp` (submit); `dropdown` (select) {Next 7 Days (05 November 2026 - 12 November 2026) / Next 30 Days (05 November 2026 - 05 December 2026) / Last 30 Days (06 October 2026 - 05 November 2026) / Custom (05 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `pay status` (select) {Payment Status / Paid / Pending}; `sub type` (select) {Subscription Type / Gym / P.T}; `expiry type status` (select) {Expired / To be expired / Bounced}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (20 rows): Invoice No., Invoice Date, Customer Name, Plan Name, Start Date, End Date, Net Sale Amount, GST, Total Sale Amount, Payment Status, Action
- **Actions:** Search · Send Personalized WhatsApp · Send WhatsApp Reminders · View Analysis · Expired Session Register · Send WhatsApp · Cancel · Actions
- **Screen text:** Expired Memberships RegisterListing 619 FITNESS STUDIO (Kalyanpur) View Analysis Expired Session Register x SEND WHATSAPP MESSAGE MESSAGE * Cancel Next 7 Days (05 November 2026 - 12 November 2026) Next 30 Days (05 November 2026 - 05 December 2026) Last 30 Days…

### Expired Session Register

- **URL:** `/merchant/fitness-center/customers/expiry-membership-resgister-future/`
- **Screenshot:** `screens/063-merchant-fitness-center-customers-expiry-membership-resgister-future.png`
- **Headings:** Expired Session RegisterListing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Invoice No., Invoice Date, Customer Name, Plan Name, Start Date, End Date, Net Sale Amount, GST, Total Sale Amount, Payment Status, Action
- **Screen text:** Expired Session RegisterListing 619 FITNESS STUDIO (Kalyanpur) Note : Subscription expired when they complete there assigned PT session count. Invoice No. Invoice Date Customer Name Plan Name Start Date End Date Net Sale Amount GST Total Sale Amount Payment St…

### Balance Due Register

- **URL:** `/merchant/fitness-center/customers/balance-due-register/`
- **Screenshot:** `screens/064-merchant-fitness-center-customers-balance-due-register.png`
- **Headings:** Balance Due RegisterListing · SEND WHATSAPP MESSAGE
- **Form** `POST .` — `schedule followup id` (hidden); `action button` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `send normal whatsapp` (submit); `send whatsapp` (button); `send remainders` (submit); `text sms body` (textarea); `send whatsapp` (submit); `export to csv` (submit); `dropdown` (select) {All Data / Next 7 Days (05 November 2026 - 12 November 2026) / Next 30 Days (05 November 2026 - 05 December 2026) / Last 30 Days (06 October 2026 - 05 November 2026) / Custom (01 January 2010 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `sub type` (select) {Subscription Type / Gym / Personal Training}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (20 rows): Invoice No., Customer Name, Plan Name, Start Date, End Date, Balance Due Date, Total Bill Amount, Balance Amount, Total Balance Amount, Action
- **Actions:** Search · Send Personalized WhatsApp · Send WhatsApp Reminders · Send WhatsApp · Cancel · Export to CSV · Total Balance Amount : 178000.00 · Actions · Back · Next
- **Screen text:** Balance Due RegisterListing 619 FITNESS STUDIO (Kalyanpur) x SEND WHATSAPP MESSAGE MESSAGE * Cancel All Data Next 7 Days (05 November 2026 - 12 November 2026) Next 30 Days (05 November 2026 - 05 December 2026) Last 30 Days (06 October 2026 - 05 November 2026) …

### TAX Register

- **URL:** `/merchant/fitness-center/customers/gst-register/`
- **Screenshot:** `screens/065-merchant-fitness-center-customers-gst-register.png`
- **Headings:** TAX RegisterListing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `start picker date` (hidden); `end picker date` (hidden); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay method` (select) {Select Payment Mode / CASH / UPI / ONLINE / Credit Card}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (50 rows): Receipt No., Receipt Date, Invoice No., Added by, Customer Name, Plan Name, Start Date, End Date, Mode, Receipt Paid Amount, Net Sale Amount, Total TAX Amount, Action
- **Actions:** Search · Back · Next
- **Screen text:** TAX RegisterListing 619 FITNESS STUDIO (Kalyanpur) December 30, 2014 - January 28, 2015 Select Membership PT Elite - 1 Year FLASH 25 - MONTHLY Cross Fit Bronze - 1 Month Demo - 1 Day PT Silver - 1 Month 12 MONTHS 12 MONTHS PT Silver Plus - 2 Months 2 MONTHS 2 …

### Write Off Register

- **URL:** `/merchant/fitness-center/customers/write-off-register/`
- **Screenshot:** `screens/066-merchant-fitness-center-customers-write-off-register.png`
- **Headings:** Write Off RegisterListing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `start picker date` (hidden); `end picker date` (hidden); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (5 rows): Receipt No., Receipt Date, Invoice No., Customer Name, Plan Name, Total Bill Amount, Write Off Amount, Payment Status, Action
- **Actions:** Search · Back · Next
- **Screen text:** Write Off RegisterListing 619 FITNESS STUDIO (Kalyanpur) December 30, 2014 - January 28, 2015 Select Membership PT Elite - 1 Year FLASH 25 - MONTHLY Cross Fit Bronze - 1 Month Demo - 1 Day PT Silver - 1 Month 12 MONTHS 12 MONTHS PT Silver Plus - 2 Months 2 MON…

### Deleted Subscription Register

- **URL:** `/merchant/fitness-center/customers/deleted-subs-register/`
- **Screenshot:** `screens/067-merchant-fitness-center-customers-deleted-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Deleted SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `deleted by` (select) {Deleted By / 619 Fitness / Abhishek / Rajat / Sonam}; `sub status` (select) {Subscription Status / Active / Pending / Expired / Used}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (30 rows): Invoice No., Customer Name, Deleted By, Deleted Date, Plan Name, Start Date, End Date, Plan Status, Cancel Reason, Total Price, Paid Price, Balance Price
- **Actions:** Close · Apply · Search · Export to CSV · Deleted Member's Subscriptions · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Trial Register

- **URL:** `/merchant/fitness-center/customers/trial-subs-register/`
- **Screenshot:** `screens/068-merchant-fitness-center-customers-trial-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Trial SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `customer type` (select) {All Type / Enquiry / Member}; `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Customer Name, Plan Name, Subscription Type, Start Date, End Date, Client Rep, Assign Trainer, Assign on
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Cancel Subscription Register

- **URL:** `/merchant/fitness-center/customers/cancel-subs-register/`
- **Screenshot:** `screens/069-merchant-fitness-center-customers-cancel-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Cancel SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / PT Elite - 1 Year / FLASH 25 - MONTHLY / Cross Fit / Bronze - 1 Month}; `cancel by` (select) {Cancelled By / 619 Fitness / Abhishek / Rajat / Sonam}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (40 rows): Invoice No., Customer Name, Cancelled By, Cancel Date, Plan Name, Start Date, End Date, Plan Status, Cancel Reason, Total Price
- **Actions:** Close · Apply · Search · Export to CSV · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Transfer Register

- **URL:** `/merchant/fitness-center/customers/transfer-subs-register/`
- **Screenshot:** `screens/070-merchant-fitness-center-customers-transfer-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Transfer SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `transfer by obj` (select) {All / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (6 rows): Package Name, Transfered From, Transfered To, Transfer Fees, Transfered By, Client Rep, Transfer On
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Freeze Register

- **URL:** `/merchant/fitness-center/customers/freeze-subs-register/`
- **Screenshot:** `screens/071-merchant-fitness-center-customers-freeze-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Freezed SubscriptionsListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `client rep` (select) {Client Rep / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `freezed by` (select) {Freezed By / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (8 rows): Customer Name, Package Name, Freeze Days, Freeze Dates, Freezed By, Notes, Client Rep, Freeze Fees
- **Actions:** Close · Apply · View Freeze Request · Search · Export to CSV · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Upgrade Register

- **URL:** `/merchant/fitness-center/customers/upgrade-register/`
- **Screenshot:** `screens/072-merchant-fitness-center-customers-upgrade-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · UpgradeRegister Listing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `services` (select) {All Service / Weight Training / Personal Training / Nutrition}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `upgrad assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (19 rows): Customer Name, Plan Name, Upgraded Package, Upgraded By, Client Rep., Old Amount, Upgrade Amount
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Extension Register

- **URL:** `/merchant/fitness-center/customers/extend-subs-register/`
- **Screenshot:** `screens/073-merchant-fitness-center-customers-extend-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · ExtensionRegister
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `client rep` (select) {Client Rep / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `extended by` (select) {Extended By / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (13 rows): Customer Name, Subscription Name, Extension Done by, No. of Days Added, Extension Date, Notes, Client Rep., Extension Fees
- **Actions:** Close · Apply · Search · Export to CSV · View Extension Request · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Downgrade Register

- **URL:** `/merchant/fitness-center/customers/downgrade-subs-register/`
- **Screenshot:** `screens/074-merchant-fitness-center-customers-downgrade-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Downgrade RegisterListing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `downgrade by select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `downgrade package select` (select) {All Packages / Platinum plan}; `check all box` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Customer Name, Plan Name, Downgraded Package, Downgraded By, Notes, Client Rep, Old Amount, Downgrade Amount, Refund
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Course Orders

- **URL:** `/fitness-centers/course-my-orders/`
- **Screenshot:** `screens/075-fitness-centers-course-my-orders.png`
- **Headings:** Course OrdersListing
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `start picker date` (hidden); `end picker date` (hidden); `course type` (select) {Select Course Type / FREE / PAID}; `pay status` (select) {Payment Status / Paid / Failed}; `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Invoice Date, Customer Name, Course Name, Validity, Sale Amount, Payment Status, Action
- **Actions:** Search · Back · Next
- **Screen text:** Course OrdersListing December 30, 2014 - January 28, 2015 Select Course Type FREE PAID Payment Status Paid Failed Total Amount : 0 Fetched Subscriptions (0) Invoice Date Customer Name Course Name Validity Sale Amount Payment Status Action |

### Receipt Register Log

- **URL:** `/merchant/fitness-center/customers/updated-receipt-register/`
- **Screenshot:** `screens/076-merchant-fitness-center-customers-updated-receipt-register.png`
- **Headings:** Receipt Register LogListing · Send SMS · SMS Body
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `text sms body` (textarea); `send sms` (submit); `action button` (hidden); `dropdown` (select) {All Data 📅 / Today (05 November 2026 - 05 November 2026) / This Month (01 November 2026 - 05 November 2026) / Last Month (01 October 2026 - 31 October 2026) / Last 3 Days (02 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / Demo - 1 Day / 3 days / 4 days trial / Demo - 5 Days}; `services` (select) {Select Service / Weight Training / Personal Training / Nutrition}; `created by` (select) {Created By / 619 Fitness / Abhishek / Rajat / Sonam}; `pay method` (select) {Select Payment Mode / CASH / ONLINE / Credit Card / Debit Card}; `pay status` (select) {Status / Paid / Cancel}; `client rep` (select) {Client Rep / 619 Fitness / Abhishek / Rajat / Sonam}; `gender filter` (select) {Gender / Male / Female / Other}; `sub status` (select) {Subscription Status / Active / Pending / Expired}; `batch filter` (select) {Batch List}; `export to csv` (submit); `ref code` (hidden); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (16 rows): Invoice No.., Receipt No., Receipt Date., Receipt Created Date, Customer Id., Customer Name, Receipt added by, Plan Name, Start Date, End Date, Mode, Total Bill Amount, Receipt Paid Amount, Total Balance Amount, Action
- **Actions:** Search · Send SMS · Cancel · Export to CSV · Balance Amount : 24500.00 · Back · Next
- **Screen text:** Receipt Register LogListing 619 FITNESS STUDIO (Kalyanpur) (This shows data according to system created date.) x Send SMS SMS Body The SMS is to be sent only to Non-DND numbers. SMS Body * Cancel All Data 📅 Today (05 November 2026 - 05 November 2026) This Mont…

### Recurring Payments Register

- **URL:** `/merchant/fitness-center/customers/recurring-subs-register/`
- **Screenshot:** `screens/077-merchant-fitness-center-customers-recurring-subs-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Recurring Payment RegisterListings
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `end picker date` (text); `start picker date` (text); `membership plan` (select) {Select Membership / 12 MONTHS / PT Elite - 1 Year / 12 MONTHS}; `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (4 rows): Invoice No., Customer Name, Purchase Date, Plan Name, Start Date, End Date, Plan Status, Total Price, Total Balance Amount, Paid Price, Next Payable Amount, Next Payable Date, Action
- **Actions:** Close · Apply · Search · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Payroll Calculator

- **URL:** `/fitness-center/staff/payroll-sales/`
- **Screenshot:** `screens/078-fitness-center-staff-payroll-sales.png`
- **Headings:** Payroll Calculator
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (hidden); `start picker date` (hidden); `end picker date` (hidden); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- **Form** `POST .` — `trainer grace period` (text); `staff grace period` (text); `payroll setting save` (submit)
- Table (1 rows): Name of Employee, Paid Days, Present Days, Absent Days, Late Mark Days, Paid Leaves, Total Holidays, Basic salary, PT Commission Earned, Sales Commission Earned, Bonus Incentive, Deduction against Leave, Payable Salary
- **Actions:** Payroll Settings
- **Screen text:** Payroll Calculator Staff Trainer 619 FITNESS STUDIO (Kalyanpur) Payroll Settings December 30, 2014 - January 28, 2015 Select the month you want the Payroll to be calculated for From/To Date: to Name of Employee Paid Days Present Days Absent Days Late Mark Days…

### Payroll Register

- **URL:** `/fitness-center/staff/payroll-register/`
- **Screenshot:** `screens/079-fitness-center-staff-payroll-register.png`
- **Headings:** Payroll Register
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (hidden); `export to csv` (submit); `start picker date` (hidden); `end picker date` (hidden); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): From/To Date, Name of Employee, Paid Days, Paid Date, Present Days, Absent Days, Late Mark Counts, Paid Leaves, Total Holidays, Basic salary, PT Commission Earned, Sales Commission Earned, Bonus Incentive, Deduction against Leave, Payable Salary
- **Actions:** Export to CSV
- **Screen text:** Payroll Register 619 FITNESS STUDIO (Kalyanpur) December 30, 2014 - January 28, 2015 From/To Date Name of Employee Paid Days Paid Date Present Days Absent Days Late Mark Counts Paid Leaves Total Holidays Basic salary PT Commission Earned Sales Commission Earne…

### Expense List

- **URL:** `/fitness-centers/expense/`
- **Screenshot:** `screens/080-fitness-centers-expense.png`
- **Headings:** Add Expense · 619 FITNESS STUDIO (Kalyanpur) · Expense Details · Expense Listing · ARE YOU SURE YOU WANT TO DELETE SELECTED EXPENSE ?
- **Form** `POST .` — `expense name` (text); `vendor` (select) {Select a Vendor}; `expense category` (select) {Select a Category / Salary / Electricity Bills / PT Incentives / Sales Incentives}; `expense date` (date); `payment type` (select) {CASH / ONLINE / Credit Card / DebitCard / PAYTM}; `payment price` (number); `gst price` (number); `final price` (number); `gst no` (text); `note` (textarea); `add rule` (submit)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `action button` (hidden); `end picker date` (text); `start picker date` (text); `back page` (hidden); `next page` (hidden); `current page` (hidden); `action button` (hidden); `del button` (button); `add button` (button); `check all box` (checkbox); `edit rule id` (hidden); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- **Form** `POST .` — `action button` (hidden); `del button` (button); `add button` (button)
- Table (1 rows): Expense Date, Expense title, Vendor Name, Category, GST No., Payment Type, Payment Price, GST Price, Final Price, Note, Action
- **Actions:** Close · Add Expense · View Expense Analysis · Search · Export to CSV · No
- **Screen text:** x Add Expense 619 FITNESS STUDIO (Kalyanpur) Weight Training, Personal Training / Nutrition Expense Details Add your expense details Expense Title * Vendor Name Select a Vendor Expense Category * Select a Category Salary Electricity Bills PT Incentives Sales I…

### Vendor List

- **URL:** `/fitness-centers/vendor-list/`
- **Screenshot:** `screens/081-fitness-centers-vendor-list.png`
- **Headings:** Add Vendor · 619 FITNESS STUDIO (Kalyanpur) · Vendor Details · Vendor Listing · ARE YOU SURE YOU WANT TO DELETE SELECTED VENDOR ? · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED VENDOR ? · ARE YOU SURE YOU WANT TO ACTIVATE SELECTED VENDOR ?
- **Form** `POST .` — `vendor name` (text); `contact name` (text); `contact number one` (text); `contact number two` (text); `gst no` (text); `note` (textarea); `add rule` (submit)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `add button` (button); `check all box` (checkbox); `edit rule id` (hidden); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Vendor title, Contact Name, Contact Number 1, Contact Number 2, Note, GST No., Fitness Center, Status, Action
- **Actions:** Close · Add Vendor · Search · No
- **Screen text:** x Add Vendor 619 FITNESS STUDIO (Kalyanpur) Weight Training, Personal Training / Nutrition Vendor Details Add your vendor details for Expense/Contact Information Vendor Title * Contact Name * Contact Number 1 Contact Number 2 GST Number Description/Note * Clos…


## Notification & WhatsApp

### Notification

- **URL:** `/send-notification/`
- **Screenshot:** `screens/082-send-notification.png`
- **Headings:** Send Notification
- **Form** `POST .` — `user group` (select) {All Enquires / All Male Enquires / All Female Enquiries / All Members / All Male Members}; `fitness category` (select) {All Categories / Weight Training / Personal Training / Nutrition}; `message title` (text); `message body` (textarea)
- **Actions:** Send Notification
- **Screen text:** Send Notification Select Group Of User All Enquires All Male Enquires All Female Enquiries All Members All Male Members All Female Members Expired Membership Select Fitness Category All Categories Weight Training Personal Training / Nutrition Message Title * M…

### QR Manager

- **URL:** `/improvised-unofficial-whatsapp/`
- **Screenshot:** `screens/083-improvised-unofficial-whatsapp.png`
- **Headings:** Unofficial WhatsApp Services · WhatsApp Connected · DISCLAIMER: This is an unofficial service powered by a third-party vendor. Use for transactional alerts only. · Test Functionality · How to Connect · System Linked · Knowledge Base
- **Form** `POST .` — `country code` (text); `mobile no` (text); `message body` (textarea)
- **Form** `POST .` — `logout whatsapp` (submit)
- **Actions:** Send Test Message · Logout WhatsApp
- **Screen text:** Unofficial WhatsApp Services Vendor Support WhatsApp Connected QR code scanned successfully. Messages will be delivered normally. Failed messages (if any) will retry within the next hour. If messages fail, please logout and re-scan. Avoid scanning at the start…

### WhatsApp Settings

- **URL:** `/improvised-unofficial-whatsapp-settings/`
- **Screenshot:** `screens/084-improvised-unofficial-whatsapp-settings.png`
- **Headings:** WhatsApp Settings
- **Form** `POST (current page)` — `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `cron settings` (checkbox); `customer salutation` (radio); `customer salutation` (radio); `customer salutation` (radio); `customer salutation` (radio); `customer salutation` (radio); `customer salutation` (radio); `birthday message template` (textarea); `irregular member template` (textarea); `enquiry message template` (textarea); `customized bill creation message` (textarea); `suffix bill creation` (textarea); `suffix before expiry` (textarea); `suffix after expiry` (textarea); `suffix on expiry` (textarea); `suffix balance due` (textarea); `suffix paid balance` (textarea)
- **Actions:** Save WhatsApp Settings
- **Screen text:** WhatsApp Settings Manage automated WhatsApp triggers, templates, and delivery preferences. Scheduled Automatic Messages Birthday 04:00 AM Balance Due 05:00 AM On Expiry 08:00 AM Before Expiry 06:00 AM After Expiry 07:00 AM Irregular Members 08:00 AM Event Trig…

### Messages History

- **URL:** `/improvised-unofficial-whatsapp-history/`
- **Screenshot:** `screens/085-improvised-unofficial-whatsapp-history.png`
- **Headings:** Unofficial WhatsApp Message History · Total Today · Success Today · Failed Today · Total (7 Days) · Success (7 Days) · Failed (7 Days)
- Table (111 rows): Mobile, SOURCE, Status, Sent Time, Action
- **Actions:** Resend Selected · Resend Today · Resend Yesterday · Resend All Failed · View Message
- **Screen text:** Unofficial WhatsApp Message History WhatsApp History Range: Showing history from ... to Today. Total Today 0 Success Today 0 Failed Today 0 Total (7 Days) 0 Success (7 Days) 0 Failed (7 Days) 0 Resend Selected Resend Today Resend Yesterday Resend All Failed SO…

### Balance & Recharge

- **URL:** `/sms-balance/`
- **Screenshot:** `screens/086-sms-balance.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### SMS Settings

- **URL:** `/dlt-sms-settings/`
- **Screenshot:** `screens/087-dlt-sms-settings.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### Send Bulk Messages

- **URL:** `/dlt-sms-send-bulk-message/`
- **Screenshot:** `screens/088-dlt-sms-send-bulk-message.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### Transactional SMS History

- **URL:** `/dlt-sms-message-history/`
- **Screenshot:** `screens/089-dlt-sms-message-history.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### Bulk Campaigns History

- **URL:** `/dlt-sms-message-bulk-history/`
- **Screenshot:** `screens/090-dlt-sms-message-bulk-history.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### Recharge History

- **URL:** `/dlt-sms-recharge-history/`
- **Screenshot:** `screens/091-dlt-sms-recharge-history.png`
- **Headings:** DLT SMS Service Activation · Instant Setup · Cost Leader · 99.9% Delivery · SMS vs. Official WhatsApp · Activate Premium Services
- Table (8 rows): Feature, DLT SMS, Official WhatsApp
- **Screen text:** DLT SMS Service Activation The most reliable and cost-effective way to communicate with your gym members. Instant Setup No GST or Website required. Start sending SMS alerts within 24 hours of activation. Cost Leader Save up to 75% on every message compared to …

### Email

- **URL:** `/merchant/fitness-center/customers/customer-message-listing/`
- **Screenshot:** `screens/092-merchant-fitness-center-customers-customer-message-listing.png`
- **Headings:** FITNESS CENTER EMAIL MANAGER
- **Form** `POST .` — `hostname` (text); `port` (number); `security` (select) {SSL (465) / TLS (587)}; `username` (email); `password` (text); `sender name` (text); `email settings save` (submit); `test mail` (email); `send test mail` (submit)
- **Actions:** Save · Send Test Mail
- **Screen text:** FITNESS CENTER EMAIL MANAGER UNVERIFIED Please Note: Kindly Consult YDL Team, before configuring the settings. HOSTNAME PORT EMAIL SECURITY SSL (465) TLS (587) SENDER MAIL SENDER PASSWORD SENDER NAME TEST MAIL


## Trainers

### Add Trainer

- **URL:** `/fitness-center/trainer/basic-information/`
- **Screenshot:** `screens/093-fitness-center-trainer-basic-information.png`
- **Headings:** Trainer Basic Information · Working Days · Trainer Services · Trainer Profile Picture · Trainer Coach App Settings · Trainer Address
- **Form** `POST .` — `trainer first name` (text); `trainer last name` (text); `email` (text); `password` (password); `country code` (text); `mobileNo` (text); `emergency phone no` (text); `dob` (text); `gender` (radio); `gender` (radio); `gender` (radio); `trainer experience` (number); `trainer client limit` (number); `show in app` (radio); `show in app` (radio); `trainer service type` (select) {Both Online & Offline / Only Online / Only Offline}; `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `tt type` (radio); `from 1 Monday` (text); `to 1 Monday` (text); `from 2 Monday` (text); `to 2 Monday` (text); `from 3 Monday` (text); `to 3 Monday` (text); `from 1 Tuesday` (text); `to 1 Tuesday` (text); `from 2 Tuesday` (text); `to 2 Tuesday` (text); `from 3 Tuesday` (text); `to 3 Tuesday` (text); `from 1 Wednesday` (text); `to 1 Wednesday` (text); `from 2 Wednesday` (text); `to 2 Wednesday` (text); `from 3 Wednesday` (text); `to 3 Wednesday` (text)
- Unlabeled layout table (7 rows)
- **Actions:** Back · Save & Next · Save
- **Screen text:** Trainer Basic Information 1 Step 1 Basic Information 2 Step 2 Payroll & Commission Trainer Name * Trainer Email * Trainer Password * Mobile Number* Remove spaces from the mobile number. Emergency Contact Number Date of Birth * Gender * Male Female Other Traine…

### My Trainers

- **URL:** `/merchant/fitness-centers/trainers/`
- **Screenshot:** `screens/094-merchant-fitness-centers-trainers.png`
- **Headings:** My Trainers Listing (Max Limit : 10) · Trainer Manual check In · Add Check In & Check Out Time · ARE YOU SURE YOU WANT TO DELETE SELECTED TRAINER ? · ARE YOU SURE YOU WANT TO DEACTIVATE SELECTED TRAINER ? · ARE YOU SURE YOU WANT TO ACTIVATE SELECTED TRAINER ? · Delete Trainer · Copy Trainer(s) To Branch · Import Trainer From Another Branch
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `logout button` (submit); `un pub button` (button); `pub button` (button); `manual checkin attendance` (text); `manual checkout attendance` (text); `add manual time account` (submit); `checkout button` (submit); `checkin button` (submit); `add trainer` (submit); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (3 rows): Trainer Name, Trainer Type, Checkin Status, Email, Phone No., Star Trainer, Status, Action
- **Actions:** Search · Log Out · Cancel · Confirm · Add Time · Check Out · Check In · Add Trainer · No · Delete & Migrate · Copy · Import
- **Screen text:** My Trainers Listing (Max Limit : 10) 619 FITNESS STUDIO (Kalyanpur) Inactive : 4 Active : 3 Total Trainers : 7 Inactive Trainers x Trainer Manual check In Add Check In & Check Out Time Enter the check in date and time : Enter the check out date and time : Canc…

### Manage Client Transformations

- **URL:** `/fitness-center/trainer/client-transformations/`
- **Screenshot:** `screens/095-fitness-center-trainer-client-transformations.png`
- **Headings:** Manage Client Transformations · ARE YOU SURE YOU WANT To DELETE SELECTED MEMBER ? · Upload Transformation · Edit Transformation
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (submit); `del button` (button); `transformation file` (file); `client name` (text); `transformation period` (text); `transformation unit` (select) {Days / Weeks / Months / Year}; `id trainer` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `transformation title` (text); `transformation description` (textarea); `client testimonials` (submit); `edit transformation file` (file); `delete img` (checkbox); `edit client name` (text); `tidd` (hidden); `edit transformation period` (text); `edit transformation unit` (select) {Days / Weeks / Months / Year}; `edit id trainer` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `edit transformation title` (text); `edit transformation description` (textarea); `edit client testimonials` (submit); `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `check all box` (checkbox)
- Table (1 rows): Transformation Image, Client Name, Durations, Description, Trainer Details, Action
- **Actions:** Delete · No · Add Transformations · Submit · Cancel
- **Screen text:** Manage Client Transformations 619 FITNESS STUDIO (Kalyanpur) x ARE YOU SURE YOU WANT To DELETE SELECTED MEMBER ? No Add Transformations x Upload Transformation Transformation Image Client Name Transformation Period Days Weeks Months Year Trainer Name All Train…

### Trainer Leave Requests

- **URL:** `/fitness-center/trainer/leave-requests/`
- **Screenshot:** `screens/096-fitness-center-trainer-leave-requests.png`
- **Headings:** Filters · Members · Gender · Member Status · Members by Age · Members by Level · Bounced · Trainer Leave requests Listing · ARE YOU SURE YOU WANT TO REJECT SELECTED LEAVE ? · ARE YOU SURE YOU WANT TO APPROVE AS UN-PAID SELECTED LEAVE ? · ARE YOU SURE YOU WANT TO APPROVE AS PAID SELECTED LEAVE ?
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `new members` (checkbox); `new inquires` (checkbox); `active members` (checkbox); `inactive members` (checkbox); `nvr checkedIn members` (checkbox); `members retained` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `bounced members` (checkbox); `apply filter` (submit); `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `start picker date` (hidden); `end picker date` (hidden); `leave mode` (select) {All / Full day / Morning half day / Evening half day}; `leave type` (select) {All / Paid / Un-paid}; `leave status` (select) {All / Pending / Approved / Rejected}; `trainer assign select` (select) {All Trainers / 619 Fitness Studio (TT-17043) / Abhishek Katiyar (TT-24361) / Narayan Chandel (TT-25874) / Rajat Katiyar (TT-24835)}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (2 rows): Trainer Name, Leave Start Date, Leave End Date, Leave Days, Requested Date, Leave Mode, Leave Type, Leave Status, Reason, Cancelled
- **Actions:** Close · Apply · Search · No
- **Screen text:** x Filters Members Select Any of the following below and click on Apply Filter Gender Total Males Total Females Member Status New Members New Inquires Active Members Inactive Members Never Checked-In Members Retained Members by Age Age 18-24 Age 25-34 Age 35-44…


## Fitness Center

### My Fitness Centers

- **URL:** `/merchant/fitness-centers/`
- **Screenshot:** `screens/097-merchant-fitness-centers.png`
- **Headings:** My Fitness Centers Listing · ARE YOU SURE YOU WANT TO DELETE THIS FITNESS CENTER ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS FITNESS CENTER ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS FITNESS CENTER ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `check all box` (checkbox); `center id` (checkbox)
- Table (1 rows): Fitness Center Name, Services, Status, Address, Attendance Link, Action
- **Actions:** Search · No
- **Screen text:** My Fitness Centers Listing x ARE YOU SURE YOU WANT TO DELETE THIS FITNESS CENTER ? By deleting this Fitness Center, you understand that: 1. All the Memberships related to this center will also be deleted. 2. All the Customers related to this center will also b…

### Fitness Center Settings

- **URL:** `/fitness-center/app/settings/`
- **Screenshot:** `screens/098-fitness-center-app-settings.png`
- **Headings:** Fitness Center Settings Basic Information
- **Form** `POST .` — `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `freeze membership` (radio); `freeze membership` (radio); `fc allow multi gym session` (radio); `fc allow multi gym session` (radio); `deactivate member balance` (radio); `deactivate member balance` (radio); `deactivate member enquiry` (radio); `deactivate member enquiry` (radio); `has biometric` (radio); `has biometric` (radio); `fc essl` (select) {EPUSH SERVER (68.178.167.233:8080) / ETIME SERVER (68.178.160.159:80)}; `fc biometric serial` (text); `fc biometric serial two` (text); `fc enable personal training biometric` (radio); `fc enable personal training biometric` (radio); `fc biometric email alert` (radio); `fc biometric email alert` (radio); `biometric alert email address` (text); `fc enable personal training biometric` (radio); `fc enable personal training biometric` (radio); `has vital systems` (radio); `has vital systems` (radio); `vital device id` (text); `vital mqtt client id` (text); `vital display message` (text); `vital display ou id` (text); `vital device id two` (text); `vital mqtt client id two` (text); `vital display message two` (text); `vital display ou id two` (text); `fc website url` (text); `fc web app url` (text); `fc andriod app url` (text); `fc ios app url` (text); `fc send daily email` (text); `class limiter` (radio); `class limiter` (radio); `auto upload Challenge` (radio); `auto upload Challenge` (radio); `auto upload community` (radio); `auto upload community` (radio); `dashboard select` (select) {Old UI/Default UI / Old UI/Default UI- with Missed Follow-ups / New UI / New UI with Summaries / New UI with Summaries Type 2}; `fc nav left align` (radio); `fc nav left align` (radio); `search by` (select) {Search By / Reference Number / Mobile Number / Email / Member Code}; `renew add subs settings` (checkbox); `only pt request cancel` (radio); `only pt request cancel` (radio); `cancel pt session access` (select) {Head Trainer / Personal Trainer / General Trainer / Senior Head Coach / Lead Coach}; `enrollment terms` (hidden); `mem block days` (number); `push noti to all trainers` (select) {Select Notification to / Class Booked / Class Cancelled / Waiting List / Freezed Subscription}
- Table (21 rows): Operations, Permissions, SMS Permissions, Dashboard Permissions, App Permissions, Freeze Memberships With Freeze Days Max Limit, Multi Centre Sessions Accessibility, Biometric, Vital Device Settings, Links, Send Data Export Emails:, Class Limiter, Auto Approve, Auto Approve, Dashboard Homepage Design Left Align the menu bar, Check(IN/Out) Search By, Add Subscription Settings, Cancel/Reject/Delete PT Request Access, Enrollment Terms, Block Membership Upgrade
- **Actions:** Save
- **Screen text:** Fitness Center Settings Basic Information Operations Permissions SMS Permissions Send Message On Enquiry Send Message On Expiry Send Message On Birthday Dashboard Permissions Email On Bill Generation App Permissions Show Live Traffic Allow Diet Plan Allow Work…

### Fitness Center Invoice Settings

- **URL:** `/fitness-center/overall/settings/`
- **Screenshot:** `screens/099-fitness-center-overall-settings.png`
- **Headings:** Fitness Center Invoice Settings Basic Information · Invoice Settings · Receipt Settings
- **Form** `POST .` — `invoice type` (radio); `invoice type` (radio); `start num` (number); `width of num` (number); `prefill with zero` (radio); `prefill with zero` (radio); `applicable from` (text); `restrt number from` (select) {Year / Month}; `prefix` (text); `suffix` (text); `receipt type` (radio); `receipt type` (radio); `start num receipt` (number); `width of num receipt` (number); `prefill with zero receipt` (radio); `prefill with zero receipt` (radio); `applicable from receipt` (text); `restrt number from receipt` (select) {Year / Month}; `prefix receipt` (text); `suffix receipt` (text); `setting save` (submit); `setting save` (submit)
- **Actions:** Back · Save & Close · Save
- **Screen text:** Fitness Center Invoice Settings Basic Information Invoice Settings Select your invoice settings. Invoice Type Automatic Manual Starting Number Width of numeric part Prefill with zero Yes No Applicable From Restart Number Every Year Month Invoice Prefix Invoice…

### Fitness Center Biometric Manager

- **URL:** `/fitness-centers/biometric-manager/`
- **Screenshot:** `screens/100-fitness-centers-biometric-manager.png`
- **Headings:** Fitness Center Settings Basic Information
- **Form** `POST .` — `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `freeze membership` (radio); `freeze membership` (radio); `fc allow multi gym session` (radio); `fc allow multi gym session` (radio); `deactivate member balance` (radio); `deactivate member balance` (radio); `deactivate member enquiry` (radio); `deactivate member enquiry` (radio); `has biometric` (radio); `has biometric` (radio); `fc essl` (select) {EPUSH SERVER (68.178.167.233:8080) / ETIME SERVER (68.178.160.159:80)}; `fc biometric serial` (text); `fc biometric serial two` (text); `fc enable personal training biometric` (radio); `fc enable personal training biometric` (radio); `fc biometric email alert` (radio); `fc biometric email alert` (radio); `biometric alert email address` (text); `fc enable personal training biometric` (radio); `fc enable personal training biometric` (radio); `has vital systems` (radio); `has vital systems` (radio); `vital device id` (text); `vital mqtt client id` (text); `vital display message` (text); `vital display ou id` (text); `vital device id two` (text); `vital mqtt client id two` (text); `vital display message two` (text); `vital display ou id two` (text); `fc website url` (text); `fc web app url` (text); `fc andriod app url` (text); `fc ios app url` (text); `fc send daily email` (text); `class limiter` (radio); `class limiter` (radio); `auto upload Challenge` (radio); `auto upload Challenge` (radio); `auto upload community` (radio); `auto upload community` (radio); `dashboard select` (select) {Old UI/Default UI / Old UI/Default UI- with Missed Follow-ups / New UI / New UI with Summaries / New UI with Summaries Type 2}; `fc nav left align` (radio); `fc nav left align` (radio); `search by` (select) {Search By / Reference Number / Mobile Number / Email / Member Code}; `renew add subs settings` (checkbox); `only pt request cancel` (radio); `only pt request cancel` (radio); `cancel pt session access` (select) {Head Trainer / Personal Trainer / General Trainer / Senior Head Coach / Lead Coach}; `enrollment terms` (hidden); `mem block days` (number); `push noti to all trainers` (select) {Select Notification to / Class Booked / Class Cancelled / Waiting List / Freezed Subscription}
- Table (21 rows): Operations, Permissions, SMS Permissions, Dashboard Permissions, App Permissions, Freeze Memberships With Freeze Days Max Limit, Multi Centre Sessions Accessibility, Biometric, Vital Device Settings, Links, Send Data Export Emails:, Class Limiter, Auto Approve, Auto Approve, Dashboard Homepage Design Left Align the menu bar, Check(IN/Out) Search By, Add Subscription Settings, Cancel/Reject/Delete PT Request Access, Enrollment Terms, Block Membership Upgrade
- **Actions:** Save
- **Screen text:** Fitness Center Settings Basic Information Operations Permissions SMS Permissions Send Message On Enquiry Send Message On Expiry Send Message On Birthday Dashboard Permissions Email On Bill Generation App Permissions Show Live Traffic Allow Diet Plan Allow Work…

### Extended Biometric Manager

- **URL:** `/fitness-centers/extended-biometric-manager/`
- **Screenshot:** `screens/101-fitness-centers-extended-biometric-manager.png`
- **Headings:** Fitness Center Biometric Manager Manage Your Biometric Device Here · FITNESS CENTER EXTENDED BIOMETRIC SETTINGS (NEW) · PERFORM DEVICE OPERATIONS · ADD BIOMETRIC DEVICE (YDL CRM)
- **Form** `POST .` — `block users expired` (radio); `block users expired` (radio); `checkout mode` (radio); `checkout mode` (radio); `block users balance` (radio); `block users balance` (radio); `block users freeze` (radio); `block users freeze` (radio); `record customer checkout` (radio); `record customer checkout` (radio); `stop staff duplicate checkin` (radio); `stop staff duplicate checkin` (radio); `stop trainer duplicate checkin` (radio); `stop trainer duplicate checkin` (radio); `personal training filter` (radio); `personal training filter` (radio); `checkout time` (number); `alert email address` (email); `save fc biometric settings` (submit)
- **Form** `POST .` — `device list` (select) {Select Devices}; `device operation` (select) {Select Device Operation / Clear Logs From Device / Restart Biometric Device / Reset OP Stamp / Unblock Active Members}; `perform device operations` (submit)
- **Form** `POST .` — `device name` (text); `device serial` (text); `storage type` (checkbox); `storage type` (checkbox); `storage type` (checkbox); `device type` (radio); `device type` (radio); `device type` (radio); `expiry rule` (radio); `expiry rule` (radio); `device server` (select) {ESSL (E-TIME TRACK LITE SERVER) - (68.178.160.159 : 80)}; `add biometric device` (submit)
- **Actions:** Back · FC Biometric Settings · Close · Save Biometric Settings · Biometric Device Operations · Perform Operations On Device · Add Biometric Device
- **Screen text:** Back Fitness Center Biometric Manager Manage Your Biometric Device Here FC Biometric Settings x FITNESS CENTER EXTENDED BIOMETRIC SETTINGS (NEW) Block Users - Expired Memberships : YES NO Biometric Attendance Mode (Checkin / Checkout) : Alternate System Direct…

### Fitness Center DLT OTP Manager

- **URL:** `/fitness-centers/dlt-otp-manager/`
- **Screenshot:** `screens/102-fitness-centers-dlt-otp-manager.png`
- **Headings:** FITNESS CENTER DLT (DISTRIBUTED LEDGER TECHNOLOGY) OTP SMS / VOICE MANAGER
- **Form** `POST .` — `dlt operator` (select) {*** (RECOMMENDED) VIL POWER - VODAFONE IDEA DLT (https://www.vilpower.in/) / AIRTEL DLT (https://dltconnect.airtel.in/) / BSNL DLT (https://www.ucc-bsnl.co.in/) / MTNL DLT (https://www.ucc-mtnl.in/) / TRUE CONNECT - JIO DLT (https://trueconnect.jio.com/)}; `principal entity id` (number); `sms header id` (number); `sms template id` (number); `vendor otp template id` (text); `vendor auth api key` (text); `customer app name` (text); `customer app hash` (text); `trainer app name` (text); `trainer app hash` (text); `otp length` (range); `otp expiry time` (range); `sender id` (text); `otp message` (textarea); `whatsapp otp` (radio); `whatsapp otp` (radio); `firebase` (radio); `firebase` (radio); `true caller` (radio); `true caller` (radio); `allow abroad otp` (radio); `allow abroad otp` (radio); `dlt otp settings save` (submit)
- **Actions:** Save
- **Screen text:** FITNESS CENTER DLT (DISTRIBUTED LEDGER TECHNOLOGY) OTP SMS / VOICE MANAGER Please Note: Currently We Are Supporting DLT OTP Messages To Only Indian Numbers (DND + NON-DND) Under Service-Implicit Category. DLT OPERATOR *** (RECOMMENDED) VIL POWER - VODAFONE IDE…

### Fitness Center Email Manager

- **URL:** `/fitness-centers/email-manager/`
- **Screenshot:** `screens/103-fitness-centers-email-manager.png`
- **Headings:** FITNESS CENTER EMAIL MANAGER
- **Form** `POST .` — `hostname` (text); `port` (number); `security` (select) {SSL (465) / TLS (587)}; `username` (email); `password` (text); `sender name` (text); `email settings save` (submit); `test mail` (email); `send test mail` (submit)
- **Actions:** Save · Send Test Mail
- **Screen text:** FITNESS CENTER EMAIL MANAGER UNVERIFIED Please Note: Kindly Consult YDL Team, before configuring the settings. HOSTNAME PORT EMAIL SECURITY SSL (465) TLS (587) SENDER MAIL SENDER PASSWORD SENDER NAME TEST MAIL

### Fitness Center Holiday

- **URL:** `/fitness-centers/events/`
- **Screenshot:** `screens/104-fitness-centers-events.png`
- **Headings:** Add Event Notice · 619 FITNESS STUDIO (Kalyanpur) · Date & Time · Event · Type · Wish Text · Fitness Center Holiday Listing · ARE YOU SURE YOU WANT TO DELETE THIS NOTICE ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS NOTICE ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS NOTICE ?
- **Form** `POST .` — `event date` (text); `event name` (text); `holiday group id` (select) {PUBLIC HOLIDAY / GOVERMENT HOLIDAY / GYM HOLIDAY}; `user group id` (select) {Customer}; `holiday` (radio); `holiday` (radio); `wish` (radio); `wish` (radio); `event description` (textarea); `add holiday` (submit)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `send notification` (submit); `add button` (button); `check all box` (checkbox); `edit event id` (hidden)
- Table (1 rows): Date, Event title, Event Type, Wish Text, Declared Holiday, Send Wish, Active, Action
- **Actions:** Close · Add Holiday · Search · Send Notification · No
- **Screen text:** x Add Event Notice 619 FITNESS STUDIO (Kalyanpur) Weight Training, Personal Training / Nutrition Date & Time Select a proper date and time to schedule an event. Date & Time * Event Event title you provide below will be displayed to your customers on your app. …

### Equipment List

- **URL:** `/fitness-center/equipment/list/`
- **Screenshot:** `screens/105-fitness-center-equipment-list.png`
- **Headings:** Equipment Listing
- **Form** `POST .` — `search list` (text); `search btn` (submit)
- **Form** `POST /fitness-center/equipment/list/` — `from date` (text); `to date` (text); `status` (select) {All / Working / Faulty / Inactive}
- **Form** `POST (current page)` — `name` (text); `serial number` (text); `status` (select) {Working / Faulty / Inactive}; `date` (date)
- Table (1 rows): Equipment Name, Serial Number, Purchase Date, Status, Action
- **Actions:** Search · Add Equipment
- **Screen text:** Equipment Listing 619 FITNESS STUDIO (Kalyanpur) Add Equipment From Date To Date Status All Working Faulty Inactive Equipment Name Serial Number Purchase Date Status Action Page 1 of 1.

### Notices

- **URL:** `/fitness-centers/notices/`
- **Screenshot:** `screens/106-fitness-centers-notices.png`
- **Headings:** Add Notice · 619 FITNESS STUDIO (Kalyanpur) · Notice · Notice Description · Notices Listing · ARE YOU SURE YOU WANT TO DELETE THIS NOTICE ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS NOTICE ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS NOTICE ?
- **Form** `POST .` — `notice name` (text); `notice description` (textarea); `user group id` (select) {Customer / Trainer}; `add notice` (submit)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `send notification` (submit); `add button` (button); `check all box` (checkbox); `edit notice id` (hidden)
- Table (1 rows): Notice title, Fitness Center, Status, Action
- **Actions:** Close · Add Notice · Search · Send Notification · No
- **Screen text:** x Add Notice 619 FITNESS STUDIO (Kalyanpur) Weight Training, Personal Training / Nutrition Notice Notice title you provide below will be displayed to your customers on your app. Make sure it is short. Notice title * Notice Description Notice name you provide b…

### Rules

- **URL:** `/fitness-centers/rules/`
- **Screenshot:** `screens/107-fitness-centers-rules.png`
- **Headings:** Add a Rule · 619 FITNESS STUDIO (Kalyanpur) · Rule · Rule Description · Rules Listing · ARE YOU SURE YOU WANT TO DELETE THIS RULE ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS RULE ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS RULE ?
- **Form** `POST .` — `rule name` (text); `rule description` (textarea); `add rule` (submit)
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `add button` (button); `check all box` (checkbox); `edit rule id` (hidden)
- Table (1 rows): Rule title, Fitness Center, Status, Action
- **Actions:** Close · Add Rule · Search · No
- **Screen text:** x Add a Rule 619 FITNESS STUDIO (Kalyanpur) Weight Training, Personal Training / Nutrition Rule Rule title you provide below will be displayed to your customers on your app. Make sure it is short. Rule title * Rule Description Rule name you provide below will …

### Currency Setting

- **URL:** `/fitness-centers/change-currency/`
- **Screenshot:** `screens/108-fitness-centers-change-currency.png`
- **Headings:** Currency Support Apply
- **Form** `POST .` — `currency select` (select) {Select Currency / Default (₹) / US (USD) ($) / SWISS (CHF) (CHF) / EURO (EUR) (€)}; `tax` (text); `apply currency` (submit)
- **Actions:** Apply Currency
- **Screen text:** Currency Support Apply Choose Currency * Select Currency Default (₹) US (USD) ($) SWISS (CHF) (CHF) EURO (EUR) (€) UAE (AED) (د.إ.‏) Seychelles (SCR) (SCR) Kuwait (KWD) ( KD ) Moroccan (MAD) (د.م.‏) Oman Rial (OMR) (ر.ع.‏) Qatari riyal (QAR) (ر.ق.‏) Pakistan (…

### Feedback

- **URL:** `/fitness-centers/feedback/`
- **Screenshot:** `screens/109-fitness-centers-feedback.png`
- **Headings:** Feedback Listing
- **Form** `POST .` — `export to csv` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit); `feedback id` (hidden)
- Table (1 rows): Feedback No., Customer Name, Date & Time, Customer Email, Feedback
- **Actions:** Export to CSV · Back · Next
- **Screen text:** Feedback Listing 619 FITNESS STUDIO (Kalyanpur) Feedback No. Customer Name Date & Time Customer Email Feedback |


## Staff

### Add Staff Account

- **URL:** `/fitness-center/account/basic-information/`
- **Screenshot:** `screens/110-fitness-center-account-basic-information.png`
- **Headings:** Staff Account Basic Information · Allowed Fitness Centers · Allowed Ecommerce Stores · Working Days · Staff Profile Picture · Staff Payroll · Account Address
- **Form** `POST .` — `account first name` (text); `account last name` (text); `email` (text); `password` (password); `country code` (text); `mobileNo` (text); `emergency phone no` (text); `dob` (text); `gender` (radio); `gender` (radio); `gender` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `ac type` (radio); `staff des` (radio); `staff des` (radio); `staff des` (radio); `staff des` (radio); `staff des` (radio); `staff des` (radio); `staff des` (radio); `allow discounting` (radio); `allow discounting` (radio); `only his clients` (radio); `only his clients` (radio); `auto lead clients` (radio); `auto lead clients` (radio); `allow fitness center` (checkbox); `allow fitness stores` (checkbox); `from 1 Monday` (text); `to 1 Monday` (text); `from 2 Monday` (text); `to 2 Monday` (text); `from 3 Monday` (text); `to 3 Monday` (text); `from 1 Tuesday` (text); `to 1 Tuesday` (text); `from 2 Tuesday` (text); `to 2 Tuesday` (text); `from 3 Tuesday` (text); `to 3 Tuesday` (text); `from 1 Wednesday` (text); `to 1 Wednesday` (text); `from 2 Wednesday` (text); `to 2 Wednesday` (text); `from 3 Wednesday` (text); `to 3 Wednesday` (text); `from 1 Thursday` (text); `to 1 Thursday` (text); `from 2 Thursday` (text); `to 2 Thursday` (text); `from 3 Thursday` (text); `to 3 Thursday` (text); `from 1 Friday` (text)
- Unlabeled layout table (7 rows)
- **Actions:** Back · Save & Close · Save
- **Screen text:** Staff Account Basic Information Staff Name * Staff Email * Staff Password * Mobile Number * Remove spaces from the mobile number. Emergency Contact Number Date of Birth * Gender * Male Female Other Employee Type * Owner Manager/General Manager Floor Manager/Fi…

### Staff List

- **URL:** `/merchant/fitness-centers/accounts/`
- **Screenshot:** `screens/111-merchant-fitness-centers-accounts.png`
- **Headings:** Staff Accounts Listing · Staff Manual check In · Add Check In & Check Out Time · ARE YOU SURE YOU WANT TO DEACTIVATE THE SELECTED STAFF ACCOUNT ? · ARE YOU SURE YOU WANT TO ACTIVATE THE SELECTED STAFF ACCOUNT ?
- **Form** `POST .` — `manual checkin id` (hidden); `manual checkout id` (hidden); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `un pub button` (button); `pub button` (button); `manual checkin attendance` (text); `manual checkout attendance` (text); `add manual time account` (submit); `checkout button` (submit); `checkin button` (submit); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (2 rows): Account Name, Staff Id, Account Type, Checkin Status, Email, Phone No., Status, Action
- **Actions:** Search · Cancel · Confirm · Add Time · Check Out · Check In · Add Staff · No
- **Screen text:** Staff Accounts Listing 619 FITNESS STUDIO (Kalyanpur) Inactive : 3 Active : 1 Inactive Staffs x Staff Manual check In Add Check In & Check Out Time Enter the check in date and time : Enter the check out date and time : Cancel Add Time Add Staff x ARE YOU SURE …

### Staff Access Control

- **URL:** `/merchant/fitness-centers/accounts-access-control/`
- **Screenshot:** `screens/112-merchant-fitness-centers-accounts-access-control.png`
- **Headings:** Staff Accounts Access Control Listing
- **Form** `POST .` — `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox); `access control` (checkbox)
- Table (39 rows): Operations/Employee, Manager/General Manager, Floor Manager/Fitness Manager, Front Desk Executive, Sales, Helper, Sales Manager, Admin, HR, Enquiry & Follow Ups Note: Client Rep Field is only editable for Gym Owner/Manager regardless of any permission given, Members, Change Client Representative, Traffic Insight, Members Insight, Subscription Insight, Bounced Insight, Notices (Add/Edit/View/Send Notification), Membership Plans & Packages (Create/Edit/View), Payroll Section, Batch/Class (Create/Edit/View/Delete)
- **Actions:** Select Branch · Save & Close · Save
- **Screen text:** Staff Accounts Access Control Listing Select Branch Operations/Employee Manager/General Manager Floor Manager/Fitness Manager Front Desk Executive Sales Helper Sales Manager Admin HR Enquiry & Follow Ups Note: Client Rep Field is only editable for Gym Owner/Ma…

### Staff/Trainer Target

- **URL:** `/merchant/fitness-centers/staff-trainer-target/`
- **Screenshot:** `screens/113-merchant-fitness-centers-staff-trainer-target.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Staff/Trainer Target Info · ADD NEW TARGET · Assign Target · Please Assign Target Amount In Ascending Order · ARE YOU SURE YOU WANT TO DELETE THIS STAFF/TRAINER ?
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `staff trainer selectt` (select) {Select Staff/Trainer / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `month filter` (select) {All Months / JANUARY / FEBRUARY / MARCH / APRIL}; `staff trainer select` (select) {619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar / Narayan Chandel}; `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target month[]` (checkbox); `target year` (select) {2024 / 2025 / 2026 / 2027}; `target type select` (select) {Select Target Type / Personal Training / General Training / Both / New Personal Training}; `commission type select` (select) {Select Commission Type / Flat Value / Percentage}; `target 1` (text); `commission target 1` (text); `target 2` (text); `commission target 2` (text); `target 3` (text); `commission target 3` (text); `target 4` (text); `commission target 4` (text); `target 5` (text); `commission target 5` (text); `add target new` (submit); `action button` (hidden); `del button` (button); `target id` (hidden); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Staff/Trainer Name, Target 1, Target 2, Target 3, Target 4, Target 5, Target Month/Year, Assigned Date, Action
- **Actions:** Close · Apply · Search · Add Target New · Add Target · No · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…


## Attendance Reports

### Staff & Trainer attendance

- **URL:** `/gym-members-report-data/`
- **Screenshot:** `screens/114-gym-members-report-data.png`
- **Headings:** Report Insights · Report :
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}
- **Form** `POST .` — `user group id` (select) {Select the Options / Trainer Attendance / Staff Attendance / Other Branch Members Attendance}; `staff entity` (select) {All / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar / Narayan Chandel}; `trainer entity` (select) {All / 619 Fitness Studio / Riya Singh / Abhishek Katiyar / Rajat Katiyar}; `multi gym entity` (select) {All}; `transaction entity` (select) {All / Paid / Pending / Failed / Cancelled}; `refered entity` (select) {All / 619 Fitness Studio / Riya Singh / Abhishek Katiyar / Rajat Katiyar}; `import submit` (submit); `start picker date` (hidden); `end picker date` (hidden); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- **Actions:** import · clear filter · Back · Next
- **Screen text:** Report Insights 619 FITNESS STUDIO (Kalyanpur) Total Trainer Attendance : Missed Trainer Attendance : Total Staff Attendance : Missed Staff Attendance : Total Amount : Paid Amount : Pending Amount : Refered Count : Report : Select the Options Trainer Attendanc…

### Client Attendance

- **URL:** `/merchant/fitness-center/customers/traffic/`
- **Screenshot:** `screens/115-merchant-fitness-center-customers-traffic.png`
- **Headings:** Filters · Traffic · Traffic by Gender · Current Traffic · Checkin By day · Checkins by Age · Checkins by Level · Bounced · Irregular Member · Regular Member · Balance Due · Subscription Status · Present CheckIn with · Select Category · Select Membership · TrafficCustomer Listing
- **Form** `POST .` — `schedule followup id` (hidden); `gender filter` (checkbox); `gender filter` (checkbox); `gender filter` (checkbox); `current traffic` (checkbox); `morn chk` (checkbox); `aftrnoon chk` (checkbox); `evn chk` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `not visit 2 weeks` (checkbox); `irregular by date` (checkbox); `irregular member` (checkbox); `visit 2 weeks` (checkbox); `balance payment` (checkbox); `subscription status` (checkbox); `subscription status` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `plan category` (select) {Select Category / Weight Training / Personal Training / Nutrition}; `membership plan` (select) {Select Membership / Cross Fit (YD- 72273) / Bronze - 1 Month (YD- 59572) / Demo - 1 Day (YD- 58299) / 12 MONTHS (YD- 87002)}; `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `dropdown` (select) {Last 3 Days (02 November 2026 - 05 November 2026) / Last 7 Days (29 October 2026 - 05 November 2026) / Last 14 Days (22 October 2026 - 05 November 2026) / Custom (05 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text); `export to csv` (submit); `pub button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Customer Picture & Customer Name, Fitness center, Checkin time, Checkout time, Checkin Count, Subscription Status, Membership Plan Name, Action
- **Actions:** Close · Apply · Search · Export to CSV
- **Screen text:** x Filters Traffic Select Any of the following below and click on Apply Filter Traffic by Gender Total Males Total Females Total Others Current Traffic Present Traffic Checkin By day Morning Checkins Afternoon Checkins Evening Checkins Checkins by Age Age 18-24…

### Check-ins Leaderboard

- **URL:** `/merchant/fitness-center/customers/checkins-leaderboard/`
- **Screenshot:** `screens/116-merchant-fitness-center-customers-checkins-leaderboard.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Client Check-ins Leaderboard
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `end picker date` (text); `start picker date` (text); `customer gender` (select) {All Gender / Male / Female / Others}; `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Customer Name, Total Check-ins, Latest (Check-in - Check-out), Subscription Status
- **Actions:** Close · Apply · Search
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…


## App Settings

### On/Off Permission

- **URL:** `/fitness-center/app/permission/`
- **Screenshot:** `screens/117-fitness-center-app-permission.png`
- **Headings:** App Permission Basic Information · 1. Acceptance of Terms · 2. Use of the Application · 3. User Accounts · 4. Intellectual Property · 5. Privacy · 6. Limitation of Liability · 7. Changes to Terms · 8. Contact Us
- **Form** `POST .` — `is online training` (radio); `is online training` (radio); `allow workout` (radio); `allow workout` (radio); `is allow cardio` (radio); `is allow cardio` (radio); `volume` (radio); `volume` (radio); `is allow PT` (radio); `is allow PT` (radio); `is QR Tab Allowed` (radio); `is QR Tab Allowed` (radio); `is Diet PlanAllowed` (radio); `is Diet PlanAllowed` (radio); `is woplan allowed` (radio); `is woplan allowed` (radio); `can view parq form` (radio); `can view parq form` (radio); `allow recipes` (radio); `allow recipes` (radio); `is show batchInfo` (radio); `is show batchInfo` (radio); `show appointment` (radio); `show appointment` (radio); `live gym traffic` (radio); `live gym traffic` (radio); `show diary` (radio); `show diary` (radio); `show diary video` (radio); `show diary video` (radio); `trainer prefix name` (text); `customer prefix name` (text); `fc allow freeze memberships` (radio); `fc allow freeze memberships` (radio); `can add food` (radio); `can add food` (radio); `prefered food type` (select) {All / Vegetarian / Non-Vegetarian}; `can edit meal` (radio); `can edit meal` (radio); `show calories breakdown` (radio); `show calories breakdown` (radio); `can book appointment` (radio); `can book appointment` (radio); `can trainer call` (radio); `can trainer call` (radio); `can whatsapp trainer` (radio); `can whatsapp trainer` (radio); `can refer friend` (radio); `can refer friend` (radio); `ecommerce banner` (hidden); `ecommerce banner upload` (file); `can sign up` (radio); `can sign up` (radio); `show browse planoption` (radio); `show browse planoption` (radio); `show slot datewise orderhistory` (radio); `show slot datewise orderhistory` (radio); `cartnote address support` (radio); `cartnote address support` (radio); `show subscription price` (radio)
- Table (65 rows): Operations, Permissions, Enable Online Training Permission, Enable Workout Analysis, Enable Cardio Analysis, Enable Volume Graph, Enable Personal Training, Enable QR Code, Enable Diet Plan, Enable Workout Plan, Enable PAR-Q Form Includes clients medical condition which helps trainer to take into consideration during training, Enable Recipe, Enable Batch Information, Enable Appointments, Gym Live Traffic, Show Diary, Show Diary Video, Trainer Prefix Name, Customer Prefix Name, Enable Freezing Of Memberships
- **Actions:** Save
- **Screen text:** App Permission Basic Information Operations Permissions Enable Online Training Permission Yes No Enable Workout Analysis Yes No Enable Cardio Analysis Yes No Enable Volume Graph Yes No Enable Personal Training Yes No Enable QR Code Yes No Enable Diet Plan Yes …

### Services List

- **URL:** `/fitness-center-categories/`
- **Screenshot:** `screens/118-fitness-center-categories.png`
- **Headings:** Service Listing · Edit — Weight Training · Remove Category · Edit — Personal Training / Nutrition
- **Form** `GET .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text)
- **Form** `POST .` — `change outlet` (hidden)
- Table (2 rows): #, Name / Custom Name, Navigate To, Show in App, Banner, Action
- **Actions:** Search · Cancel · Save Changes · Yes, Remove
- **Screen text:** Service Listing 619 FITNESS STUDIO (Kalyanpur) Note: To use this feature, make sure your app version is 4.0.7 (27.04.26) or later. Also, ensure that the "Open the Services Listing Page" option is enabled in App On/Off Settings. Search 2 services found · Drag r…

### Create Gallery

- **URL:** `/fitness-center/gallery/basic-information/`
- **Screenshot:** `screens/119-fitness-center-gallery-basic-information.png`
- **Headings:** Gallery Basic Information · Image
- **Form** `POST .` — `is img 1` (hidden); `img 1` (file); `type of` (checkbox); `type of` (checkbox); `login type list` (select) {Select Login Type / NUMBER LOGIN / SLIDER LOGIN}; `basic info save` (submit); `basic info save` (submit)
- **Actions:** Save · Save & add another
- **Screen text:** Gallery Basic Information Image Note : Dimensions of the below image should be 750 pixels width and 350 pixels height. Upload Image * Image Type* Gallery Image Offer Image Gallery Login Screen Select Login Type NUMBER LOGIN SLIDER LOGIN

### Gallery List

- **URL:** `/merchant/gallery/gallery-list/`
- **Screenshot:** `screens/120-merchant-gallery-gallery-list.png`
- **Headings:** Gallery Listing · ARE YOU SURE YOU WANT TO DELETE THIS GALLERY ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Image, Fitness Center Name, Action
- **Actions:** Search · Add Gallery · No · Back · Next
- **Screen text:** Gallery Listing Add Gallery x ARE YOU SURE YOU WANT TO DELETE THIS GALLERY ? No Image Fitness Center Name Action | Page 1

### Create Action

- **URL:** `/fitness-center/action/action-item/`
- **Screenshot:** `screens/121-fitness-center-action-action-item.png`
- **Headings:** Action Item Basic Information
- **Form** `POST .` — `fc text` (text); `fc icon` (select) {Select Icon / Free Workout / Claim Free Course / Browse Plans / Free Class}; `fc color code` (color); `fc is active` (checkbox); `fc link` (select) {Select Link Name / About Us / Add diary/notes / Add measurement / Add post in community}; `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `fc link Id` (text); `fc aid` (text); `fc ordering` (number); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Save · Save & add another
- **Screen text:** Action Item Basic Information Action Item Name* Add Icon * Select Icon Free Workout Claim Free Course Browse Plans Free Class Buy Courses Recipes Track Your Diet Message WhatsApp Personal Trainer Medicine Laboratory Facebook Instagram Search Contact Us Website…

### Action List

- **URL:** `/merchant/action-item-list/`
- **Screenshot:** `screens/122-merchant-action-item-list.png`
- **Headings:** Action Items Listing · ARE YOU SURE YOU WANT TO DELETE THIS ACTION ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS ACTION ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS ACTION ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Icon, Item Name, No. of Order, Colour, Status, Date, Action
- **Actions:** Search · Add Action Item · No · Back · Next
- **Screen text:** Action Items Listing Add Action Item x ARE YOU SURE YOU WANT TO DELETE THIS ACTION ? No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS ACTION ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS ACTION ? No Icon Item Name No. of Order Colour Status Date Action | Page 1

### Create Quick Action Item

- **URL:** `/fitness-center/action/quick-action-item/`
- **Screenshot:** `screens/123-fitness-center-action-quick-action-item.png`
- **Headings:** Quick Action Item Basic Information
- **Form** `POST .` — `fc text` (text); `fc icon` (select) {Select Icon / Free Workout / Claim Free Course / Browse Plans / Free Class}; `fc color code` (color); `fc is active` (checkbox); `fc link` (select) {Select Link Name / About Us / Add diary/notes / Add measurement / Add post in community}; `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `fc link Id` (text); `fc aid` (text); `fc ordering` (number); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Save · Save & add another
- **Screen text:** Quick Action Item Basic Information Quick Action Item Name* Add Icon * Select Icon Free Workout Claim Free Course Browse Plans Free Class Buy Courses Recipes Track Your Diet Message WhatsApp Personal Trainer Medicine Laboratory Facebook Instagram Search Contac…

### Quick Action Item List

- **URL:** `/merchant/quick-action-item-list/`
- **Screenshot:** `screens/124-merchant-quick-action-item-list.png`
- **Headings:** Quick Action Items Listing · ARE YOU SURE YOU WANT TO DELETE THIS ACTION ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS ACTION ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS ACTION ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Item Name, No. of Order, Colour, Status, Date, Action
- **Actions:** Search · Add Quick Action Item · No · Back · Next
- **Screen text:** Quick Action Items Listing Add Quick Action Item x ARE YOU SURE YOU WANT TO DELETE THIS ACTION ? No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS ACTION ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS ACTION ? No Item Name No. of Order Colour Status Date Action | P…

### Create Banner

- **URL:** `/fitness-center/banner/basic-information/`
- **Screenshot:** `screens/125-fitness-center-banner-basic-information.png`
- **Headings:** Banner Basic Information · Image
- **Form** `POST .` — `fn blog title` (text); `is banner img` (hidden); `banner img` (file); `fn web url` (text); `fn is active` (checkbox); `fn is external link` (checkbox); `fn tags` (select) {Select Link Name / About Us / Add diary/notes / Add measurement / Add post in community}; `category list` (select) {Select Category / Sponsored / Top Sponsored / Custom Screen / Custom Screen 1}; `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `sub type` (radio); `fn meta description` (text); `fn meta keywords` (text); `fn ordering` (number); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Save · Save & add another
- **Screen text:** Banner Basic Information Banner Name * Image Note : Dimensions of the below image should be 948 pixels width and 960 pixels height. Upload Banner image * Website URL Active Is active Is external link Link Select Link Name About Us Add diary/notes Add measureme…

### Banner List

- **URL:** `/merchant/banner/banner-list/`
- **Screenshot:** `screens/126-merchant-banner-banner-list.png`
- **Headings:** Banners Listing · ARE YOU SURE YOU WANT TO DELETE THIS BANNER ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS BANNER ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS BANNER ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `selected category` (select) {Select Category / Rest Day / Post Workout Diet / Pre-Workout Diet / Expert Articles}; `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Banner Name, No. of Order, Status, Category, Date, Action
- **Actions:** Search · Add Banner · No · Back · Next
- **Screen text:** Banners Listing Select Category Rest Day Post Workout Diet Pre-Workout Diet Expert Articles Sponsored Top Sponsored Power Yoga Cross-fit Cardio Custom Screen Custom Screen 1 Custom Screen 2 Custom Screen 3 Custom Screen 4 Custom Screen 5 Custom Screen 6 Custom…

### Add Social Links & QR

- **URL:** `/fitness-center/app/social-link/`
- **Screenshot:** `screens/127-fitness-center-app-social-link.png`
- **Headings:** Social Media And Video Link Basic Information
- **Form** `POST .` — `facebook link` (text); `instagram link` (text); `Twiiter link` (text); `YouTube link` (text); `Video link` (text); `linkedin link` (text); `Whatsapp link` (text); `basic info save` (submit)
- **Actions:** Save
- **Screen text:** Social Media And Video Link Basic Information Facebook Link Instagram Link Twitter Link YouTube Link Video Link LinkedIn Link Whatsapp Number

### Measurement Settings

- **URL:** `/fitness-centers/measurement_settings/`
- **Screenshot:** `screens/128-fitness-centers-measurement_settings.png`
- **Headings:** Measurements Settings Form
- **Form** `POST .` — `o height` (text); `height` (checkbox); `o weight kg` (text); `weight kg` (checkbox); `o resting heart rate` (text); `resting heart rate` (checkbox); `o general body fat` (text); `general body fat` (checkbox); `o blood presure` (text); `blood presure` (checkbox); `o bmi` (text); `bmi` (checkbox); `o bmr` (text); `bmr` (checkbox); `o visceral fat` (text); `visceral fat` (checkbox); `o sub cutaneous fat` (text); `sub cutaneous fat` (checkbox); `o body metabolic age` (text); `body metabolic age` (checkbox); `o muscle mass` (text); `muscle mass` (checkbox); `o knees` (text); `knees` (checkbox); `o calves` (text); `calves` (checkbox); `o upper arm` (text); `upper arm` (checkbox); `o forearm` (text); `forearm` (checkbox); `o neck` (text); `neck` (checkbox); `o shoulder` (text); `shoulder` (checkbox); `o upper abdomen` (text); `upper abdomen` (checkbox); `o lower abdomen` (text); `lower abdomen` (checkbox); `o wrist` (text); `wrist` (checkbox); `o bust` (text); `bust` (checkbox); `o chest` (text); `chest` (checkbox); `o waist` (text); `waist` (checkbox); `o hips` (text); `hips` (checkbox); `o midway` (text); `midway` (checkbox); `o thighs` (text); `thighs` (checkbox); `o deviation note` (text); `deviation note` (checkbox); `o image` (text); `image` (checkbox); `o image two` (text); `image two` (checkbox); `o image three` (text); `image three` (checkbox)
- Table (43 rows): Operations
- **Actions:** Save
- **Screen text:** Measurements Settings Form Operations Height Weight Heart Rate Body Fat Blood Pressure BMI BMR Visceral Fat Subcutaneous Fat Body Metabolic Age Muscle Mass Below fields will be displayed under Additional Details according to respective orders. Knees Calves Upp…

### My Workout Plans

- **URL:** `/fitness-center/workout-plan/workout-plan-list/`
- **Screenshot:** `screens/129-fitness-center-workout-plan-workout-plan-list.png`
- **Headings:** Workout plans Listing · ARE YOU SURE YOU WANT TO DELETE THIS WORKOUT PLAN ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS WORKOUT PLAN ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS WORKOUT PLAN ?
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (23 rows): Plan Name, Trainer Name, Days of Weeks, Goal, Level, Status Public Plan, Status, Action
- **Actions:** Search · No
- **Screen text:** Workout plans Listing 619 FITNESS STUDIO (Kalyanpur) x ARE YOU SURE YOU WANT TO DELETE THIS WORKOUT PLAN ? By deleting this workout plan, you understand that: 1. All the Customers Subscriptions related to this plan will also be deleted. 2. Plan will not be vis…

### My Diet Plans

- **URL:** `/fitness-center/workout-plan/diet-plan-list/`
- **Screenshot:** `screens/130-fitness-center-workout-plan-diet-plan-list.png`
- **Headings:** Diet plans Listing · ARE YOU SURE YOU WANT TO DELETE THIS WORKOUT PLAN ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS WORKOUT PLAN ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS WORKOUT PLAN ?
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (3 rows): Plan Name, Trainer Name, Days of Weeks, Goal, Level, Status Public Plan, Status, Download
- **Actions:** Search · No
- **Screen text:** Diet plans Listing 619 FITNESS STUDIO (Kalyanpur) x ARE YOU SURE YOU WANT TO DELETE THIS WORKOUT PLAN ? By deleting this workout plan, you understand that: 1. All the Customers Subscriptions related to this plan will also be deleted. 2. Plan will not be visibl…

### Verify Diet Food Listing

- **URL:** `/diet/master-diet-item/`
- **Screenshot:** `screens/131-diet-master-diet-item.png`
- **Headings:** Filters · Traffic · Traffic by Gender · Current Traffic · Checkin By day · Checkins by Age · Checkins by Level · Bounced · Irregular Member · Regular Member · Balance Due · Subscription Status · Present CheckIn with · Select Category · Select Membership · Diet Food Listing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `gender filter` (checkbox); `current traffic` (checkbox); `morn chk` (checkbox); `aftrnoon chk` (checkbox); `evn chk` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `not visit 2 weeks` (checkbox); `irregular by date` (checkbox); `irregular member` (checkbox); `visit 2 weeks` (checkbox); `balance payment` (checkbox); `subscription status` (checkbox); `subscription status` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `plan category` (select) {Select Category}; `membership plan` (select) {Select Membership}; `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `upload btn` (submit); `action button` (hidden); `delete btn` (submit); `upload btn` (submit); `check all box` (checkbox); `center id` (checkbox); `227827 item name` (text); `227827 quantity` (text); `227827 quantity units` (text); `227827 proteins gm` (text); `227827 fats gm` (text); `227827 carbs gm` (text); `227827 fibers gm` (text); `227827 calorie` (text); `227827 is veg` (checkbox); `227827 is verified` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Item Name, Quantity, Quantity Units, Proteins In gm, Fats In gm, Carbs In gm, Fibers In gm, Calorie, Is Veg, Is Verified
- **Actions:** Close · Apply · Search · Delete · Update Selected · Back · Next
- **Screen text:** x Filters Traffic Select Any of the following below and click on Apply Filter Traffic by Gender Total Males Total Females Total Others Current Traffic Present Traffic Checkin By day Morning Checkins Afternoon Checkins Evening Checkins Checkins by Age Age 18-24…

### Verify Diet Recipe Listing

- **URL:** `/fitness-center/workout/client-recipe-list/`
- **Screenshot:** `screens/132-fitness-center-workout-client-recipe-list.png`
- **Headings:** Filters · Traffic · Traffic by Gender · Current Traffic · Checkin By day · Checkins by Age · Checkins by Level · Bounced · Irregular Member · Regular Member · Balance Due · Subscription Status · Present CheckIn with · Select Category · Select Membership · Verify Client Diet Recipe
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `gender filter` (checkbox); `current traffic` (checkbox); `morn chk` (checkbox); `aftrnoon chk` (checkbox); `evn chk` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `age member` (checkbox); `member level` (checkbox); `member level` (checkbox); `member level` (checkbox); `not visit 2 weeks` (checkbox); `irregular by date` (checkbox); `irregular member` (checkbox); `visit 2 weeks` (checkbox); `balance payment` (checkbox); `subscription status` (checkbox); `subscription status` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `present checkin` (checkbox); `plan category` (select) {Select Category}; `membership plan` (select) {Select Membership}; `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `upload btn` (submit); `post list type` (select) {Show-All Recipe / Verified Recipe / Non Verified Recipe}; `action button` (hidden); `delete btn` (submit); `upload btn` (submit); `unapprove` (submit); `approve` (submit); `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Item Name, Quantity, Quantity Units, Proteins In gm, Fats In gm, Carbs In gm, Fibers In gm, Calorie, Notes, PDFLink, PrepTime, Image, Is Veg, Is Verified
- **Actions:** Close · Apply · Search · Delete · Update Selected · Disapprove · Approve · Back · Next
- **Screen text:** x Filters Traffic Select Any of the following below and click on Apply Filter Traffic by Gender Total Males Total Females Total Others Current Traffic Present Traffic Checkin By day Morning Checkins Afternoon Checkins Evening Checkins Checkins by Age Age 18-24…

### Recipe Listing

- **URL:** `/fitness-center/workout/recipe-list/`
- **Screenshot:** `screens/133-fitness-center-workout-recipe-list.png`
- **Headings:** Recipe Listing · ARE YOU SURE YOU WANT TO DELETE THIS RECIPE ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS RECIPE ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS RECIPE ? · No Recipe Found
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button)
- **Actions:** Search · Import Recipe · No
- **Screen text:** Recipe Listing Import Recipe x ARE YOU SURE YOU WANT TO DELETE THIS RECIPE ? No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS RECIPE ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS RECIPE ? No No Recipe Found

### Exercise List

- **URL:** `/fitness-center/exercise/exercise-list/`
- **Screenshot:** `screens/134-fitness-center-exercise-exercise-list.png`
- **Headings:** Exercise Listing · ARE YOU SURE YOU WANT TO DELETE SELECTED EXERCISE ? · General Exercise List
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `exercise not` (submit); `exercise not` (submit); `body part slt` (select) {Select Body part / Chest / Shoulder / Arms / Triceps}; `check all box` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox); `center id` (checkbox)
- Table (106 rows): Exercise Name, Fitness center, Exercise Type, Body Part, Action
- Table (15 rows): #, Id, Exercise Image, Exercise Name, Exercise Type, Body Part., Action
- **Actions:** Search · Exclude in App · Include in App · No
- **Screen text:** Exercise Listing 619 FITNESS STUDIO (Kalyanpur) Select Body part Chest Shoulder Arms Triceps Back Biceps Full Legs Quadriceps Calves Hamstrings Cardio Abs Neck Hand & Forearm Hip Knee & Thighs Hams Glutes Hip Flexor Rectus Obliques Transversus Lats Trapezius E…

### Community

- **URL:** `/community/pending-home-page/`
- **Screenshot:** `screens/135-community-pending-home-page.png`
- **Headings:** Community Pending Posts · ARE YOU SURE YOU WANT TO DELETE THIS POST ? · ARE YOU SURE YOU WANT TO DECLINE THIS POST ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS POST ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `decline button` (button); `activate button` (button)
- **Actions:** Upload Post · Search · No
- **Screen text:** Community Pending Posts Upload Post x ARE YOU SURE YOU WANT TO DELETE THIS POST ? Selected post will be deleted forever No x ARE YOU SURE YOU WANT TO DECLINE THIS POST ? Selected post will be decline.You can change the status later using Decline Post Tab No x …

### Create Challenge

- **URL:** `/app-challenge/basic-information/`
- **Screenshot:** `screens/136-app-challenge-basic-information.png`
- **Headings:** ChallengeBasic Information · Challenge terms & conditions
- **Form** `POST .` — `challenge name` (text); `challenge description` (textarea); `video link` (text); `is challenge logo` (hidden); `challenge logo` (file); `challenge start date` (text); `challenge end date` (text); `terms and conditions` (textarea); `add task` (radio); `add task` (radio); `client level` (select) {LEVEL 0 / LEVEL 1 / LEVEL 2 / LEVEL 3}; `basic info save` (submit); `basic info save` (submit)
- **Actions:** Cancel · Save & Next · Save
- **Screen text:** ChallengeBasic Information Challenge Name * Description Video URL Image Challenge Start Date* Challenge End Date* Challenge terms & conditions Provided terms & conditions will only apply for challenge. Terms & Conditions * 1. Challenge Condition 2. Challenge C…

### Challenge List

- **URL:** `/app-challenge/challenge-list/`
- **Screenshot:** `screens/137-app-challenge-challenge-list.png`
- **Headings:** Challenges Listing · ARE YOU SURE YOU WANT TO DELETE THIS Challenge ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS Challenge ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS Challenge ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `check all box` (checkbox)
- Table (1 rows): Challenge Name, Start Date, End Date, Action
- Table (1 rows): Challenge Name, Start Date, End Date, Action
- **Actions:** Search · Create Challenge · No
- **Screen text:** Challenges Listing Create Challenge x ARE YOU SURE YOU WANT TO DELETE THIS Challenge ? Any tasks if exists in this challenge will also get deleted. No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS Challenge ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS Challenge …

### Create Teams

- **URL:** `/app-challenge/group/group-basic-information/`
- **Screenshot:** `screens/138-app-challenge-group-group-basic-information.png`
- **Headings:** TeamBasic Information
- **Form** `POST .` — `group name` (text); `challenge select` (select); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Cancel · Save & Next · Save
- **Screen text:** TeamBasic Information Team Name * Select Challenge* Cancel

### Team List

- **URL:** `/app-challenge/group/group-list/`
- **Screenshot:** `screens/139-app-challenge-group-group-list.png`
- **Headings:** Teams Listing · ARE YOU SURE YOU WANT TO DELETE THIS Group ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS Group ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS Group ?
- **Form** `POST .` — `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `check all box` (checkbox)
- Table (1 rows): Team Name, Challenge Name, Created by, Action
- Table (1 rows): Team Name, Challenge Name, Created by, Action
- **Actions:** Create Team · No
- **Screen text:** Teams Listing Create Team x ARE YOU SURE YOU WANT TO DELETE THIS Group ? Any tasks if exists in this challenge will also get deleted. No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS Group ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS Group ? No Active challenge …


## Tutorial & Help Videos

### Tutorial Videos

- **URL:** `/all_tutorial_videos/`
- **Screenshot:** `screens/140-all_tutorial_videos.png`
- **Screen text:** Hi, 619 Fitness Studio Reset Password Log Out 619 FITNESS STUDIO (Kalyanpur) Go! Menu Dashboard Enquiry Add Enquiry Enquiry List Follow Ups Members Add Member Add Quick Member My Members Client DataBase Client Referrals Members Birthday Listing Other Branch Me…

### Admin Dashboard FAQ's

- **URL:** `/admin_dashboard/`
- **Screenshot:** `screens/141-admin_dashboard.png`
- **Form** `POST .` — `product id` (hidden); `search` (search)
- **Screen text:** Hi, 619 Fitness Studio Reset Password Log Out 619 FITNESS STUDIO (Kalyanpur) Go! Menu Dashboard Enquiry Add Enquiry Enquiry List Follow Ups Members Add Member Add Quick Member My Members Client DataBase Client Referrals Members Birthday Listing Other Branch Me…


## Appointments

### Appointments

- **URL:** `/book-appoinment/`
- **Screenshot:** `screens/142-book-appoinment.png`
- **Headings:** Schedule Appointments · Schedule Appointment · Edit Scheduled Appointment
- **Form** `POST .` — `start picker date` (hidden); `end picker date` (hidden); `post appoinment status` (select) {All Status / Open / No Action / Attended / No Show}; `purpose select` (select) {All purpose / Meeting / Class / Diet Consultation / PT Session}; `staff assign select` (select) {All Staff / 619 Fitness Studio / Abhishek Katiyar / 619 Fitness Studio / Abhishek Katiyar}; `appoinment status` (select) {Open / No Action / Attended / No Show / Cancelled}; `appoinment purpose select` (select) {Meeting / Class / Diet Consultation / PT Session / Live Video Session}; `comments` (textarea); `appoinment date` (text); `appoinment start time` (text); `appoinment end time` (text); `cust code` (text); `handled by select` (select) {619 Fitness Studio / Abhishek Katiyar / 619 Fitness Studio / Abhishek Katiyar / Narayan Chandel}; `room no` (text); `noti to client` (radio); `noti to client` (radio); `update appoinment status` (select) {Open / No Action / Attended / No Show / Cancelled}; `update appoinment purpose select` (select) {Meeting / Class / Diet Consultation / PT Session / Live Video Session}; `update comments` (textarea); `update appoinment date` (text); `update appoinment start time` (text); `update appoinment end time` (text); `update cust code` (text); `update handled by select` (select) {619 Fitness Studio / Abhishek Katiyar / 619 Fitness Studio / Abhishek Katiyar / Narayan Chandel}; `update room no` (text)
- **Actions:** Lookup Member code · Lookup Enquiry code · Close · Save changes · Delete
- **Screen text:** Schedule Appointments December 30, 2014 - January 28, 2015 All Status Open No Action Attended No Show Confirmed Wait List Cancelled Other All purpose Meeting Class Diet Consultation PT Session Live Video Session Telephonic appointment Therapy Wellness Profile …


## More Options

### Create Category

- **URL:** `/fitness-center/wallet-category/basic-information/`
- **Screenshot:** `screens/143-fitness-center-wallet-category-basic-information.png`
- **Headings:** Wallet CategoryBasic Information
- **Form** `POST .` — `category name` (text); `description` (textarea); `is active` (radio); `is active` (radio); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Back · Save & Close · Save
- **Screen text:** Wallet CategoryBasic Information Category Name * Category Description Is Active Yes No Back

### Category List

- **URL:** `/fitness-center/category/category-list/`
- **Screenshot:** `screens/144-fitness-center-category-category-list.png`
- **Headings:** Wallet Category Listing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `check all box` (checkbox); `center id` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Category Name, Category Code, Status, Created by, Action
- **Actions:** Search
- **Screen text:** Wallet Category Listing 619 FITNESS STUDIO (Kalyanpur) Add Category Category Name Category Code Status Created by Action . YD-105 Deactivated Abhishek Katiyar Edit Page 1

### Create Activity

- **URL:** `/fitness-center/activity/basic-information/`
- **Screenshot:** `screens/145-fitness-center-activity-basic-information.png`
- **Headings:** Activity PlansBasic Informations · Activity Category
- **Form** `POST .` — `activity name` (text); `activity price` (text); `description` (textarea); `is one time` (radio); `is one time` (radio); `activity period units` (text); `activity category` (select) {Select Activity Category / .}; `is active` (radio); `is active` (radio); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Back · Save & Close · Save
- **Screen text:** Activity PlansBasic Informations Activity Name * Activity Price * Activity Description Is One time Yes No Activity Duration (hourly basis) Activity Category Select the categories the customer is interested for. Select Category* Select Activity Category . Is Ac…

### My Activity Plans

- **URL:** `/fitness-center/activity/activity-list/`
- **Screenshot:** `screens/146-fitness-center-activity-activity-list.png`
- **Headings:** Activity Listing
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `action button` (hidden); `activity category` (select) {Select Category / .}; `check all box` (checkbox); `back page` (hidden); `next page` (hidden); `current page` (hidden)
- Table (1 rows): Activity Name, Activity Code, Activity Category, Status, Price, Created by, Action
- **Actions:** Search
- **Screen text:** Activity Listing 619 FITNESS STUDIO (Kalyanpur) Add Activity Select Category . Activity Name Activity Code Activity Category Status Price Created by Action Page 1

### Activity Traffic

- **URL:** `/fitness-center/activity/activity-traffic/`
- **Screenshot:** `screens/147-fitness-center-activity-activity-traffic.png`
- **Headings:** Activity Traffic Insights
- **Form** `POST .` — `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `action button` (hidden); `dropdown` (select) {Today (05 November 2026) / Last 7 Days (29 October 2026 - 05 November 2026) / Last 15 (21 October 2026 - 05 November 2026) / Last 30 Days (06 October 2026 - 05 November 2026) / Custom (05 November 2026 - 05 November 2026)}; `end picker date` (text); `start picker date` (text)
- Table (1 rows): Name, Activity, Time Duration, Start Time, End Time, Time Consumed, Amount
- **Actions:** All Categories · .
- **Screen text:** Activity Traffic Insights 619 FITNESS STUDIO (Kalyanpur) Today (05 November 2026) Last 7 Days (29 October 2026 - 05 November 2026) Last 15 (21 October 2026 - 05 November 2026) Last 30 Days (06 October 2026 - 05 November 2026) Custom (05 November 2026 - 05 Nove…

### Wallet Register

- **URL:** `/fitness-center/activity/activity-register/`
- **Screenshot:** `screens/148-fitness-center-activity-activity-register.png`
- **Headings:** Filters · Subscriptions · Gender · Subsciption Status · Payment Status · Bounced · Wallet Register Listing
- **Form** `POST .` — `gender filter` (checkbox); `gender filter` (checkbox); `active sub` (checkbox); `pending sub` (checkbox); `expired sub` (checkbox); `abt to exp` (checkbox); `retain sub` (checkbox); `used sub` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `paymnt status` (checkbox); `bounced subs` (checkbox); `apply filter` (submit); `change outlet` (select) {619 FITNESS STUDIO (Kalyanpur)}; `search list` (text); `search btn` (submit); `export to csv` (submit); `end picker date` (text); `start picker date` (text); `client rep` (select) {Client Rep / 619 Fitness Studio / Abhishek Katiyar / Rajat Katiyar / Sonam Katiyar}; `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit)
- Table (1 rows): Customer Name, Client Rep, Transaction Date, Transaction Amount, Transaction Type
- **Actions:** Close · Apply · Search · Export to CSV · Back · Next
- **Screen text:** x Filters Subscriptions Select Any of the following below and click on Apply. Gender Total Males Total Females Subsciption Status Active Subscriptions Pending Subscriptions Expired Subscriptions About to expire Retained Subscriptions Used Subscriptions Payment…

### Create Store

- **URL:** `/ecommerce/store/basic-information/`
- **Screenshot:** `screens/149-ecommerce-store-basic-information.png`
- **Headings:** StoreBasic Information
- **Form** `POST .` — `store name` (text); `company name` (text); `same company name` (checkbox); `store tagline` (text); `store description` (textarea); `is store logo` (hidden); `store logo` (file); `is store cover` (hidden); `store cover pic` (file); `company address 1` (text); `company address 2` (text); `company city` (text); `company state` (text); `company country` (text); `company gst no` (text); `gst type` (radio); `gst type` (radio); `packaging charges` (number); `min amt for delivery charge` (number); `company contact no` (text); `company landline no` (text); `company whatsapp no` (text); `company website` (text); `company fb link` (text); `company insta link` (text); `company twitter link` (text); `company youtube link` (text); `basic info save` (submit); `basic info save` (submit)
- **Actions:** Cancel · Save & Next · Save
- **Screen text:** StoreBasic Information 1 Step 1 Store Information 2 Step 2 Add Location Store Name * Company Name * Same as Store Name Tagline Description Store Logo Store Cover Pic Address One Address Two City State Country GST No. GST Type Inclusive Exclusive Packaging Char…

### Store List

- **URL:** `/ecommerce/store-list/`
- **Screenshot:** `screens/150-ecommerce-store-list.png`
- **Headings:** Store Listing · ARE YOU SURE YOU WANT TO DELETE THIS Store ? · ARE YOU SURE YOU WANT TO DEACTIVATE THIS STORE ? · ARE YOU SURE YOU WANT TO ACTIVATE THIS STORE ?
- **Form** `POST .` — `search list` (text); `search btn` (submit); `action button` (hidden); `del button` (button); `un pub button` (button); `pub button` (button); `check all box` (checkbox); `center id` (checkbox)
- Table (1 rows): Store Code, Store Name, Store Description, Action
- **Actions:** Search · Create Store · No · Active · Edit · View
- **Screen text:** Store Listing Create Store x ARE YOU SURE YOU WANT TO DELETE THIS Store ? No x ARE YOU SURE YOU WANT TO DEACTIVATE THIS STORE ? No x ARE YOU SURE YOU WANT TO ACTIVATE THIS STORE ? No Store Code Store Name Store Description Action Store-500 619 Nutrition Active…

### Client Orders

- **URL:** `/ecommerce/product-order-list/`
- **Screenshot:** `screens/151-ecommerce-product-order-list.png`
- **Headings:** OrdersListing · Update Payment Details · Tech Support · Help & Resources · Support Hours · Status · Remote Assistance
- **Form** `POST .` — `order status` (hidden); `search list` (text); `search btn` (submit); `action button` (hidden); `start picker date` (hidden); `end picker date` (hidden); `payment type` (select) {Select Payment Type / Online / Cash / Card / UPI}; `pay status` (select) {Select Payment Status / Paid / Pending / Cancelled / Failed}; `delivery status` (select) {Select Order Status / Cancelled / Pending / Confirmed / Collected}; `export to csv` (submit); `back page` (hidden); `next page` (hidden); `current page` (hidden); `apply filter` (submit); `apply filter` (submit); `total price` (number); `received amount` (number); `balance amount` (number)
- **Form** `POST (current page)` — `total price` (number); `received amount` (number); `balance amount` (number)
- Table (1 rows): Customer Name, Order Id, Order Date, Total Items Count, Total Price, Received Amount, Balance Amount, Payment Type, Order Type, Order Status, Payment Status, Action
- **Actions:** Search · View Delivery · Export to CSV · Back · Next · Cancel · Save
- **Screen text:** OrdersListing View Delivery December 30, 2014 - January 28, 2015 Select Payment Type Online Cash Card UPI Select Payment Status Paid Pending Cancelled Failed Select Order Status Cancelled Pending Confirmed Collected Total Amount: 0 Pending Amount: 0 Paid Amoun…


## Log Out

