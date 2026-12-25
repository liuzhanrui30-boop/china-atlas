export const agency={legalName:'Imaginary Teapot Travel TEST ONLY',licence:'FAKE-TEST-000'};
export const settings={ATLAS_AGENCY_ENABLED:'1',ATLAS_AGENCY_LEGAL_NAME:agency.legalName,ATLAS_AGENCY_LICENCE:agency.licence};
export const fields={dates:'Early April',group:'2 adults',priorities:'Quiet gardens',budget:'Flexible, CNY',email:'visitor@example.invalid'};
export const planningRanges=[
  {dates:'20270310-20270320',budget:'15000000-20000000 IDR'},
  {dates:'2028-02-29 - 2028-03-10',budget:'IDR 14000000 - 20000000'},
  {dates:'2027-3-1 - 2027-3-8',budget:'15 000 000 - 20 000 000 IDR'},
  {dates:'２０２７０３１０－２０２７０３２０',budget:'15,000,000–20,000,000 IDR'},
  {dates:'10.03.2027-20.03.2027',budget:'20000 30000 CNY'},
  {dates:'10.03.2027 - 20.03.2027',budget:'CNY 20000 30000'},
  {dates:'10.3.2027 - 20.3.2027',budget:'20000 30000 元'},
  {dates:'Arrive 2027-03-10 14:30',budget:'Flexible'},
];
export const travelNotes=['We land 2027-03-10 14:30 at PEK','Flight MU5101 landing 2027-03-10 14:30',
  '12345 10/03/2027 67890','20/03/2027 14:30','03/20/2027 14:30','10-03-2027-12-03-2027',
  '2027年3月10日14时30分到达','2027.03.10 14:30:00','2027/3/10 14:30','12345 14:30 67890'];
const sensitive=['138 0013 8000','+44 20 7946 0958','4111 1111 1111 1111','My passport is E12345678','a@example.org'];
export const privateDetails=['+86 138 0000 0000','13800138000','+1 (202) 555-0123','202-5550123',
  ...sensitive,...sensitive.flatMap(value=>['2027-03-10 14:30 '+value,value+' 10.03.2027']),
  '2027-02-29 12345','20000 30000','138 0013 8000 CNY',
  '4111111111111111','4111 1111 1111 1111','4111-1111-1111-1111 USD','E12345678','Passport: AB1234567',
  'visitor@example.invalid','visitor＠example.invalid','20270310-20270320 E12345678','15000000-20000000 IDR +86 138 0000 0000'];
export const submission=(extra={})=>({action:'create',category:'agency',consent:true,
  requestId:crypto.randomUUID().replaceAll('-',''),request:{agency,...fields,...extra}});
